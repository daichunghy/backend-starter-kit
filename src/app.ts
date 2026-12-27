import cors from "cors";
import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env.js";
import { openapiSpec } from "./docs/openapi.js";
import { failedJobs, listJobs } from "./lib/queue.js";
import { metrics } from "./lib/metrics.js";
import { errorHandler, idempotency, notFoundHandler, ok, rateLimit, requestId } from "./middleware/index.js";
import { auditRoutes } from "./modules/audit/audit.routes.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { filesRoutes } from "./modules/files/files.routes.js";
import { notificationsRoutes } from "./modules/notifications/notifications.routes.js";
import { rolesRoutes } from "./modules/roles/roles.routes.js";
import { usersRoutes } from "./modules/users/users.routes.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN === "*" ? true : env.CORS_ORIGIN.split(",") }));
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false, limit: "1mb" }));
  app.use(requestId);
  app.use(rateLimit(env.RATE_LIMIT_MAX));

  const health = (_req: express.Request, res: express.Response) =>
    ok(res, { status: "ok", version: "v1", uptimeSeconds: Math.floor(process.uptime()) });
  app.get("/health", health);
  app.get("/api/v1/health", health);
  app.get("/api/v1/health/ready", health);
  app.get("/api/v2/health", (_req, res) => ok(res, { status: "ok", version: "v2" })); // versioning pattern
  app.get("/api/v1/metrics", (_req, res) => ok(res, metrics.snapshot()));
  app.get("/api/v1/jobs", (_req, res) => ok(res, { jobs: listJobs(), failed: failedJobs() }));
  app.get("/api/openapi.json", (_req, res) => res.json(openapiSpec));
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openapiSpec));

  const v1 = express.Router();
  v1.use(idempotency);
  v1.use("/auth", authRoutes);
  v1.use("/users", usersRoutes);
  v1.use("/roles", rolesRoutes);
  v1.use("/notifications", notificationsRoutes);
  v1.use("/files", filesRoutes);
  v1.use("/audit", auditRoutes);
  app.use("/api/v1", v1);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
export const app = createApp();
