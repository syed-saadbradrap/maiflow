import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { put, del } from "@vercel/blob";
import { nanoid } from "nanoid";

export type StoredObject = {
  url: string;
  storageKey: string;
  storageProvider: "vercel-blob" | "local";
};

const LOCAL_UPLOAD_DIR = path.join(process.cwd(), ".data", "uploads");

function hasBlobToken() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export function getActiveStorageProvider(): "vercel-blob" | "local" {
  return hasBlobToken() ? "vercel-blob" : "local";
}

export async function storeUpload(params: {
  organizationId: string;
  fileName: string;
  mimeType: string;
  body: Buffer;
}): Promise<StoredObject> {
  const safeName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storageKey = `${params.organizationId}/${nanoid(12)}-${safeName}`;

  if (hasBlobToken()) {
    const blob = await put(storageKey, params.body, {
      access: "public",
      contentType: params.mimeType,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    return {
      url: blob.url,
      storageKey,
      storageProvider: "vercel-blob",
    };
  }

  // Local development fallback only. Do not rely on this for production/ephemeral hosts.
  await mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
  const absolute = path.join(LOCAL_UPLOAD_DIR, storageKey.replaceAll("/", "__"));
  await writeFile(absolute, params.body);
  return {
    url: `/api/assets/file/${encodeURIComponent(storageKey)}`,
    storageKey,
    storageProvider: "local",
  };
}

export async function deleteStoredObject(params: {
  storageKey: string;
  storageProvider: string;
  url?: string;
}) {
  if (params.storageProvider === "vercel-blob" || hasBlobToken()) {
    if (params.url) {
      await del(params.url, { token: process.env.BLOB_READ_WRITE_TOKEN });
    }
    return;
  }

  const absolute = path.join(LOCAL_UPLOAD_DIR, params.storageKey.replaceAll("/", "__"));
  try {
    await unlink(absolute);
  } catch {
    // ignore missing file
  }
}

export function resolveLocalUploadPath(storageKey: string) {
  return path.join(LOCAL_UPLOAD_DIR, storageKey.replaceAll("/", "__"));
}
