/** GET /api/auth/google/start: send the browser to Google */
import { createHash } from "node:crypto";
import {
  createError,
  defineEventHandler,
  getQuery,
  sendRedirect,
  setCookie,
} from "h3";
import {
  getGoogleConfig,
  getSiteOrigin,
  safeRedirect,
} from "~/server/utils/googleAuth";
import { notFound } from "~/server/utils/response";
import { generateSecureToken } from "~/server/utils/tokens";

export default defineEventHandler((event) => {
  const config = getGoogleConfig();
  if (!config) throw createError(notFound(event, "Google sign-in"));

  const query = getQuery(event);
  const userId =
    query["intent"] === "connect" ? event.context.user?.id : undefined;
  if (query["intent"] === "connect" && !userId) {
    return sendRedirect(event, "/login?redirect=/settings");
  }

  const state = generateSecureToken();
  const nonce = generateSecureToken();
  const verifier = generateSecureToken();

  setCookie(
    event,
    "google_state",
    JSON.stringify({
      state,
      nonce,
      verifier,
      redirect: safeRedirect(query["redirect"]),
      connectUserId: userId ?? null,
    }),
    {
      httpOnly: true,
      // Lax, not None: only this site's own trip to Google and back needs it
      sameSite: "lax",
      secure: process.env["NODE_ENV"] === "production",
      path: "/api/auth/google",
      maxAge: 10 * 60,
    },
  );

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: `${getSiteOrigin(event)}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return sendRedirect(
    event,
    `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
  );
});
