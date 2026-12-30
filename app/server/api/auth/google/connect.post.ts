/**
 * POST /api/auth/google/connect: after a password login, connect the Google
 * sign-in that was waiting.
 */
import { createError, defineEventHandler } from "h3";
import { logAuthEvent } from "~/server/utils/authEvents";
import {
  assertOwnOrigin,
  clearPending,
  connectGoogle,
  readPending,
} from "~/server/utils/googleAuth";
import { apiError, unauthorized } from "~/server/utils/response";

export default defineEventHandler(async (event) => {
  assertOwnOrigin(event);
  const user = event.context.user;
  if (!user) throw createError(unauthorized(event));

  const identity = await readPending(event);
  if (!identity) {
    throw createError(
      apiError(event, "GOOGLE_EXPIRED", "That took a while. Connect Google from Settings instead", 400),
    );
  }

  const result = await connectGoogle(user.id, identity);
  await clearPending(event);
  if (result === "connected") {
    await logAuthEvent({
      event,
      userId: user.id,
      eventType: "google_connected",
    });
  }
  return { result };
});
