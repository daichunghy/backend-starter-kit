import { roleInclude, toPermission, toRole } from "../../lib/mappers.js";
import { getPrisma, usePrisma } from "../../lib/prisma.js";
import { store, type Permission, type Role, type User } from "../../lib/store.js";

export const rolesRepository = {
  async all(): Promise<Role[]> {
    if (!usePrisma) return [...store.roles.values()];
    const db = await getPrisma();
    return (await db.role.findMany({ include: roleInclude })).map(toRole);
  },
  async byId(id: string): Promise<Role | undefined> {
    if (!usePrisma) return store.roles.get(id);
    const db = await getPrisma();
    const row = await db.role.findUnique({ where: { id }, include: roleInclude });
    return row ? toRole(row) : undefined;
  },
  async byName(name: string): Promise<Role | undefined> {
    if (!usePrisma) return store.roleByName(name);
    const db = await getPrisma();
    const row = await db.role.findUnique({ where: { name }, include: roleInclude });
    return row ? toRole(row) : undefined;
  },
  async save(r: Role): Promise<Role> {
    if (!usePrisma) { store.roles.set(r.id, r); return r; }
    const db = await getPrisma();
    await db.role.upsert({ where: { id: r.id }, update: { name: r.name, description: r.description }, create: { id: r.id, name: r.name, description: r.description } });
    await db.rolePermission.deleteMany({ where: { roleId: r.id } });
    for (const permissionId of r.permissionIds) await db.rolePermission.create({ data: { roleId: r.id, permissionId } });
    return r;
  },
  async remove(id: string): Promise<boolean> {
    if (!usePrisma) return store.roles.delete(id);
    const db = await getPrisma();
    await db.role.delete({ where: { id } }).catch(() => undefined);
    return true;
  },
  async permissions(): Promise<Permission[]> {
    if (!usePrisma) return [...store.permissions.values()];
    const db = await getPrisma();
    return (await db.permission.findMany()).map(toPermission);
  },
  async permissionByName(name: string): Promise<Permission | undefined> {
    if (!usePrisma) return store.permissionByName(name);
    const db = await getPrisma();
    const row = await db.permission.findUnique({ where: { name } });
    return row ? toPermission(row) : undefined;
  },
  async permissionNames(ids: string[]): Promise<string[]> {
    const all = await this.permissions();
    const byId = new Map(all.map((p) => [p.id, p.name]));
    return ids.map((id) => byId.get(id) ?? "").filter(Boolean);
  },
  async userRoleNames(user: User): Promise<string[]> {
    const roles = await this.all();
    const byId = new Map(roles.map((r) => [r.id, r.name]));
    return user.roleIds.map((id) => byId.get(id) ?? "").filter(Boolean);
  },
  async userPermissions(user: User): Promise<string[]> {
    if (!usePrisma) return store.userPermissions(user);
    const roles = (await this.all()).filter((r) => user.roleIds.includes(r.id));
    const names = new Set<string>();
    for (const role of roles) for (const n of await this.permissionNames(role.permissionIds)) names.add(n);
    return [...names];
  },
};
