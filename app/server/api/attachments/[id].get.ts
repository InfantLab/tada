/**
 * GET /api/attachments/[id]
 * Stream an attachment file (or its thumbnail with `?thumb=1`) to its owner.
 */

import { readFile } from "node:fs/promises";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "~/server/db";
import { attachments } from "~/server/db/schema";
import { resolveUploadPath } from "~/server/utils/attachments";
import { createLogger } from "~/server/utils/logger";

const logger = createLogger("api:attachments:get");

export default defineEventHandler(async (event) => {
  const user = event.context.user;
  if (!user?.id) {
    throw createError(unauthorized(event));
  }

  const id = getRouterParam(event, "id");
  if (!id) {
    throw createError(
      apiError(event, "INVALID_ID", "Attachment ID is required", 400),
    );
  }

  const query = getQuery(event);
  const wantThumb = query["thumb"] === "1" || query["thumb"] === "true";

  const [row] = await db
    .select()
    .from(attachments)
    .where(and(eq(attachments.id, id), isNull(attachments.deletedAt)))
    .limit(1);

  if (!row) {
    throw createError(notFound(event, "Attachment"));
  }

  if (row.userId !== user.id) {
    throw createError(forbidden(event));
  }

  const chosenKey =
    wantThumb && row.thumbnailKey ? row.thumbnailKey : row.storageKey;

  try {
    let absPath = resolveUploadPath(chosenKey);
    let data: Buffer;
    try {
      data = await readFile(absPath);
    } catch {
      // Fallback to original file if thumbnail is missing on disk
      if (wantThumb && row.thumbnailKey) {
        absPath = resolveUploadPath(row.storageKey);
        data = await readFile(absPath);
      } else {
        throw createError(notFound(event, "Attachment file"));
      }
    }

    const mimeType =
      wantThumb && row.thumbnailKey && row.thumbnailKey.endsWith(".jpg")
        ? "image/jpeg"
        : row.mimeType;

    setResponseHeaders(event, {
      "Content-Type": mimeType,
      "Content-Length": String(data.length),
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    });

    return data;
  } catch (err: unknown) {
    if (err && typeof err === "object" && "statusCode" in err) {
      throw err;
    }
    logger.error("Failed to read attachment file", { id, err });
    throw createError(internalError(event));
  }
});
