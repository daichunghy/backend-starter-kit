import { toSession, toToken, toUser, userData, userInclude } from "../../lib/mappers.js";
import { getPrisma, usePrisma } from "../../lib/prisma.js";
import { store, type OneTimeToken, type Session, type User } from "../../lib/store.js";

export const authRepository = {
  async userByEmail(email: string): Promise<User | undefined> {
    if (!usePrisma) return [...store.users.values()].find((u) => u.email === email.toLowerCase());
    const db = await getPrisma();
    const row = await db.user.findUnique({ where: { email: email.toLowerCase() }, include: userInclude });
    return row ? toUser(row) : undefined;
  },
  async userById(id: string): Promise<User | undefined> {
    if (!usePrisma) return store.users.get(id);
    const db = await getPrisma();
    const row = await db.user.findUnique({ where: { id }, include: userInclude });
    return row ? toUser(row) : undefined;
  },
  async saveUser(u: User): Promise<User> {
    if (!usePrisma) { store.users.set(u.id, u); return u; }
    const db = await getPrisma();
    await db.user.upsert({ where: { id: u.id }, update: userData(u), create: { id: u.id, ...userData(u) } });
    await db.userRole.deleteMany({ where: { userId: u.id } });
    for (const roleId of u.roleIds) await db.userRole.create({ data: { userId: u.id, roleId } });
    return u;
  },
  async saveSession(s: Session): Promise<Session> {
    if (!usePrisma) { store.sessions.set(s.id, s); return s; }
    const db = await getPrisma();
    const { id, createdAt, ...data } = s; void createdAt;
    await db.session.upsert({ where: { id }, update: data, create: { id, ...data } });
    return s;
  },
  async sessionByHash(hash: string): Promise<Session | undefined> {
    if (!usePrisma) return [...store.sessions.values()].find((s) => s.refreshTokenHash === hash);
    const db = await getPrisma();
    const row = await db.session.findUnique({ where: { refreshTokenHash: hash } });
    return row ? toSession(row) : undefined;
  },
  async sessionById(id: string): Promise<Session | undefined> {
    if (!usePrisma) return store.sessions.get(id);
    const db = await getPrisma();
    const row = await db.session.findUnique({ where: { id } });
    return row ? toSession(row) : undefined;
  },
  async sessionsForUser(userId: string): Promise<Session[]> {
    if (!usePrisma) return [...store.sessions.values()].filter((s) => s.userId === userId && !s.revoked);
    const db = await getPrisma();
    return (await db.session.findMany({ where: { userId, revoked: false } })).map(toSession);
  },
  async revokeFamily(familyId: string): Promise<void> {
    if (!usePrisma) { for (const s of store.sessions.values()) if (s.familyId === familyId) s.revoked = true; return; }
    const db = await getPrisma();
    await db.session.updateMany({ where: { familyId }, data: { revoked: true } });
  },
  async revokeAllForUser(userId: string): Promise<void> {
    if (!usePrisma) { for (const s of store.sessions.values()) if (s.userId === userId) s.revoked = true; return; }
    const db = await getPrisma();
    await db.session.updateMany({ where: { userId }, data: { revoked: true } });
  },
  async saveToken(t: OneTimeToken): Promise<OneTimeToken> {
    if (!usePrisma) { store.tokens.set(t.id, t); return t; }
    const db = await getPrisma();
    await db.oneTimeToken.upsert({ where: { id: t.id }, update: { usedAt: t.usedAt }, create: t });
    return t;
  },
  async tokenByHash(hash: string, type: OneTimeToken["type"]): Promise<OneTimeToken | undefined> {
    if (!usePrisma) return [...store.tokens.values()].find((t) => t.tokenHash === hash && t.type === type && !t.usedAt && t.expiresAt > new Date());
    const db = await getPrisma();
    const row = await db.oneTimeToken.findFirst({ where: { tokenHash: hash, type, usedAt: null, expiresAt: { gt: new Date() } } });
    return row ? toToken(row) : undefined;
  },
};
