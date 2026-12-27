import { describe, expect, it } from "vitest";
import { cache } from "../src/lib/cache.js";
import { enqueue, registerHandler } from "../src/lib/queue.js";
import { store } from "../src/lib/store.js";
import { generateTotpSecret, totpCode, verifyTotp } from "../src/lib/totp.js";

describe("totp", () => {
  it("generates and verifies codes", () => {
    const secret = generateTotpSecret();
    expect(secret.length).toBeGreaterThanOrEqual(16);
    expect(verifyTotp(secret, totpCode(secret))).toBe(true);
    expect(verifyTotp(secret, "000000")).toBe(totpCode(secret) === "000000");
  });
});
describe("cache", () => {
  it("set/get/invalidate prefix", async () => {
    await cache.set("x:1", { a: 1 }, 60);
    expect(await cache.get("x:1")).toEqual({ a: 1 });
    await cache.invalidatePrefix("x:");
    expect(await cache.get("x:1")).toBeNull();
  });
});
describe("queue", () => {
  it("retries then marks failed", async () => {
    store.reset();
    registerHandler("always-fails", async () => { throw new Error("boom"); });
    const job = await enqueue("always-fails", {}, { maxAttempts: 1 });
    await new Promise((r) => setTimeout(r, 50));
    expect(store.jobs.get(job.id)?.status).toBe("failed");
    expect(store.jobs.get(job.id)?.lastError).toBe("boom");
  });
  it("transaction rolls back on throw", async () => {
    store.reset();
    await expect(store.transaction(async () => {
      store.auditLogs.push({ id: "1", actorId: null, action: "x", resource: "y", meta: {}, createdAt: new Date() });
      throw new Error("rollback");
    })).rejects.toThrow("rollback");
    expect(store.auditLogs).toHaveLength(0);
  });
});

import { emailEnabled, passwordResetEmail, sendEmail, verificationEmail } from "../src/lib/email.js";
import { usePrisma } from "../src/lib/prisma.js";
import { s3Enabled, storage } from "../src/lib/storage.js";

describe("email/storage/persistence fallbacks (no external services in tests)", () => {
  it("email uses dev log transport without SMTP_HOST and builds links", async () => {
    expect(emailEnabled).toBe(false);
    expect(verificationEmail("a@test.dev", "tok").text).toContain("/verify-email?token=tok");
    expect(passwordResetEmail("a@test.dev", "tok").text).toContain("/reset-password?token=tok");
    await expect(sendEmail({ to: "a@test.dev", subject: "Hi", text: "hello" }))
      .resolves.toEqual({ delivered: false, provider: "dev-log" });
  });
  it("storage round-trips in memory without S3_BUCKET", async () => {
    expect(s3Enabled).toBe(false);
    await storage.put("uploads/test/hello.txt", Buffer.from("hello"), "text/plain");
    expect((await storage.get("uploads/test/hello.txt"))?.toString()).toBe("hello");
    await storage.delete("uploads/test/hello.txt");
    expect(await storage.get("uploads/test/hello.txt")).toBeNull();
  });
  it("prisma persistence is off without DATABASE_URL in tests", () => {
    expect(usePrisma).toBe(false);
  });
});
