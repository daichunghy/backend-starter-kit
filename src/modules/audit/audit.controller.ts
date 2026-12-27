import type { Request, Response } from "express";
import { ok } from "../../middleware/index.js";
import { auditService } from "./audit.service.js";
export const auditController = {
  list: async (req: Request, res: Response) => ok(res, await auditService.list(req.query.limit as unknown as number)),
};
