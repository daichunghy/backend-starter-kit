import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { cache } from "../src/lib/cache.js";
import { store } from "../src/lib/store.js";
import { totpCode } from "../src/lib/totp.js";

const app = createApp();
beforeEach(() => { store.reset(); cache.clearMemory(); });

async function register(email = "a@test.dev", password = "password123") {
  const res = await request(app).post("/api/v1/auth/register").send({ email, name: "A", password });
  expect(res.status).toBe(201);
  return res.body.data;
}
async function makeAdmin() {
  const data = await register("admin@test.dev");
  const user = [...store.users.values()][0];
  user.roleIds = [store.roleByName("admin")!.id];
  const login = await request(app).post("/api/v1/auth/login").send({ email: "admin@test.dev", password: "password123" });
  return { ...data, accessToken: login.body.data.accessToken };
}

describe("health & docs", () => {
  it("health, metrics, openapi", async () => {
    expect((await request(app).get("/api/v1/health")).body.data.status).toBe("ok");
    expect((await request(app).get("/api/v1/metrics")).status).toBe(200);
    expect((await request(app).get("/api/openapi.json")).body.openapi).toBe("3.0.3");
    expect((await request(app).get("/api/v2/health")).body.data.version).toBe("v2");
  });
  it("unified error shape", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({ email: "bad", name: "", password: "x" });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ success: false, code: "VALIDATION_ERROR" });
    expect(res.body.errors.length).toBeGreaterThan(0);
    expect(res.headers["x-request-id"]).toBeTruthy();
  });
});

describe("auth lifecycle", () => {
  it("register, verify email, login, refresh rotation + reuse detection, logout", async () => {
    const data = await register();
    expect(data.verificationToken).toBeTruthy();
    const verify = await request(app).post("/api/v1/auth/verify-email").send({ token: data.verificationToken });
    expect(verify.body.data.emailVerified).toBe(true);

    const login = await request(app).post("/api/v1/auth/login").send({ email: "a@test.dev", password: "password123" });
    expect(login.status).toBe(200);
    const oldRefresh = login.body.data.refreshToken;

    const refreshed = await request(app).post("/api/v1/auth/refresh").send({ refreshToken: oldRefresh });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.refreshToken).not.toBe(oldRefresh);

    const reuse = await request(app).post("/api/v1/auth/refresh").send({ refreshToken: oldRefresh });
    expect(reuse.status).toBe(401);
    const familyKilled = await request(app).post("/api/v1/auth/refresh").send({ refreshToken: refreshed.body.data.refreshToken });
    expect(familyKilled.status).toBe(401);
  });
  it("forgot/reset password revokes sessions", async () => {
    const data = await register();
    const forgot = await request(app).post("/api/v1/auth/forgot-password").send({ email: "a@test.dev" });
    expect(forgot.body.data.resetToken).toBeTruthy();
    const reset = await request(app).post("/api/v1/auth/reset-password").send({ token: forgot.body.data.resetToken, password: "newpassword123" });
    expect(reset.status).toBe(200);
    expect((await request(app).post("/api/v1/auth/refresh").send({ refreshToken: data.refreshToken })).status).toBe(401);
    expect((await request(app).post("/api/v1/auth/login").send({ email: "a@test.dev", password: "newpassword123" })).status).toBe(200);
  });
  it("account lockout after repeated failures", async () => {
    await register();
    for (let i = 0; i < 5; i++) {
      await request(app).post("/api/v1/auth/login").send({ email: "a@test.dev", password: "wrong-password" });
    }
    const res = await request(app).post("/api/v1/auth/login").send({ email: "a@test.dev", password: "password123" });
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/locked/i);
  });
  it("2FA setup + login with TOTP, sessions list/revoke", async () => {
    const data = await register();
    const setup = await request(app).post("/api/v1/auth/2fa/setup").set("Authorization", `Bearer ${data.accessToken}`);
    const secret = setup.body.data.secret;
    const verify = await request(app).post("/api/v1/auth/2fa/verify").set("Authorization", `Bearer ${data.accessToken}`).send({ code: totpCode(secret) });
    expect(verify.body.data.totpEnabled).toBe(true);
    expect((await request(app).post("/api/v1/auth/login").send({ email: "a@test.dev", password: "password123" })).status).toBe(401);
    const login = await request(app).post("/api/v1/auth/login").send({ email: "a@test.dev", password: "password123", totpCode: totpCode(secret) });
    expect(login.status).toBe(200);
    const sessions = await request(app).get("/api/v1/auth/sessions").set("Authorization", `Bearer ${login.body.data.accessToken}`);
    expect(sessions.body.data.length).toBeGreaterThan(0);
    const revoke = await request(app).delete(`/api/v1/auth/sessions/${sessions.body.data[0].id}`).set("Authorization", `Bearer ${login.body.data.accessToken}`);
    expect(revoke.body.data.revoked).toBe(true);
  });
});

