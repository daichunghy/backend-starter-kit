import { app } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { disconnectPrisma } from "./lib/prisma.js";
const server = app.listen(env.PORT, () => logger.info("server listening", { port: env.PORT, env: env.NODE_ENV }));
let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return; shuttingDown = true;
  logger.info("graceful shutdown started", { signal });
  const force = setTimeout(() => { logger.error("shutdown timeout, forcing exit"); process.exit(1); }, 10_000);
  force.unref();
  server.close(async () => { await disconnectPrisma().catch(()=>undefined); logger.info("shutdown complete"); process.exit(0); });
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
