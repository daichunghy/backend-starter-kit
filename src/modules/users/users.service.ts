import bcrypt from "bcryptjs";
import { env } from "../../config/env.js";
import { cache } from "../../lib/cache.js";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { newId, type User } from "../../lib/store.js";
import { rolesRepository } from "../roles/roles.repository.js";
import { publicUser } from "../auth/auth.service.js";
import { auditService } from "../audit/audit.service.js";
import { usersRepository as repo } from "./users.repository.js";
import { paginate, sortBy } from "../../lib/pagination.js";
import type { ListUsersQuery } from "./users.validation.js";

const CACHE_PREFIX = "users:list:";
async function invalidate() { await cache.invalidatePrefix(CACHE_PREFIX); }

export const usersService = {
  async list(query: ListUsersQuery) {
    const { page, limit, q, emailVerified, sortBy: field, sortOrder } = query;
    const key = `${CACHE_PREFIX}${JSON.stringify(query)}`;
    type Result = ReturnType<typeof paginate<unknown>>;
    const cached = await cache.get<Result>(key);
    if (cached) return { ...cached, cached: true };
    let all = await repo.all();
    if (q) { const needle = q.toLowerCase(); all = all.filter(u => u.name.toLowerCase().includes(needle) || u.email.includes(needle)); }
    if (emailVerified !== undefined) all = all.filter(u => u.emailVerified === emailVerified);
    all = sortBy(all, u => field === "createdAt" ? u.createdAt : u[field], sortOrder);
    const pageResult = paginate(all, page, limit);
    const result = { ...pageResult, items: await Promise.all(pageResult.items.map(publicUser)) };
    await cache.set(key, result, 30);
    return { ...result, cached: false };
  },
  async get(id: string) {
    const user = await repo.byId(id);
    if (!user) throw notFound("User not found");
    return publicUser(user);
  },
  async create(input: { email: string; name: string; password: string; role?: string }, actorId: string) {
    if (await repo.byEmail(input.email)) throw conflict("Email already registered");
    const role = await rolesRepository.byName(input.role ?? "user");
    if (!role) throw badRequest(`Unknown role ${input.role}`);
    const user: User = {
      id: newId(), email: input.email.toLowerCase(), name: input.name,
      passwordHash: await bcrypt.hash(input.password, env.BCRYPT_ROUNDS),
      emailVerified: false, failedLogins: 0, lockedUntil: null, totpSecret: null, totpEnabled: false,
      roleIds: [role.id], createdAt: new Date(), updatedAt: new Date(),
    };
    await repo.save(user); await invalidate();
    await auditService.log(actorId, "users.create", `user:${user.id}`);
    return publicUser(user);
  },
  async update(id: string, input: { name?: string }, actorId: string) {
    const user = await repo.byId(id);
    if (!user) throw notFound("User not found");
    if (input.name) user.name = input.name;
    user.updatedAt = new Date(); await repo.save(user);
    await invalidate();
    await auditService.log(actorId, "users.update", `user:${id}`);
    return publicUser(user);
  },
  async remove(id: string, actorId: string) {
    if (!(await repo.byId(id))) throw notFound("User not found");
    await repo.remove(id); await invalidate();
    await auditService.log(actorId, "users.delete", `user:${id}`);
    return { deleted: true };
  },
  async assignRole(id: string, roleName: string, actorId: string) {
    const user = await repo.byId(id);
    if (!user) throw notFound("User not found");
    const role = await rolesRepository.byName(roleName);
    if (!role) throw badRequest(`Unknown role ${roleName}`);
    if (!user.roleIds.includes(role.id)) user.roleIds.push(role.id); await repo.save(user);
    await invalidate();
    await auditService.log(actorId, "users.assign_role", `user:${id}`, { role: roleName });
    return publicUser(user);
  },
};
