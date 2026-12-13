import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  deleteCloudinaryPdf,
  getPrivatePdfUrl as getCloudinaryPdfUrl,
  isCloudinaryConfigured,
  uploadPrivatePdf as uploadCloudinaryPdf,
} from "./cloudinary";

const LOCAL_STORAGE_DIR = path.join(process.cwd(), ".printkaro-storage");

export type StorageProvider = "cloudinary" | "r2" | "local";

export function getActiveStorageProvider(): StorageProvider {
  if (isCloudinaryConfigured()) return "cloudinary";
  if (isR2Configured()) return "r2";
  return "local";
}

function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME
  );
}

let cachedR2Client: S3Client | null = null;

function getR2Client(): S3Client {
  if (cachedR2Client) return cachedR2Client;
  const accountId = process.env.R2_ACCOUNT_ID!;
  cachedR2Client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
  return cachedR2Client;
}

function sanitizeKey(fileKey: string): string {
  const cleaned = fileKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (cleaned.includes("..") || !/^[a-zA-Z0-9/_\-.]+$/.test(cleaned)) {
    throw new Error("Invalid file key.");
  }
  return cleaned;
}

function getLocalSigningSecret(): string {
  return (
    process.env.AGENT_KEY ||
    process.env.SESSION_SECRET ||
    "printkaro-local-storage-secret"
  );
}

export function signLocalFileQuery(fileKey: string, expUnix: number): string {
  const safeKey = sanitizeKey(fileKey);
  return crypto
    .createHmac("sha256", getLocalSigningSecret())
    .update(`${safeKey}:${expUnix}`)
    .digest("hex");
}

export function verifyLocalFileQuery(
  fileKey: string,
  expUnix: number,
  signature: string
): boolean {
  if (!Number.isFinite(expUnix) || expUnix < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = signLocalFileQuery(fileKey, expUnix);
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function readLocalPrivatePdf(fileKey: string): Promise<Buffer> {
  const safeKey = sanitizeKey(fileKey);
  const fullPath = path.resolve(LOCAL_STORAGE_DIR, safeKey);
  if (!fullPath.startsWith(path.resolve(LOCAL_STORAGE_DIR))) {
    throw new Error("Path traversal blocked.");
  }
  return fs.readFile(fullPath);
}

export async function uploadPrivatePdf(
  fileKey: string,
  buffer: Buffer
): Promise<void> {
  const safeKey = sanitizeKey(fileKey);

  if (isCloudinaryConfigured()) {
    await uploadCloudinaryPdf(safeKey, buffer);
    return;
  }

  if (isR2Configured()) {
    const client = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: safeKey,
        Body: buffer,
        ContentType: "application/pdf",
      })
    );
    return;
  }

  if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") {
    throw new Error(
      "Cloudinary or Cloudflare R2 storage credentials must be configured in production."
    );
  }

  const fullPath = path.resolve(LOCAL_STORAGE_DIR, safeKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);
}

export async function getSignedPdfUrl(
  fileKey: string,
  expiresInSeconds = 600,
  originOverride?: string
): Promise<string> {
  const safeKey = sanitizeKey(fileKey);

  if (isCloudinaryConfigured()) {
    return getCloudinaryPdfUrl(safeKey, expiresInSeconds);
  }

  if (isR2Configured()) {
    const client = getR2Client();
    const command = new GetObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: safeKey,
    });
    return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
  }

  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const sig = signLocalFileQuery(safeKey, exp);
  const baseUrl =
    originOverride ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000";
  const url = new URL("/api/agent/file", baseUrl);
  url.searchParams.set("key", safeKey);
  url.searchParams.set("exp", String(exp));
  url.searchParams.set("sig", sig);
  return url.toString();
}

export async function deletePrivatePdf(fileKey: string): Promise<void> {
  if (!fileKey) return;
  const safeKey = sanitizeKey(fileKey);

  if (isCloudinaryConfigured()) {
    await deleteCloudinaryPdf(safeKey);
    return;
  }

  if (isR2Configured()) {
    const client = getR2Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: safeKey,
      })
    );
    return;
  }

  const fullPath = path.resolve(LOCAL_STORAGE_DIR, safeKey);
  try {
    await fs.unlink(fullPath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      throw err;
    }
  }
}
