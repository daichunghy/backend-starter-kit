import { createHash, randomUUID } from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ZodSchema } from "zod";
import { env } from "../config/env.js";
import { cache } from "../lib/cache.js";
import { AppError, forbidden, tooMany, unauthorized, validationError, conflict } from "../lib/errors.js";
import { logger } from "../lib/logger.js";
import { metrics } from "../lib/metrics.js";
import { getPrisma, usePrisma } from "../lib/prisma.js";
import { store } from "../lib/store.js";
import { verifyAccessToken } from "../lib/tokens.js";

export const asyncHandler = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { void fn(req, res, next).catch(next); };

export function ok(res: Response, data: unknown, status = 200) {
  return res.status(status).json({ success: true, data });
}

export const requestId: RequestHandler = (req, res, next) => {
  req.requestId = (req.header("x-request-id") as string) || randomUUID();
  res.setHeader("x-request-id", req.requestId);
  const started = Date.now();
  res.on("finish", () => {
    metrics.record(`${req.method} ${req.baseUrl}${req.path}`, res.statusCode);
    logger.info("request", { requestId: req.requestId, method: req.method, path: req.originalUrl, status: res.statusCode, ms: Date.now() - started });
  });
  next();
};

export const errorHandler = (err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({ success: false, message: err.message, code: err.code, errors: err.errors, requestId: req.requestId });
  }
  logger.error("unhandled error", { requestId: req.requestId, error: err instanceof Error ? err.stack : String(err) });
  return res.status(500).json({ success: false, message: "Internal server error", code: "INTERNAL_ERROR", errors: [], requestId: req.requestId });
};

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ success: false, message: "Route not found", code: "NOT_FOUND", errors: [], requestId: req.requestId });
};

export function validate(schema: { body?: ZodSchema; query?: ZodSchema; params?: ZodSchema }): RequestHandler {
  return (req, _res, next) => {
    const errors: { field: string; message: string }[] = [];
    for (const part of ["body", "query", "params"] as const) {
      const s = schema[part];
      if (!s) continue;
      const result = s.safeParse(req[part]);
      if (!result.success) {
        for (const issue of result.error.issues) errors.push({ field: issue.path.join(".") || part, message: issue.message });
      } else {
        (req as unknown as Record<string, unknown>)[part] = result.data;
      }
    }
    if (errors.length) return next(validationError(errors));
    next();
  };
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.header("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return next(unauthorized("Missing bearer token"));
  try { req.user = verifyAccessToken(token); next(); }
  catch { next(unauthorized("Invalid or expired token")); }
};

export function requirePermission(permission: string): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!req.user.permissions.includes(permission)) return next(forbidden(`Missing permission ${permission}`));
    next();
  };
}
/** Resource-level authorization: owner, or holder of the given permission. */
export function canAccessResource(req: Request, ownerId: string, permission: string): boolean {
  return req.user?.sub === ownerId || (req.user?.permissions.includes(permission) ?? false);
}

export function rateLimit(max: number, windowMs = env.RATE_LIMIT_WINDOW_MS): RequestHandler {
  return asyncHandler(async (req, res, next) => {
    const key = `ratelimit:${req.ip}:${req.baseUrl}${req.path}`;
    const count = await cache.incr(key, windowMs);
    res.setHeader("x-ratelimit-limit", String(max));
    res.setHeader("x-ratelimit-remaining", String(Math.max(0, max - count)));
    if (count > max) throw tooMany();
    next();
  });
}

/**
 * Idempotency: send `Idempotency-Key` on POSTs. A retry with the same key
 * and body replays the stored response instead of re-executing; the same
 * key with a different body is a 409. Records expire after the TTL.
 */
export const idempotency: RequestHandler = asyncHandler(async (req, res, next) => {
  const key = req.header("idempotency-key");
  if (!key || req.method !== "POST") return next();
  const scoped = `${req.user?.sub ?? "anon"}:${req.method}:${req.originalUrl}:${key}`;
  const requestHash = createHash("sha256").update(JSON.stringify(req.body ?? {})).digest("hex");
  let existing = store.idempotency.get(scoped);
  if (!existing && usePrisma) {
    const db = await getPrisma();
    const row = await db.idempotencyRecord.findUnique({ where: { key: scoped } }).catch(() => null);
    if (row) existing = { key: row.key, requestHash: row.requestHash, status: row.status, body: row.body, expiresAt: row.expiresAt, createdAt: row.createdAt };
  }
  if (existing && existing.expiresAt > new Date()) {
    if (existing.requestHash !== requestHash) throw conflict("Idempotency-Key already used with a different body");
    res.setHeader("idempotency-replayed", "true");
    return res.status(existing.status).json(existing.body);
  }
  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.statusCode < 500) {
      const record = {
        key: scoped, requestHash, status: res.statusCode, body,
        expiresAt: new Date(Date.now() + env.IDEMPOTENCY_TTL_HOURS * 3600_000), createdAt: new Date(),
      };
      store.idempotency.set(scoped, record);
      if (usePrisma) {
        void getPrisma().then((db) => db.idempotencyRecord.upsert({
          where: { key: scoped }, update: record, create: record,
        })).catch(() => undefined);
      }
    }
    return originalJson(body);
  }) as Response["json"];
  next();
});
