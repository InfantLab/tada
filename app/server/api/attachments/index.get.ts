/**
 * GET /api/attachments
 * List attachments for a single entry (`?entryId=...`) or batch of entries
 * (`?entryIds=id1,id2,...`, up to 100 IDs).
 */

import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "~/server/db";
import { attachments, type Attachment } from "~/server/db/schema";
import { createLogger } from "~/server/utils/logger";

const logger = createLogger("api:attachments:list");

export default defineEventHandler(async (event) => {
  const user = event.context.user;
  if (!user?.id) {
    throw createError(unauthorized(event));
  }

  const query = getQuery(event);
  const singleEntryId =
    typeof query["entryId"] === "string" ? query["entryId"].trim() : "";
  const rawEntryIds =
    typeof query["entryIds"] === "string" ? query["entryIds"].trim() : "";

  const ids: string[] = [];
  if (singleEntryId) {
    ids.push(singleEntryId);
  }
  if (rawEntryIds) {
    for (const part of rawEntryIds.split(",")) {
      const cleaned = part.trim();
      if (cleaned && !ids.includes(cleaned)) {
        ids.push(cleaned);
      }
      if (ids.length >= 100) break;
    }
  }

  if (ids.length === 0) {
    return {
      attachments: [] as Attachment[],
      byEntryId: {} as Record<string, Attachment[]>,
    };
  }

  try {
    const rows = await db
      .select()
      .from(attachments)
      .where(
        and(
          eq(attachments.userId, user.id),
          inArray(attachments.entryId, ids),
          isNull(attachments.deletedAt),
        ),
      )
      .orderBy(asc(attachments.createdAt));

    const byEntryId: Record<string, Attachment[]> = {};
    for (const row of rows) {
      if (!row.entryId) continue;
      const list = byEntryId[row.entryId] ?? [];
      list.push(row);
      byEntryId[row.entryId] = list;
    }

    return {
      attachments: rows,
      byEntryId,
    };
  } catch (err: unknown) {
    logger.error("Failed to list attachments", err);
    throw createError(internalError(event));
  }
});
