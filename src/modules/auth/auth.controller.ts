import type { Request, Response } from "express";
import { ok } from "../../middleware/index.js";
import { authService } from "./auth.service.js";
const meta = (req: Request) => ({ userAgent: req.header("user-agent") ?? "", ip: req.ip ?? "" });
export const authController = {
  register: async (req: Request, res: Response) => ok(res, await authService.register(req.body, meta(req)), 201),
  verifyEmail: async (req: Request, res: Response) => ok(res, await authService.verifyEmail(req.body.token)),
  login: async (req: Request, res: Response) => ok(res, await authService.login(req.body, meta(req))),
  refresh: async (req: Request, res: Response) => ok(res, await authService.refresh(req.body.refreshToken, meta(req))),
  logout: async (req: Request, res: Response) => ok(res, await authService.logout(req.body.refreshToken)),
  forgotPassword: async (req: Request, res: Response) => ok(res, await authService.forgotPassword(req.body.email)),
  resetPassword: async (req: Request, res: Response) => ok(res, await authService.resetPassword(req.body.token, req.body.password)),
  setup2fa: async (req: Request, res: Response) => ok(res, await authService.setup2fa(req.user!.sub)),
  verify2fa: async (req: Request, res: Response) => ok(res, await authService.verify2fa(req.user!.sub, req.body.code)),
  disable2fa: async (req: Request, res: Response) => ok(res, await authService.disable2fa(req.user!.sub, req.body.code)),
  listSessions: async (req: Request, res: Response) => ok(res, await authService.listSessions(req.user!.sub)),
  revokeSession: async (req: Request, res: Response) => ok(res, await authService.revokeSession(req.user!.sub, req.params.id)),
};
