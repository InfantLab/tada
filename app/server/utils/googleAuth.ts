/**
 * Continue with Google: finding, connecting and creating accounts.
 *
 * Off unless GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set, so self-hosted
 * copies never show the button by accident.
 */

import type { H3Event } from "h3";
import {
  createError,
  deleteCookie,
  getCookie,
  getHeader,
  getRequestHost,
  getRequestProtocol,
  setCookie,
} from "h3";
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "~/server/db";
import { oauthAccounts, oauthPending, users } from "~/server/db/schema";
import { isUsernameTaken } from "~/server/utils/findUser";
import type { GoogleIdentity } from "~/server/utils/googleIdToken";
import { setUpNewUser } from "~/server/utils/newUser";
import { forbidden } from "~/server/utils/response";
import {
  generateId,
  generateSecureToken,
  hashToken,
} from "~/server/utils/tokens";

const PROVIDER = "google";
const PENDING_COOKIE = "google_pending";
const PENDING_SECONDS = 15 * 60;
const MAX_USERNAME_LENGTH = 31;
const APP_ORIGIN = "https://app.tada.living"; // the Android app's pages

const isProduction = process.env["NODE_ENV"] === "production";

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
}

export function getGoogleConfig(): GoogleConfig | null {
  const clientId = process.env["GOOGLE_CLIENT_ID"]?.trim();
  const clientSecret = process.env["GOOGLE_CLIENT_SECRET"]?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** This site's own address, e.g. https://tada.living */
export function getSiteOrigin(event: H3Event): string {
  const protocol = isProduction ? "https" : getRequestProtocol(event);
  return `${protocol}://${getRequestHost(event, { xForwardedHost: true })}`;
}

/**
 * Refuse requests started by other websites. The session cookie is
 * SameSite=None for the Android app, so the browser would attach it to them,
 * and another site could connect its own Google account to the visitor's.
 */
export function assertOwnOrigin(event: H3Event): void {
  const origin = getHeader(event, "origin");
  if (origin !== getSiteOrigin(event) && origin !== APP_ORIGIN) {
    throw createError(forbidden(event, "This request came from another site"));
  }
}

/** Only paths inside the app are followed after sign-in */
export function safeRedirect(target: unknown): string {
  return typeof target === "string" && /^\/(?![/\\])/.test(target)
    ? target
    : "/";
}

// ─── Finding and connecting ──────────────────────────────────────────────────

/**
 * The account this Google user signs in to, or null if there isn't one yet.
 * A matching email counts only when both Google and Ta-Da! have proof of it.
 */
export async function findUserForGoogle(
  identity: GoogleIdentity,
): Promise<string | null> {
  const [linked] = await db
    .select({ userId: oauthAccounts.userId })
    .from(oauthAccounts)
    .where(
      and(
        eq(oauthAccounts.provider, PROVIDER),
        eq(oauthAccounts.providerUserId, identity.sub),
      ),
    )
    .limit(1);
  if (linked) return linked.userId;

  if (!identity.email || !identity.emailTrusted) return null;

  const matches = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        sql`lower(${users.email}) = ${identity.email}`,
        eq(users.emailVerified, true),
      ),
    )
    .limit(2);
  const match = matches.length === 1 ? matches[0] : undefined;
  if (!match) return null;

  const result = await connectGoogle(match.id, identity);
  return result === "connected" ? match.id : null;
}

export type ConnectResult = "connected" | "in_use" | "other_connected";

export async function connectGoogle(
  userId: string,
  identity: GoogleIdentity,
): Promise<ConnectResult> {
  const [byGoogle] = await db
    .select({ userId: oauthAccounts.userId })
    .from(oauthAccounts)
    .where(
      and(
        eq(oauthAccounts.provider, PROVIDER),
        eq(oauthAccounts.providerUserId, identity.sub),
      ),
    )
    .limit(1);
  if (byGoogle) return byGoogle.userId === userId ? "connected" : "in_use";

  if (await getGoogleAccount(userId)) return "other_connected";

  await db.insert(oauthAccounts).values({
    id: generateId(),
    userId,
    provider: PROVIDER,
    providerUserId: identity.sub,
    email: identity.email,
  });
  return "connected";
}

