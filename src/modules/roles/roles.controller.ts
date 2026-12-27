import type { Request, Response } from "express";
import { ok } from "../../middleware/index.js";
import { rolesService } from "./roles.service.js";
export const rolesController = {
  list: async (_req: Request, res: Response) => ok(res, await rolesService.list()),
  permissions: async (_req: Request, res: Response) => ok(res, await rolesService.listPermissions()),
  create: async (req: Request, res: Response) => ok(res, await rolesService.create(req.body, req.user!.sub), 201),
  update: async (req: Request, res: Response) => ok(res, await rolesService.update(req.params.id, req.body, req.user!.sub)),
  remove: async (req: Request, res: Response) => ok(res, await rolesService.remove(req.params.id, req.user!.sub)),
};
