import { newId } from "../../lib/store.js";
import { toAuditDto } from "./audit.dto.js";
import { auditRepository as repo } from "./audit.repository.js";
export const auditService = {
  async log(actorId: string | null, action: string, resource: string, meta: Record<string, unknown> = {}) {
    return repo.append({ id: newId(), actorId, action, resource, meta, createdAt: new Date() });
  },
  async list(limit: number) { return (await repo.latest(limit)).map(toAuditDto); },
};
