import { toUser, userData, userInclude } from "../../lib/mappers.js";
import { getPrisma, usePrisma } from "../../lib/prisma.js";
import { store, type User } from "../../lib/store.js";
import { authRepository } from "../auth/auth.repository.js";

export const usersRepository = {
  async all(): Promise<User[]> {
    if (!usePrisma) return [...store.users.values()].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const db = await getPrisma();
    return (await db.user.findMany({ include: userInclude, orderBy: { createdAt: "asc" } })).map(toUser);
  },
  byId: (id: string) => authRepository.userById(id),
  byEmail: (email: string) => authRepository.userByEmail(email),
  save: (u: User) => authRepository.saveUser(u),
  async remove(id: string): Promise<boolean> {
    if (!usePrisma) return store.users.delete(id);
    const db = await getPrisma();
    await db.user.delete({ where: { id } }).catch(() => undefined);
    return true;
  },
  // re-exported for services that need raw fields
  _userData: userData,
};
