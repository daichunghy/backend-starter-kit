import { Router } from "express";
import { asyncHandler, requireAuth, requirePermission, validate } from "../../middleware/index.js";
import { notificationsController as c } from "./notifications.controller.js";
import * as v from "./notifications.validation.js";
export const notificationsRoutes = Router();
notificationsRoutes.use(requireAuth);
notificationsRoutes.get("/", asyncHandler(c.listMine));
notificationsRoutes.post("/", requirePermission("notifications:create"), validate({ body: v.createNotificationSchema }), asyncHandler(c.create));
notificationsRoutes.patch("/:id/read", asyncHandler(c.markRead));
