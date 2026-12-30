/** DELETE /api/auth/google: stop using Google to log in */
import { createError, defineEventHandler } from "h3";
import { logAuthEvent } from "~/server/utils/authEvents";
import {
  assertOwnOrigin,
  disconnectGoogle,
  hasPassword,
} from "~/server/utils/googleAuth";
import { apiError, unauthorized } from "~/server/utils/response";

export default defineEventHandler(async (event) => {
  assertOwnOrigin(event);
  const user = event.context.user;
  if (!user) throw createError(unauthorized(event));

  if (!(await hasPassword(user.id))) {
    throw createError(
      apiError(event, "PASSWORD_NEEDED", "Set a password first, or you couldn't log in again", 400),
    );
  }

  await disconnectGoogle(user.id);
  await logAuthEvent({
    event,
    userId: user.id,
    eventType: "google_disconnected",
  });
  return { success: true };
});
