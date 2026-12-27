import { toAudit } from "../../lib/mappers.js";
import { getPrisma, usePrisma } from "../../lib/prisma.js";
import { store, type AuditLog } from "../../lib/store.js";

export const auditRepository = {
  async append(log: AuditLog): Promise<AuditLog> {
    if (!usePrisma) { store.auditLogs.push(log); return log; }
    const db = await getPrisma();
    // actor may not exist as a row in edge cases; audit must never break the request
    await db.auditLog.create({ data: { id: log.id, actorId: log.actorId, action: log.action, resource: log.resource, meta: log.meta } })
      .catch(() => db.auditLog.create({ data: { id: log.id, actorId: null, action: log.action, resource: log.resource, meta: log.meta } }));
    return log;
  },
  async latest(limit: number): Promise<AuditLog[]> {
    if (!usePrisma) return [...store.auditLogs].slice(-limit).reverse();
    const db = await getPrisma();
    return (await db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: limit })).map(toAudit);
  },
};
