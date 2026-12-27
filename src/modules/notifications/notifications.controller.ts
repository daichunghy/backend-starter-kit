import type { Request, Response } from "express";
import { ok } from "../../middleware/index.js";
import { notificationsService } from "./notifications.service.js";
export const notificationsController = {
  create: async (req: Request, res: Response) => ok(res, await notificationsService.create(req.body), 201),
  listMine: async (req: Request, res: Response) => ok(res, await notificationsService.listMine(req.user!.sub)),
  markRead: async (req: Request, res: Response) => ok(res, await notificationsService.markRead(req.params.id, req.user!.sub)),
};
