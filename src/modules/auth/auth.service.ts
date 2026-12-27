import bcrypt from "bcryptjs";
import { env, isProd } from "../../config/env.js";
import { badRequest, conflict, unauthorized } from "../../lib/errors.js";
import { enqueue } from "../../lib/queue.js";
import { passwordResetEmail, verificationEmail } from "../../lib/email.js";
import { newId, type Session, type User } from "../../lib/store.js";
import { rolesRepository } from "../roles/roles.repository.js";
import { hashToken, randomToken, signAccessToken } from "../../lib/tokens.js";
import { generateTotpSecret, verifyTotp } from "../../lib/totp.js";
import { auditService } from "../audit/audit.service.js";
import { toUserDto } from "./auth.dto.js";
import { authRepository as repo } from "./auth.repository.js";

export async function publicUser(user: User) { return toUserDto(user, await rolesRepository.userRoleNames(user)); }

async function issueTokens(user: User, familyId: string, meta: { userAgent: string; ip: string }) {
  const refreshToken = randomToken();
  const session: Session = {
    id: newId(), userId: user.id, refreshTokenHash: hashToken(refreshToken), familyId,
    revoked: false, expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400_000),
    createdAt: new Date(), lastUsedAt: new Date(), userAgent: meta.userAgent, ip: meta.ip,
  };
  await repo.saveSession(session);
  const accessToken = signAccessToken({ sub: user.id, email: user.email, roles: await rolesRepository.userRoleNames(user), permissions: await rolesRepository.userPermissions(user) });
  return { accessToken, refreshToken, sessionId: session.id };
}
async function issueOneTimeToken(user: User, type: "email_verify" | "password_reset", ttlHours: number) {
  const token = randomToken();
  await repo.saveToken({ id: newId(), userId: user.id, type, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + ttlHours * 3600_000), usedAt: null });
  const message = type === "email_verify" ? verificationEmail(user.email, token) : passwordResetEmail(user.email, token);
  await enqueue("email", { ...message });
  return token;
}

