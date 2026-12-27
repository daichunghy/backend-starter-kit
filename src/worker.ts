import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
/** BullMQ worker entry (needs REDIS_URL). Without Redis, jobs run in-process. */
async function main() {
  if (!env.REDIS_URL) {
    logger.warn("REDIS_URL not set: in-process queue is used, worker not needed");
    return;
  }
  const { Worker } = await import("bullmq");
  const worker = new Worker("default", async (job) => {
    logger.info("processing job", { name: job.name, id: job.id });
    // Add real handlers here (email provider, push, etc.)
  }, { connection: { url: env.REDIS_URL } });
  worker.on("failed", (job, err) => logger.error("job failed", { id: job?.id, error: String(err) }));
  logger.info("worker listening");
  const stop = async (signal: string) => { logger.info("worker graceful shutdown", { signal }); await worker.close(); process.exit(0); };
  process.on("SIGTERM", () => void stop("SIGTERM"));
  process.on("SIGINT", () => void stop("SIGINT"));
}
void main();
