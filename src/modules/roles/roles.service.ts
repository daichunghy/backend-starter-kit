import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { newId, type Role } from "../../lib/store.js";
import { auditService } from "../audit/audit.service.js";
import { toRoleDto } from "./roles.dto.js";
import { rolesRepository as repo } from "./roles.repository.js";

async function permissionIds(names: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const name of names) {
    const p = await repo.permissionByName(name);
    if (!p) throw badRequest(`Unknown permission ${name}`);
    ids.push(p.id);
  }
  return ids;
}
async function dto(role: Role) { return toRoleDto(role, await repo.permissionNames(role.permissionIds)); }
export const rolesService = {
  async list() { return Promise.all((await repo.all()).map(dto)); },
  async listPermissions() { return (await repo.permissions()).map((p) => ({ id: p.id, name: p.name, description: p.description })); },
  async create(input: { name: string; description: string; permissions: string[] }, actorId: string) {
    if (await repo.byName(input.name)) throw conflict("Role already exists");
    const role: Role = { id: newId(), name: input.name, description: input.description, permissionIds: await permissionIds(input.permissions), createdAt: new Date() };
    await repo.save(role);
    await auditService.log(actorId, "roles.create", `role:${role.id}`);
    return dto(role);
  },
  async update(id: string, input: { description?: string; permissions?: string[] }, actorId: string) {
    const role = await repo.byId(id);
    if (!role) throw notFound("Role not found");
    if (input.description !== undefined) role.description = input.description;
    if (input.permissions) role.permissionIds = await permissionIds(input.permissions);
    await repo.save(role);
    await auditService.log(actorId, "roles.update", `role:${id}`);
    return dto(role);
  },
  async remove(id: string, actorId: string) {
    const role = await repo.byId(id);
    if (!role) throw notFound("Role not found");
    if (["admin", "user"].includes(role.name)) throw badRequest("Built-in roles cannot be deleted");
    await repo.remove(id);
    await auditService.log(actorId, "roles.delete", `role:${id}`);
    return { deleted: true };
  },
};
