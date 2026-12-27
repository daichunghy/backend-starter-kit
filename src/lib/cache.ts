import { env } from "../config/env.js";
import { logger } from "./logger.js";

/** Cache with in-memory default; uses Redis when REDIS_URL is set and reachable. */
interface Entry { value: string; expiresAt: number }
const memory = new Map<string, Entry>();
let redis: import("ioredis").Redis | null = null;
let redisTried = false;

async function getRedis() {
  if (!env.REDIS_URL) return null;
  if (redis) return redis;
  if (redisTried) return null;
  redisTried = true;
  try {
    const { default: Redis } = await import("ioredis");
    const client = new Redis(env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1, connectTimeout: 1500 });
    await client.connect();
    redis = client;
    logger.info("cache: redis connected");
  } catch (err) {
    logger.warn("cache: redis unavailable, using in-memory fallback", { error: String(err) });
    redis = null;
  }
  return redis;
}

export const cache = {
  async get<T>(key: string): Promise<T | null> {
    const r = await getRedis();
    if (r) { const v = await r.get(key); return v ? (JSON.parse(v) as T) : null; }
    const e = memory.get(key);
    if (!e || e.expiresAt < Date.now()) { memory.delete(key); return null; }
    return JSON.parse(e.value) as T;
  },
  async set(key: string, value: unknown, ttlSeconds = 60): Promise<void> {
    const r = await getRedis();
    if (r) { await r.set(key, JSON.stringify(value), "EX", ttlSeconds); return; }
    memory.set(key, { value: JSON.stringify(value), expiresAt: Date.now() + ttlSeconds * 1000 });
  },
  async del(key: string): Promise<void> {
    const r = await getRedis();
    if (r) { await r.del(key); return; }
    memory.delete(key);
  },
  /** Invalidation strategy: call after every mutation of the cached resource. */
  async invalidatePrefix(prefix: string): Promise<void> {
    const r = await getRedis();
    if (r) {
      const keys = await r.keys(`${prefix}*`);
      if (keys.length) await r.del(...keys);
      return;
    }
    for (const k of memory.keys()) if (k.startsWith(prefix)) memory.delete(k);
  },
  async incr(key: string, windowMs: number): Promise<number> {
    const r = await getRedis();
    if (r) {
      const n = await r.incr(key);
      if (n === 1) await r.pexpire(key, windowMs);
      return n;
    }
    const e = memory.get(key);
    if (!e || e.expiresAt < Date.now()) {
      memory.set(key, { value: "1", expiresAt: Date.now() + windowMs });
      return 1;
    }
    const n = Number(e.value) + 1;
    e.value = String(n);
    return n;
  },
  clearMemory() { memory.clear(); },
};
