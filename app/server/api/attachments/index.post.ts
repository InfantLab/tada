/**
 * POST /api/attachments
 * Upload a photo attachment (plus optional client-generated thumbnail)
 * linked to an entry.
 */

import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { db } from "~/server/db";
import { attachments, entries } from "~/server/db/schema";
import {
  MAX_ATTACHMENT_BYTES,
  MAX_THUMBNAIL_BYTES,
  detectImageMime,
  ensureParentDir,
  removeUploadFile,
  resolveUploadPath,
  sanitizeFilename,
} from "~/server/utils/attachments";
import { createLogger } from "~/server/utils/logger";

const logger = createLogger("api:attachments:post");

export default defineEventHandler(async (event) => {
  const user = event.context.user;
  if (!user?.id) {
    throw createError(unauthorized(event));
  }

  const formParts = await readMultipartFormData(event);
  if (!formParts || formParts.length === 0) {
    throw createError(
      apiError(event, "MISSING_FILE", "Multipart form data with a file is required", 400),
    );
  }

  let filePart: (typeof formParts)[number] | null = null;
  let thumbPart: (typeof formParts)[number] | null = null;
  let entryId: string | null = null;
  let width: number | null = null;
  let height: number | null = null;

  for (const part of formParts) {
    if (part.name === "file") {
      filePart = part;
    } else if (part.name === "thumbnail") {
      thumbPart = part;
    } else if (part.name === "entryId") {
      const val = part.data.toString("utf8").trim();
      entryId = val || null;
    } else if (part.name === "width") {
      const n = Number.parseInt(part.data.toString("utf8"), 10);
      if (Number.isFinite(n) && n > 0 && n < 25000) width = n;
    } else if (part.name === "height") {
      const n = Number.parseInt(part.data.toString("utf8"), 10);
      if (Number.isFinite(n) && n > 0 && n < 25000) height = n;
    }
  }

  if (!filePart || !filePart.data || filePart.data.length === 0) {
    throw createError(
      apiError(event, "MISSING_FILE", "Image file is required", 400),
    );
  }

  if (filePart.data.length > MAX_ATTACHMENT_BYTES) {
    throw createError(
      apiError(
        event,
        "FILE_TOO_LARGE",
        "Photo is too large (maximum 10 MB)",
        413,
      ),
    );
  }

  const detected = detectImageMime(filePart.data, filePart.type);
  if (!detected) {
    throw createError(
      apiError(
        event,
        "UNSUPPORTED_MEDIA",
        "Only JPEG, PNG, WebP, GIF, and AVIF images are supported",
        415,
      ),
    );
  }

  // If entryId is provided, verify it belongs to this user
  if (entryId) {
    const [existingEntry] = await db
      .select({ id: entries.id })
      .from(entries)
      .where(and(eq(entries.id, entryId), eq(entries.userId, user.id)))
      .limit(1);

    if (!existingEntry) {
      throw createError(notFound(event, "Entry"));
    }
  }

  const id = randomUUID();
  const storageKey = `${user.id}/${id}.${detected.ext}`;
  let thumbnailKey: string | null = null;

  try {
    const fullPath = resolveUploadPath(storageKey);
    await ensureParentDir(fullPath);
    await writeFile(fullPath, filePart.data);

    if (
      thumbPart &&
      thumbPart.data &&
      thumbPart.data.length > 0 &&
      thumbPart.data.length <= MAX_THUMBNAIL_BYTES
    ) {
      const thumbDetected = detectImageMime(thumbPart.data, thumbPart.type);
      if (thumbDetected) {
        thumbnailKey = `${user.id}/${id}-thumb.${thumbDetected.ext}`;
        const thumbPath = resolveUploadPath(thumbnailKey);
        await ensureParentDir(thumbPath);
        await writeFile(thumbPath, thumbPart.data);
      }
    }

    const now = new Date().toISOString();
    const filename = sanitizeFilename(filePart.filename, detected.ext);

    const [created] = await db
      .insert(attachments)
      .values({
        id,
        userId: user.id,
        entryId,
        filename,
        mimeType: detected.mimeType,
        sizeBytes: filePart.data.length,
        storageKey,
        thumbnailKey,
        width,
        height,
        status: "ready",
        createdAt: now,
        processedAt: now,
      })
      .returning();

    setResponseStatus(event, 201);
    logger.info("Attachment uploaded", {
      id,
      entryId,
      mimeType: detected.mimeType,
      sizeBytes: filePart.data.length,
      hasThumb: Boolean(thumbnailKey),
    });

    return created;
  } catch (err: unknown) {
    // Clean up any written files if DB insert fails
    await Promise.all([
      removeUploadFile(storageKey),
      removeUploadFile(thumbnailKey),
    ]);
    if (err && typeof err === "object" && "statusCode" in err) {
      throw err;
    }
    logger.error("Failed to save attachment", err);
    throw createError(internalError(event));
  }
});