export async function getGoogleAccount(userId: string) {
  const [account] = await db
    .select()
    .from(oauthAccounts)
    .where(
      and(
        eq(oauthAccounts.userId, userId),
        eq(oauthAccounts.provider, PROVIDER),
      ),
    )
    .limit(1);
  return account ?? null;
}

export async function disconnectGoogle(userId: string): Promise<void> {
  await db
    .delete(oauthAccounts)
    .where(
      and(
        eq(oauthAccounts.userId, userId),
        eq(oauthAccounts.provider, PROVIDER),
      ),
    );
}

export async function hasPassword(userId: string): Promise<boolean> {
  const [user] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return !!user?.passwordHash;
}

// ─── Creating ────────────────────────────────────────────────────────────────

/** A free username based on the person's name or email */
export async function suggestUsername(
  identity: Pick<GoogleIdentity, "name" | "email">,
): Promise<string> {
  const firstName = identity.name?.trim().split(/\s+/)[0];
  const base =
    (firstName || identity.email?.split("@")[0] || "friend")
      .toLowerCase()
      .slice(0, MAX_USERNAME_LENGTH - 5) || "friend";

  for (let suffix = 1; suffix <= 50; suffix++) {
    const candidate = suffix === 1 ? base : `${base}${suffix}`;
    if (!(await isUsernameTaken(candidate))) return candidate;
  }
  return `${base}${Math.floor(1000 + Math.random() * 9000)}`;
}

export async function createGoogleUser(
  identity: GoogleIdentity,
  username: string,
  timezone: string,
): Promise<string> {
  // An address someone else has typed into their account stays theirs for now
  const emailIsFree =
    !!identity.email &&
    (
      await db
        .select({ id: users.id })
        .from(users)
        .where(sql`lower(${users.email}) = ${identity.email}`)
        .limit(1)
    ).length === 0;
  const email = identity.emailTrusted && emailIsFree ? identity.email : null;

  const userId = generateId();
  await db.transaction(async (tx) => {
    await tx.insert(users).values({
      id: userId,
      username,
      email,
      emailVerified: !!email,
      timezone,
    });
    await tx.insert(oauthAccounts).values({
      id: generateId(),
      userId,
      provider: PROVIDER,
      providerUserId: identity.sub,
      email: identity.email,
    });
  });

  await setUpNewUser(userId);
  return userId;
}

// ─── Waiting for a choice: create or connect ─────────────────────────────────

const pendingCookieOptions = {
  httpOnly: true,
  sameSite: isProduction ? ("none" as const) : ("lax" as const),
  secure: isProduction,
  path: "/api/auth/google",
};

export async function savePending(
  event: H3Event,
  identity: GoogleIdentity,
): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  await db.delete(oauthPending).where(lt(oauthPending.expiresAt, now));

  const token = generateSecureToken();
  await db.insert(oauthPending).values({
    tokenHash: hashToken(token),
    provider: PROVIDER,
    providerUserId: identity.sub,
    email: identity.email,
    emailTrusted: identity.emailTrusted,
    name: identity.name,
    expiresAt: now + PENDING_SECONDS,
  });
  setCookie(event, PENDING_COOKIE, token, {
    ...pendingCookieOptions,
    maxAge: PENDING_SECONDS,
  });
}

export async function readPending(
  event: H3Event,
): Promise<GoogleIdentity | null> {
  const token = getCookie(event, PENDING_COOKIE);
  if (!token) return null;
  const [row] = await db
    .select()
    .from(oauthPending)
    .where(eq(oauthPending.tokenHash, hashToken(token)))
    .limit(1);
  if (!row || row.expiresAt < Math.floor(Date.now() / 1000)) return null;
  return {
    sub: row.providerUserId,
    email: row.email,
    emailTrusted: row.emailTrusted,
    name: row.name,
  };
}

export async function clearPending(event: H3Event): Promise<void> {
  const token = getCookie(event, PENDING_COOKIE);
  if (token) {
    await db
      .delete(oauthPending)
      .where(eq(oauthPending.tokenHash, hashToken(token)));
  }
  deleteCookie(event, PENDING_COOKIE, pendingCookieOptions);
}
