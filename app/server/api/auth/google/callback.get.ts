/** GET /api/auth/google/callback: Google sends the browser back here */
import {
  defineEventHandler,
  deleteCookie,
  getCookie,
  getQuery,
  sendRedirect,
} from "h3";
import { createSession, setSessionCookie } from "~/server/utils/auth";
import { logAuthEvent } from "~/server/utils/authEvents";
import {
  clearPending,
  connectGoogle,
  findUserForGoogle,
  getGoogleConfig,
  getSiteOrigin,
  safeRedirect,
  savePending,
} from "~/server/utils/googleAuth";
import { verifyGoogleIdToken } from "~/server/utils/googleIdToken";
import { createLogger } from "~/server/utils/logger";

const logger = createLogger("api:auth:google:callback");

interface SavedState {
  state: string;
  nonce: string;
  verifier: string;
  redirect: string;
  connectUserId: string | null;
}

function readState(raw: string | undefined): SavedState | null {
  try {
    const value = raw ? (JSON.parse(raw) as SavedState) : null;
    return value?.state && value.nonce && value.verifier ? value : null;
  } catch {
    return null;
  }
}

export default defineEventHandler(async (event) => {
  const config = getGoogleConfig();
  const query = getQuery(event);
  const saved = readState(getCookie(event, "google_state"));
  deleteCookie(event, "google_state", { path: "/api/auth/google" });

  const isConnecting = !!saved?.connectUserId;
  const redirect = safeRedirect(saved?.redirect);
  const finish = (result: string) => {
    if (isConnecting) {
      return sendRedirect(event, `/settings?google=${result}#section-account`);
    }
    const params = new URLSearchParams({ google: result });
    if (redirect !== "/") params.set("redirect", redirect);
    return sendRedirect(event, `/login?${params}`);
  };

  if (!config || !saved || query["state"] !== saved.state) {
    return finish("failed");
  }
  if (query["error"]) {
    return finish(query["error"] === "access_denied" ? "cancelled" : "failed");
  }

  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(query["code"] ?? ""),
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: `${getSiteOrigin(event)}/api/auth/google/callback`,
        grant_type: "authorization_code",
        code_verifier: saved.verifier,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const tokens = (await res.json()) as { id_token?: string; error?: string };
    if (!res.ok || !tokens.id_token) {
      throw new Error(`Google refused the code: ${tokens.error ?? res.status}`);
    }

    const identity = await verifyGoogleIdToken(tokens.id_token, {
      audience: config.clientId,
      nonce: saved.nonce,
    });

    if (saved.connectUserId) {
      // Still the same person who pressed Connect?
      if (event.context.user?.id !== saved.connectUserId) {
        return finish("failed");
      }
      const result = await connectGoogle(saved.connectUserId, identity);
      if (result === "connected") {
        await logAuthEvent({
          event,
          userId: saved.connectUserId,
          eventType: "google_connected",
        });
      }
      return finish(result);
    }

    const userId = await findUserForGoogle(identity);
    if (!userId) {
      await savePending(event, identity);
      return finish("new");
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
    return sendRedirect(event, redirect);
  } catch (error: unknown) {
    logger.error("Google sign-in failed", error);
    return finish("failed");
  }
});
