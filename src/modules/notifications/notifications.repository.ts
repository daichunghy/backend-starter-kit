import { toNotification } from "../../lib/mappers.js";
import { getPrisma, usePrisma } from "../../lib/prisma.js";
import { store, type Notification } from "../../lib/store.js";

export const notificationsRepository = {
  async forUser(userId: string): Promise<Notification[]> {
    if (!usePrisma) return [...store.notifications.values()].filter((n) => n.userId === userId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const db = await getPrisma();
    return (await db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" } })).map(toNotification);
  },
  async byId(id: string): Promise<Notification | undefined> {
    if (!usePrisma) return store.notifications.get(id);
    const db = await getPrisma();
    const row = await db.notification.findUnique({ where: { id } });
    return row ? toNotification(row) : undefined;
  },
  async save(n: Notification): Promise<Notification> {
    if (!usePrisma) { store.notifications.set(n.id, n); return n; }
    const db = await getPrisma();
    const { id, createdAt, ...data } = n; void createdAt;
    await db.notification.upsert({ where: { id }, update: data, create: { id, ...data } });
    return n;
  },
};
