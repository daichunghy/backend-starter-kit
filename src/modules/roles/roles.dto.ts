import type { Role } from "../../lib/store.js";
export function toRoleDto(role: Role, permissionNames: string[] = []) {
  return { id: role.id, name: role.name, description: role.description, permissions: permissionNames, createdAt: role.createdAt.toISOString() };
}
