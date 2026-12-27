import type { FileRecord } from "../../lib/store.js";
export const toFileDto = (file: FileRecord) => ({
  id: file.id, ownerId: file.ownerId, filename: file.filename, mimeType: file.mimeType,
  size: file.size, checksum: file.checksum, storageKey: file.storageKey, createdAt: file.createdAt.toISOString(),
});
