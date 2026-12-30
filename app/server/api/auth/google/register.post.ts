/** POST /api/auth/google/register: new account for a waiting Google sign-in */
import { createError, defineEventHandler, readBody } from "h3";
import { createSession, setSessionCookie } from "~/server/utils/auth";
import { logAuthEvent } from "~/server/utils/authEvents";
import { isUsernameTaken } from "~/server/utils/findUser";
import {
  assertOwnOrigin,
  clearPending,
  createGoogleUser,
  findUserForGoogle,
  readPending,
} from "~/server/utils/googleAuth";
import { apiError } from "~/server/utils/response";

export default defineEventHandler(async (event) => {
  assertOwnOrigin(event);
  const identity = await readPending(event);
  if (!identity) {
    throw createError(
      apiError(event, "GOOGLE_EXPIRED", "That took a while. Please continue with Google again", 400),
    );
  }

  const body = await readBody<{ username?: unknown; timezone?: unknown } | null>(
    event,
  );

  // A second tap, or another tab, may already have made the account
  let userId = await findUserForGoogle(identity);
  const isNew = !userId;
  if (!userId) {
    const username =
      typeof body?.username === "string" ? body.username.trim() : "";
    if (!username || username.length > 31) {
      throw createError(
        apiError(event, "INVALID_USERNAME", "Choose a username of 1 to 31 characters", 400),
      );
    }
    if (await isUsernameTaken(username)) {
      throw createError(
        apiError(event, "USERNAME_TAKEN", "Username already taken", 400),
      );
    }
    const timezone =
      typeof body?.timezone === "string" && body.timezone
        ? body.timezone
        : "UTC";
    userId = await createGoogleUser(identity, username, timezone);
  }

  await clearPending(event);
  const session = await createSession(userId);
  setSessionCookie(event, session.id);
  await logAuthEvent({
    event,
    userId,
    eventType: isNew ? "register" : "login",
    metadata: { method: "google" },
  });
  return { success: true };
});
