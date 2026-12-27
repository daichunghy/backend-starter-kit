import type { Request, Response } from "express";
import { ok } from "../../middleware/index.js";
import { toFileDto } from "./files.dto.js";
import { filesService } from "./files.service.js";
const has = (req: Request, p: string) => req.user?.permissions.includes(p) ?? false;
export const filesController = {
  upload: async (req: Request, res: Response) => ok(res, await filesService.upload(req.user!.sub, req.file), 201),
  listMine: async (req: Request, res: Response) => ok(res, await filesService.listMine(req.user!.sub)),
  get: async (req: Request, res: Response) => ok(res, toFileDto(await filesService.get(req.params.id, req.user!.sub, has(req, "files:read") && has(req, "audit:read")))),
  download: async (req: Request, res: Response) => {
    const { file, content } = await filesService.download(req.params.id, req.user!.sub, has(req, "audit:read"));
    res.setHeader("content-type", file.mimeType);
    res.setHeader("content-disposition", `attachment; filename="${file.filename}"`);
    return res.send(content);
  },
  remove: async (req: Request, res: Response) => ok(res, await filesService.remove(req.params.id, req.user!.sub, has(req, "audit:read"))),
};
