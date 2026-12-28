/**
 * Server-side helpers for photo/media attachment storage.
 *
 * Storage path derives from DATABASE_URL so uploads automatically live beside
 * the SQLite database:
 *   - CapRover production (DATABASE_URL=file:/data/db.sqlite) -> /data/uploads
 *   - Local dev (DATABASE_URL=file:../data/db.sqlite)         -> ../data/uploads
 *
 * No Dockerfile or CapRover persistent mount changes are needed.
 */

import { mkdir, rm, unlink } from "node:fs/promises";
import path from "node:path";

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

/**
 * Resolve the persistent root directory for uploaded attachments.
 */
export function getUploadsRoot(): string {
  const envDir = process.env["UPLOADS_DIR"];
  if (envDir && envDir.trim().length > 0) {
    return path.resolve(envDir.trim());
  }

  const databaseUrl = process.env["DATABASE_URL"] || "file:../data/db.sqlite";
  const rawPath = databaseUrl.replace(/^file:/, "");
  if (!rawPath || rawPath === ":memory:") {
    return path.resolve("../data/uploads");
  }

  return path.resolve(path.dirname(rawPath), "uploads");
}

/**
 * Safely resolve a relative storageKey inside the uploads root,
 * rejecting any path traversal attempts.
 */
export function resolveUploadPath(storageKey: string): string {
  const root = getUploadsRoot();
  const normalized = storageKey.replace(/^[/\\]+/, "");
  const resolved = path.resolve(root, normalized);
  const rel = path.relative(root, resolved);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Invalid attachment storage key");
  }
  return resolved;
}

/**
 * Ensure directory exists for a file path.
 */
export async function ensureParentDir(filePath: string): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
}

/**
 * Remove every uploaded file belonging to one user.
 */
export async function removeUserUploads(userId: string): Promise<void> {
  await rm(resolveUploadPath(userId), { recursive: true, force: true });
}

/**
 * Best-effort file removal (ignores ENOENT).
 */
export async function removeUploadFile(storageKey: string | null | undefined): Promise<void> {
  if (!storageKey) return;
  try {
    const abs = resolveUploadPath(storageKey);
    await unlink(abs);
  } catch {
    // File may already be missing — safe to ignore
  }
}

/**
 * Inspect magic bytes to verify the uploaded buffer is a real image
 * and return its canonical MIME type and extension.
 */
export function detectImageMime(
  buf: Buffer,
  declaredMime?: string,
): { mimeType: string; ext: string } | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mimeType: "image/png", ext: "png" };
  }

  // GIF: GIF87a or GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return { mimeType: "image/gif", ext: "gif" };
  }

  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { mimeType: "image/webp", ext: "webp" };
  }

  // AVIF / HEIF ISO BMFF: ....ftypavif / ftypavis
  if (
    buf[4] === 0x66 &&
    buf[5] === 0x74 &&
    buf[6] === 0x79 &&
    buf[7] === 0x70
  ) {
    const brand = buf.subarray(8, 12).toString("ascii");
    if (brand === "avif" || brand === "avis") {
      return { mimeType: "image/avif", ext: "avif" };
    }
  }

  // Never trust SVG or unknown binary payloads even if declared as image/*
  const cleanDeclared = (declaredMime || "").toLowerCase().split(";")[0]?.trim();
  if (cleanDeclared && cleanDeclared in ALLOWED_IMAGE_MIME_TO_EXT) {
    // Reject if magic bytes didn't match any supported raster format
    return null;
  }

  return null;
}

/**
 * Sanitise an original filename for safe metadata storage.
 */
export function sanitizeFilename(name: string | undefined, ext: string): string {
  const base = (name || `photo.${ext}`)
    .replace(/[/\\?%*:|"<>]/g, "_")
    .trim()
    .slice(0, 120);
  return base || `photo.${ext}`;
}
