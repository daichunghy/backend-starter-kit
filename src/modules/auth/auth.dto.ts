import type { User } from "../../lib/store.js";
export interface UserDto { id: string; email: string; name: string; emailVerified: boolean; totpEnabled: boolean; roles: string[]; createdAt: string }
export function toUserDto(user: User, roleNames: string[]): UserDto {
  return { id: user.id, email: user.email, name: user.name, emailVerified: user.emailVerified, totpEnabled: user.totpEnabled, roles: roleNames, createdAt: user.createdAt.toISOString() };
}