describe("RBAC, users, roles", () => {
  it("permission checks and resource-level access", async () => {
    const plain = await register("plain@test.dev");
    const other = await register("other@test.dev");
    expect((await request(app).get("/api/v1/users").set("Authorization", `Bearer ${plain.accessToken}`)).status).toBe(200); // user role has users:read
    expect((await request(app).post("/api/v1/users").set("Authorization", `Bearer ${plain.accessToken}`).send({ email: "x@test.dev", name: "X", password: "password123" })).status).toBe(403);
    expect((await request(app).patch(`/api/v1/users/${other.user.id}`).set("Authorization", `Bearer ${plain.accessToken}`).send({ name: "Hacked" })).status).toBe(403);
    expect((await request(app).patch(`/api/v1/users/${plain.user.id}`).set("Authorization", `Bearer ${plain.accessToken}`).send({ name: "Renamed" })).status).toBe(200);
  });
  it("admin creates role with permissions and assigns it", async () => {
    const admin = await makeAdmin();
    const role = await request(app).post("/api/v1/roles").set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ name: "editor", description: "Edits users", permissions: ["users:read", "users:update"] });
    expect(role.status).toBe(201);
    expect(role.body.data.permissions).toContain("users:update");
    const bad = await request(app).post("/api/v1/roles").set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ name: "bad", permissions: ["nope:nope"] });
    expect(bad.status).toBe(400);
    const target = await register("target@test.dev");
    const assigned = await request(app).post(`/api/v1/users/${target.user.id}/roles`).set("Authorization", `Bearer ${admin.accessToken}`).send({ role: "editor" });
    expect(assigned.body.data.roles).toContain("editor");
    const audit = await request(app).get("/api/v1/audit").set("Authorization", `Bearer ${admin.accessToken}`);
    expect(audit.body.data.some((a: { action: string }) => a.action === "roles.create")).toBe(true);
  });
  it("users list caching + invalidation on create", async () => {
    const admin = await makeAdmin();
    const first = await request(app).get("/api/v1/users").set("Authorization", `Bearer ${admin.accessToken}`);
    expect(first.body.data.cached).toBe(false);
    const second = await request(app).get("/api/v1/users").set("Authorization", `Bearer ${admin.accessToken}`);
    expect(second.body.data.cached).toBe(true);
    await request(app).post("/api/v1/users").set("Authorization", `Bearer ${admin.accessToken}`).send({ email: "new@test.dev", name: "N", password: "password123" });
    const third = await request(app).get("/api/v1/users").set("Authorization", `Bearer ${admin.accessToken}`);
    expect(third.body.data.cached).toBe(false);
    expect(third.body.data.total).toBe(2);
  });
});

describe("notifications, files, idempotency", () => {
  it("notification create/list/mark-read enqueues job", async () => {
    const admin = await makeAdmin();
    const created = await request(app).post("/api/v1/notifications").set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ userId: admin.user.id, title: "Hi", body: "Hello" });
    expect(created.status).toBe(201);
    const list = await request(app).get("/api/v1/notifications").set("Authorization", `Bearer ${admin.accessToken}`);
    expect(list.body.data).toHaveLength(1);
    const read = await request(app).patch(`/api/v1/notifications/${created.body.data.id}/read`).set("Authorization", `Bearer ${admin.accessToken}`);
    expect(read.body.data.read).toBe(true);
    const jobs = await request(app).get("/api/v1/jobs");
    expect(jobs.body.data.jobs.some((j: { name: string }) => j.name === "notification")).toBe(true);
  });
  it("file upload/download/delete with owner checks", async () => {
    const a = await register("fa@test.dev");
    const b = await register("fb@test.dev");
    const up = await request(app).post("/api/v1/files").set("Authorization", `Bearer ${a.accessToken}`)
      .attach("file", Buffer.from("hello file"), "hello.txt");
    expect(up.status).toBe(201);
    expect(up.body.data.checksum).toHaveLength(64);
    expect((await request(app).get(`/api/v1/files/${up.body.data.id}/download`).set("Authorization", `Bearer ${b.accessToken}`)).status).toBe(403);
    const down = await request(app).get(`/api/v1/files/${up.body.data.id}/download`).set("Authorization", `Bearer ${a.accessToken}`);
    expect(down.text).toBe("hello file");
    expect((await request(app).delete(`/api/v1/files/${up.body.data.id}`).set("Authorization", `Bearer ${a.accessToken}`)).status).toBe(200);
  });
  it("idempotency replay + body mismatch conflict", async () => {
    const admin = await makeAdmin();
    const send = () => request(app).post("/api/v1/users").set("Authorization", `Bearer ${admin.accessToken}`)
      .set("Idempotency-Key", "key-1").send({ email: "idem@test.dev", name: "I", password: "password123" });
    const first = await send();
    const second = await send();
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.headers["idempotency-replayed"]).toBe("true");
    expect(second.body.data.id).toBe(first.body.data.id);
    const mismatch = await request(app).post("/api/v1/users").set("Authorization", `Bearer ${admin.accessToken}`)
      .set("Idempotency-Key", "key-1").send({ email: "different@test.dev", name: "D", password: "password123" });
    expect(mismatch.status).toBe(409);
  });
});
