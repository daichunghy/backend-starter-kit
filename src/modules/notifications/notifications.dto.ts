import type { Notification } from "../../lib/store.js";
export const toNotificationDto = (n: Notification) => ({ id: n.id, userId: n.userId, title: n.title, body: n.body, read: n.read, createdAt: n.createdAt.toISOString() });
