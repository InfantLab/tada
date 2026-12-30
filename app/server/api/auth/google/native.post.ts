/**
 * POST /api/auth/google/native: sign-in from the Android app, where the phone
 * has already asked Google for an ID token.
 */
import { createError, defineEventHandler, readBody } from "h3";
import { createSession, setSessionCookie } from "~/server/utils/auth";
import { logAuthEvent } from "~/server/utils/authEvents";
import {
  assertOwnOrigin,
  clearPending,
  connectGoogle,
  findUserForGoogle,
  getGoogleConfig,
  savePending,
} from "~/server/utils/googleAuth";
import {
  verifyGoogleIdToken,
  type GoogleIdentity,
} from "~/server/utils/googleIdToken";
import { createLogger } from "~/server/utils/logger";
import { apiError, notFound, unauthorized } from "~/server/utils/response";

const logger = createLogger("api:auth:google:native");

export default defineEventHandler(async (event) => {
  const config = getGoogleConfig();
  if (!config) throw createError(notFound(event, "Google sign-in"));
  assertOwnOrigin(event);

  const body = await readBody<{ idToken?: unknown; intent?: unknown } | null>(
    event,
  );
  let identity: GoogleIdentity;
  try {
    identity = await verifyGoogleIdToken(String(body?.idToken ?? ""), {
      audience: config.clientId,
    });
  } catch (error: unknown) {
    logger.error("Rejected a Google token from the app", error);
    throw createError(
      apiError(event, "GOOGLE_FAILED", "Google sign-in didn't work", 400),
    );
  }

  if (body?.intent === "connect") {
    const user = event.context.user;
    if (!user) throw createError(unauthorized(event));
    const result = await connectGoogle(user.id, identity);
    if (result === "connected") {
      await logAuthEvent({
        event,
        userId: user.id,
        eventType: "google_connected",
      });
    }
    return { result };
  }

  const userId = await findUserForGoogle(identity);
  if (!userId) {
    await savePending(event, identity);
    return { result: "new" as const };
  }

  await clearPending(event);
  const session = await createSession(userId);
  setSessionCookie(event, session.id);
  await logAuthEvent({
    event,
    userId,
    eventType: "login",
    metadata: { method: "google" },
  });
  return { result: "signed_in" as const };
});
