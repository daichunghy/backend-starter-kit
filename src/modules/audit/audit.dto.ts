import type { AuditLog } from "../../lib/store.js";
export const toAuditDto = (a: AuditLog) => ({ id: a.id, actorId: a.actorId, action: a.action, resource: a.resource, meta: a.meta, createdAt: a.createdAt.toISOString() });
