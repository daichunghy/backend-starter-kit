import { env } from "../config/env.js";
import { sendEmail } from "./email.js";
import { getPrisma, usePrisma } from "./prisma.js";
import { logger } from "./logger.js";
import { newId, store, type JobRecord } from "./store.js";

/**
 * Background jobs. With REDIS_URL set and reachable, jobs go to BullMQ
 * (run `npm run worker` separately). Otherwise an in-process queue with the
 * same semantics runs them: retries with exponential backoff, failed-job
 * records, delayed/scheduled jobs. The API never blocks on job execution.
 */
export type JobHandler = (payload: Record<string, unknown>) => Promise<void>;
const handlers = new Map<string, JobHandler>();
export function registerHandler(name: string, handler: JobHandler) { handlers.set(name, handler); }

registerHandler("email", async (p) => {
  await sendEmail({ to: String(p.to), subject: String(p.subject), text: String(p.text ?? ""), html: p.html ? String(p.html) : undefined });
});
registerHandler("notification", async (p) => { logger.info("job:notification", { userId: p.userId, title: p.title }); });

let bullQueue: import("bullmq").Queue | null = null;
let bullTried = false;
async function getBullQueue() {
  if (!env.REDIS_URL || bullTried) return bullQueue;
  bullTried = true;
  try {
    const { Queue } = await import("bullmq");
    bullQueue = new Queue("default", { connection: { url: env.REDIS_URL } });
    await bullQueue.waitUntilReady();
    logger.info("queue: bullmq connected");
  } catch (err) {
    logger.warn("queue: redis unavailable, using in-process fallback", { error: String(err) });
    bullQueue = null;
  }
  return bullQueue;
}

export interface EnqueueOptions { delayMs?: number; maxAttempts?: number }
export async function enqueue(name: string, payload: Record<string, unknown>, opts: EnqueueOptions = {}): Promise<JobRecord> {
  const job: JobRecord = {
    id: newId(), name, payload, status: "pending", attempts: 0,
    maxAttempts: opts.maxAttempts ?? 3, lastError: null,
    runAt: new Date(Date.now() + (opts.delayMs ?? 0)), createdAt: new Date(),
  };
  store.jobs.set(job.id, job);
  if (usePrisma) {
    const db = await getPrisma();
    await db.jobRecord.create({ data: { id: job.id, name: job.name, payload: job.payload, status: job.status, attempts: 0, maxAttempts: job.maxAttempts, runAt: job.runAt } }).catch(() => undefined);
  }
  const bull = await getBullQueue();
  if (bull) {
    await bull.add(name, payload, {
      delay: opts.delayMs ?? 0, attempts: job.maxAttempts,
      backoff: { type: "exponential", delay: 1000 }, jobId: job.id,
    });
    return job;
  }
  schedule(job);
  return job;
}
function schedule(job: JobRecord) {
  const delay = Math.max(0, job.runAt.getTime() - Date.now());
  const timer = setTimeout(() => void runJob(job), Math.min(delay, 2_147_483_647));
  timer.unref?.();
}
async function runJob(job: JobRecord) {
  const handler = handlers.get(job.name);
  job.attempts += 1;
  try {
    if (!handler) throw new Error(`No handler for job ${job.name}`);
    await handler(job.payload);
    job.status = "completed"; job.lastError = null;
  } catch (err) {
    job.lastError = err instanceof Error ? err.message : String(err);
    if (job.attempts < job.maxAttempts) {
      job.runAt = new Date(Date.now() + 1000 * 2 ** job.attempts);
      logger.warn("job retry scheduled", { jobId: job.id, name: job.name, attempts: job.attempts });
      schedule(job);
    } else {
      job.status = "failed";
      logger.error("job failed permanently", { jobId: job.id, name: job.name, error: job.lastError });
    }
  }
}
export const listJobs = () => [...store.jobs.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
export const failedJobs = () => listJobs().filter((j) => j.status === "failed");
