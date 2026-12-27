import { forbidden, notFound } from "../../lib/errors.js";
import { enqueue } from "../../lib/queue.js";
import { newId, type Notification } from "../../lib/store.js";
import { toNotificationDto } from "./notifications.dto.js";
import { notificationsRepository as repo } from "./notifications.repository.js";
export const notificationsService = {
  async create(input: { userId: string; title: string; body: string }) {
    const n: Notification = { id: newId(), ...input, read: false, createdAt: new Date() };
    await repo.save(n);
    await enqueue("notification", { userId: n.userId, title: n.title });
    return toNotificationDto(n);
  },
  async listMine(userId: string) { return (await repo.forUser(userId)).map(toNotificationDto); },
  async markRead(id: string, userId: string) {
    const n = await repo.byId(id);
    if (!n) throw notFound("Notification not found");
    if (n.userId !== userId) throw forbidden();
    n.read = true;
    await repo.save(n);
    return toNotificationDto(n);
  },
};
