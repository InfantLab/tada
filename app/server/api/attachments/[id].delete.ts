/**
 * DELETE /api/attachments/[id]
 * Soft-delete an attachment record and remove its files from disk.
 */

import { and, eq, isNull } from "drizzle-orm";
import { db } from "~/server/db";
import { attachments } from "~/server/db/schema";
import { removeUploadFile } from "~/server/utils/attachments";
import { createLogger } from "~/server/utils/logger";

const logger = createLogger("api:attachments:delete");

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

  try {
    const now = new Date().toISOString();
    await db
      .update(attachments)
      .set({ deletedAt: now })
      .where(eq(attachments.id, id));

    await Promise.all([
      removeUploadFile(row.storageKey),
      removeUploadFile(row.thumbnailKey),
    ]);

    logger.info("Attachment deleted", { id, entryId: row.entryId });
    return { success: true, id };
  } catch (err: unknown) {
    logger.error("Failed to delete attachment", { id, err });
    throw createError(internalError(event));
  }
});
