import type { Request, Response } from "express";
import { forbidden } from "../../lib/errors.js";
import { canAccessResource, ok } from "../../middleware/index.js";
import { usersService } from "./users.service.js";
export const usersController = {
  list: async (req: Request, res: Response) => ok(res, await usersService.list(req.query as never)),
  get: async (req: Request, res: Response) => {
    if (!canAccessResource(req, req.params.id, "users:read")) throw forbidden();
    return ok(res, await usersService.get(req.params.id));
  },
  create: async (req: Request, res: Response) => ok(res, await usersService.create(req.body, req.user!.sub), 201),
  update: async (req: Request, res: Response) => {
    if (!canAccessResource(req, req.params.id, "users:update")) throw forbidden();
    return ok(res, await usersService.update(req.params.id, req.body, req.user!.sub));
  },
  remove: async (req: Request, res: Response) => ok(res, await usersService.remove(req.params.id, req.user!.sub)),
  assignRole: async (req: Request, res: Response) => ok(res, await usersService.assignRole(req.params.id, req.body.role, req.user!.sub)),
};
