import { Router } from "express";
import { asyncHandler, requireAuth, requirePermission, validate } from "../../middleware/index.js";
import { usersController as c } from "./users.controller.js";
import * as v from "./users.validation.js";
export const usersRoutes = Router();
usersRoutes.use(requireAuth);
usersRoutes.get("/", requirePermission("users:read"), validate({ query: v.listQuerySchema }), asyncHandler(c.list));
usersRoutes.get("/:id", asyncHandler(c.get)); // resource-level: self or users:read
usersRoutes.post("/", requirePermission("users:create"), validate({ body: v.createUserSchema }), asyncHandler(c.create));
usersRoutes.patch("/:id", validate({ body: v.updateUserSchema }), asyncHandler(c.update));
usersRoutes.delete("/:id", requirePermission("users:delete"), asyncHandler(c.remove));
usersRoutes.post("/:id/roles", requirePermission("roles:update"), validate({ body: v.assignRoleSchema }), asyncHandler(c.assignRole));
