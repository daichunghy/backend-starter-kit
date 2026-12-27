import { randomUUID } from "node:crypto";

/**
 * In-memory data store used when DATABASE_URL is absent so the kit runs and
 * tests pass with zero external services. When DATABASE_URL is set,
 * repositories use Prisma/PostgreSQL instead (see src/lib/prisma.ts).
 */
export interface User {
  id: string; email: string; name: string; passwordHash: string;
  emailVerified: boolean; failedLogins: number; lockedUntil: Date | null;
  totpSecret: string | null; totpEnabled: boolean; roleIds: string[];
  createdAt: Date; updatedAt: Date;
}
export interface Role { id: string; name: string; description: string; permissionIds: string[]; createdAt: Date }
export interface Permission { id: string; name: string; description: string }
export interface Session {
  id: string; userId: string; refreshTokenHash: string; familyId: string;
  revoked: boolean; expiresAt: Date; createdAt: Date; lastUsedAt: Date;
  userAgent: string; ip: string;
}
export interface OneTimeToken {
  id: string; userId: string; type: "email_verify" | "password_reset";
  tokenHash: string; expiresAt: Date; usedAt: Date | null;
}
export interface Notification { id: string; userId: string; title: string; body: string; read: boolean; createdAt: Date }
export interface FileRecord {
  id: string; ownerId: string; filename: string; mimeType: string; size: number;
  checksum: string; storageKey: string; content: Buffer | null; createdAt: Date;
}
export interface AuditLog { id: string; actorId: string | null; action: string; resource: string; meta: Record<string, unknown>; createdAt: Date }
export interface IdempotencyRecord {
  key: string; requestHash: string; status: number; body: unknown; expiresAt: Date; createdAt: Date;
}
export interface JobRecord {
  id: string; name: string; payload: Record<string, unknown>; status: "pending" | "completed" | "failed";
  attempts: number; maxAttempts: number; lastError: string | null; runAt: Date; createdAt: Date;
}

export const PERMISSIONS = [
  "users:create", "users:read", "users:update", "users:delete",
  "roles:create", "roles:read", "roles:update", "roles:delete",
  "notifications:create", "notifications:read",
  "files:create", "files:read", "files:delete",
  "audit:read",
] as const;

class Store {
  users = new Map<string, User>();
  roles = new Map<string, Role>();
  permissions = new Map<string, Permission>();
  sessions = new Map<string, Session>();
  tokens = new Map<string, OneTimeToken>();
  notifications = new Map<string, Notification>();
  files = new Map<string, FileRecord>();
  auditLogs: AuditLog[] = [];
  idempotency = new Map<string, IdempotencyRecord>();
  jobs = new Map<string, JobRecord>();

  constructor() { this.seedRbac(); }
  reset() {
    this.users.clear(); this.sessions.clear(); this.tokens.clear();
    this.notifications.clear(); this.files.clear(); this.auditLogs = [];
    this.idempotency.clear(); this.jobs.clear();
    this.roles.clear(); this.permissions.clear(); this.seedRbac();
  }
  private seedRbac() {
    for (const name of PERMISSIONS) {
      const p: Permission = { id: randomUUID(), name, description: name };
      this.permissions.set(p.id, p);
    }
    const all = [...this.permissions.values()].map((p) => p.id);
    const byName = (n: string) => [...this.permissions.values()].find((p) => p.name === n)!.id;
    const admin: Role = { id: randomUUID(), name: "admin", description: "Full access", permissionIds: all, createdAt: new Date() };
    const user: Role = {
      id: randomUUID(), name: "user", description: "Standard user",
      permissionIds: ["users:read", "notifications:read", "files:create", "files:read", "files:delete"].map(byName),
      createdAt: new Date(),
    };
    this.roles.set(admin.id, admin); this.roles.set(user.id, user);
  }
  roleByName(name: string) { return [...this.roles.values()].find((r) => r.name === name); }
  permissionByName(name: string) { return [...this.permissions.values()].find((p) => p.name === name); }
  userPermissions(user: User): string[] {
    const names = new Set<string>();
    for (const roleId of user.roleIds) {
      const role = this.roles.get(roleId);
      if (!role) continue;
      for (const pid of role.permissionIds) {
        const p = this.permissions.get(pid);
        if (p) names.add(p.name);
      }
    }
    return [...names];
  }
  /** Transaction helper example: run fn, roll back snapshots on throw. */
  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    const snapshot = {
      users: new Map(this.users), roles: new Map(this.roles),
      notifications: new Map(this.notifications), audit: [...this.auditLogs],
    };
    try { return await fn(); } catch (err) {
      this.users = snapshot.users; this.roles = snapshot.roles;
      this.notifications = snapshot.notifications; this.auditLogs = snapshot.audit;
      throw err;
    }
  }
}
export const store = new Store();
export const newId = () => randomUUID();
