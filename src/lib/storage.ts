import { env } from "../config/env.js";
import { logger } from "./logger.js";

/**
 * File storage abstraction. When S3_BUCKET is set, objects go to any
 * S3-compatible storage (AWS S3, MinIO, R2, ...) via @aws-sdk/client-s3;
 * otherwise bytes are held in memory (dev/test fallback). The database
 * only ever stores the storageKey.
 */
export const s3Enabled = Boolean(env.S3_BUCKET);
const memory = new Map<string, Buffer>();

type S3Like={send:(cmd:unknown)=>Promise<{Body:{transformToByteArray:()=>Promise<Uint8Array>}}>} ;
let s3: S3Like | null = null;
async function getS3() {
  if (!s3) {
    const { S3Client } = await import("@aws-sdk/client-s3");
    s3 = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT || undefined,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: env.S3_ACCESS_KEY_ID
        ? { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? "" }
        : undefined, // fall back to the AWS default credential chain
    }) as unknown as S3Like;
    logger.info("storage: S3 enabled", { bucket: env.S3_BUCKET });
  }
  return s3;
}

export const storage = {
  async put(key: string, body: Buffer, contentType: string): Promise<string> {
    if (!s3Enabled) { memory.set(key, body); return key; }
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    await (await getS3()).send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: body, ContentType: contentType }));
    return key;
  },
  async get(key: string): Promise<Buffer | null> {
    if (!s3Enabled) return memory.get(key) ?? null;
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const res = await (await getS3()).send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  },
  async delete(key: string): Promise<void> {
    if (!s3Enabled) { memory.delete(key); return; }
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    await (await getS3()).send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  },
};
