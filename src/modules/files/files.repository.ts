import { toFile } from "../../lib/mappers.js";
import { getPrisma, usePrisma } from "../../lib/prisma.js";
import { store, type FileRecord } from "../../lib/store.js";

export const filesRepository = {
  async forOwner(ownerId: string): Promise<FileRecord[]> {
    if (!usePrisma) return [...store.files.values()].filter((f) => f.ownerId === ownerId);
    const db = await getPrisma();
    return (await db.fileRecord.findMany({ where: { ownerId } })).map(toFile);
  },
  async byId(id: string): Promise<FileRecord | undefined> {
    if (!usePrisma) return store.files.get(id);
    const db = await getPrisma();
    const row = await db.fileRecord.findUnique({ where: { id } });
    return row ? toFile(row) : undefined;
  },
  async save(f: FileRecord): Promise<FileRecord> {
    if (!usePrisma) { store.files.set(f.id, f); return f; }
    const db = await getPrisma();
    const { content, createdAt, ...data } = f; void content; void createdAt;
    await db.fileRecord.upsert({ where: { id: f.id }, update: data, create: data });
    return f;
  },
  async remove(id: string): Promise<boolean> {
    if (!usePrisma) return store.files.delete(id);
    const db = await getPrisma();
    await db.fileRecord.delete({ where: { id } }).catch(() => undefined);
    return true;
  },
};
