import { Router } from "express";
import { asyncHandler, requireAuth, requirePermission, validate } from "../../middleware/index.js";
import { auditController as c } from "./audit.controller.js";
import * as v from "./audit.validation.js";
export const auditRoutes = Router();
auditRoutes.use(requireAuth, requirePermission("audit:read"));
auditRoutes.get("/", validate({ query: v.auditQuerySchema }), asyncHandler(c.list));