export const authService = {
  async register(input: { email: string; name: string; password: string }, meta: { userAgent: string; ip: string }) {
    if (await repo.userByEmail(input.email)) throw conflict("Email already registered");
    const user: User = {
      id: newId(), email: input.email.toLowerCase(), name: input.name,
      passwordHash: await bcrypt.hash(input.password, env.BCRYPT_ROUNDS),
      emailVerified: false, failedLogins: 0, lockedUntil: null,
      totpSecret: null, totpEnabled: false,
      roleIds: [(await rolesRepository.byName("user"))!.id], createdAt: new Date(), updatedAt: new Date(),
    };
    await repo.saveUser(user);
    const verificationToken = await issueOneTimeToken(user, "email_verify", 24);
    await auditService.log(user.id, "auth.register", `user:${user.id}`);
    const tokens = await issueTokens(user, newId(), meta);
    return { user: await publicUser(user), ...tokens, ...(isProd ? {} : { verificationToken }) };
  },
  async verifyEmail(token: string) {
    const record = await repo.tokenByHash(hashToken(token), "email_verify");
    if (!record) throw badRequest("Invalid or expired verification token");
    record.usedAt = new Date();
    const user = (await repo.userById(record.userId))!;
    user.emailVerified = true; user.updatedAt = new Date(); await repo.saveToken(record); await repo.saveUser(user); await repo.saveUser(user);
    return { emailVerified: true };
  },
  async login(input: { email: string; password: string; totpCode?: string }, meta: { userAgent: string; ip: string }) {
    const user = await repo.userByEmail(input.email);
    if (!user) throw unauthorized("Invalid credentials");
    if (user.lockedUntil && user.lockedUntil > new Date()) throw unauthorized("Account locked. Try again later.");
    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      user.failedLogins += 1;
      if (user.failedLogins >= env.MAX_FAILED_LOGINS) {
        user.lockedUntil = new Date(Date.now() + env.LOCKOUT_MINUTES * 60_000);
        user.failedLogins = 0;
        await auditService.log(user.id, "auth.lockout", `user:${user.id}`);
      }
      await repo.saveUser(user);
      throw unauthorized("Invalid credentials");
    }
    if (user.totpEnabled) {
      if (!input.totpCode) throw unauthorized("Two-factor code required");
      if (!user.totpSecret || !verifyTotp(user.totpSecret, input.totpCode)) throw unauthorized("Invalid two-factor code");
    }
    user.failedLogins = 0; user.lockedUntil = null; await repo.saveUser(user);
    await auditService.log(user.id, "auth.login", `user:${user.id}`);
    const tokens = await issueTokens(user, newId(), meta);
    return { user: await publicUser(user), ...tokens };
  },
  async refresh(refreshToken: string, meta: { userAgent: string; ip: string }) {
    const session = await repo.sessionByHash(hashToken(refreshToken));
    if (!session) throw unauthorized("Invalid refresh token");
    if (session.revoked) { // reuse of a rotated token: kill the whole family
      await repo.revokeFamily(session.familyId);
      throw unauthorized("Refresh token reuse detected; session revoked");
    }
    if (session.expiresAt < new Date()) throw unauthorized("Refresh token expired");
    session.revoked = true; session.lastUsedAt = new Date(); await repo.saveSession(session);
    const user = (await repo.userById(session.userId))!;
    const tokens = await issueTokens(user, session.familyId, meta);
    return { user: await publicUser(user), ...tokens };
  },
  async logout(refreshToken: string) {
    const session = await repo.sessionByHash(hashToken(refreshToken));
    if (session) await repo.revokeFamily(session.familyId);
    return { loggedOut: true };
  },
  async forgotPassword(email: string) {
    const user = await repo.userByEmail(email);
    let resetToken: string | undefined;
    if (user) resetToken = await issueOneTimeToken(user, "password_reset", 1);
    return { sent: true, ...(!isProd && resetToken ? { resetToken } : {}) };
  },
  async resetPassword(token: string, password: string) {
    const record = await repo.tokenByHash(hashToken(token), "password_reset");
    if (!record) throw badRequest("Invalid or expired reset token");
    record.usedAt = new Date();
    const user = (await repo.userById(record.userId))!;
    user.passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
    user.failedLogins = 0; user.lockedUntil = null; user.updatedAt = new Date();
    await repo.saveToken(record); await repo.saveUser(user);
    await repo.revokeAllForUser(user.id);
    await auditService.log(user.id, "auth.password_reset", `user:${user.id}`);
    return { reset: true };
  },
  async setup2fa(userId: string) {
    const user = (await repo.userById(userId))!;
    user.totpSecret = generateTotpSecret(); await repo.saveUser(user);
    return { secret: user.totpSecret, otpauthUrl: `otpauth://totp/BackendStarterKit:${encodeURIComponent(user.email)}?secret=${user.totpSecret}&issuer=BackendStarterKit` };
  },
  async verify2fa(userId: string, code: string) {
    const user = (await repo.userById(userId))!;
    if (!user.totpSecret || !verifyTotp(user.totpSecret, code)) throw badRequest("Invalid two-factor code");
    user.totpEnabled = true; await repo.saveUser(user);
    return { totpEnabled: true };
  },
  async disable2fa(userId: string, code: string) {
    const user = (await repo.userById(userId))!;
    if (!user.totpSecret || !verifyTotp(user.totpSecret, code)) throw badRequest("Invalid two-factor code");
    user.totpEnabled = false; user.totpSecret = null; await repo.saveUser(user);
    return { totpEnabled: false };
  },
  async listSessions(userId: string) {
    return (await repo.sessionsForUser(userId)).map((s) => ({
      id: s.id, createdAt: s.createdAt.toISOString(), lastUsedAt: s.lastUsedAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(), userAgent: s.userAgent, ip: s.ip,
    }));
  },
  async revokeSession(userId: string, sessionId: string) {
    const session = await repo.sessionById(sessionId);
    if (!session || session.userId !== userId) throw badRequest("Session not found");
    await repo.revokeFamily(session.familyId);
    return { revoked: true };
  },
};
