import { createHash } from "node:crypto";
import { badRequest, forbidden, notFound } from "../../lib/errors.js";
import { storage } from "../../lib/storage.js";
import { newId, type FileRecord } from "../../lib/store.js";
import { auditService } from "../audit/audit.service.js";
import { toFileDto } from "./files.dto.js";
import { filesRepository as repo } from "./files.repository.js";
export const filesService = {
  async upload(ownerId: string, file: Express.Multer.File | undefined) {
    if (!file) throw badRequest("No file uploaded (field name: file)");
    const id = newId();
    const storageKey = `uploads/${ownerId}/${id}-${file.originalname}`;
    await storage.put(storageKey, file.buffer, file.mimetype);
    const record: FileRecord = {
      id, ownerId, filename: file.originalname, mimeType: file.mimetype,
      size: file.size, checksum: createHash("sha256").update(file.buffer).digest("hex"),
      storageKey, content: null, createdAt: new Date(),
    };
    await repo.save(record);
    await auditService.log(ownerId, "files.upload", `file:${record.id}`, { size: record.size, storageKey });
    return toFileDto(record);
  },
  async listMine(ownerId: string) { return (await repo.forOwner(ownerId)).map(toFileDto); },
  async get(id: string, userId: string, canReadAny: boolean) {
    const file = await repo.byId(id);
    if (!file) throw notFound("File not found");
    if (file.ownerId !== userId && !canReadAny) throw forbidden();
    return file;
  },
  async download(id: string, userId: string, canReadAny: boolean) {
    const file = await this.get(id, userId, canReadAny);
    const content = file.content ?? (await storage.get(file.storageKey));
    if (!content) throw notFound("File content not found in storage");
    return { file, content };
  },
  async remove(id: string, userId: string, canDeleteAny: boolean) {
    const file = await repo.byId(id);
    if (!file) throw notFound("File not found");
    if (file.ownerId !== userId && !canDeleteAny) throw forbidden();
    await storage.delete(file.storageKey);
    await repo.remove(id);
    await auditService.log(userId, "files.delete", `file:${id}`);
    return { deleted: true };
  },
};
