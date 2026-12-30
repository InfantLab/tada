/**
 * Google ID token checks. No database access, so it can be tested alone.
 *
 * See https://developers.google.com/identity/openid-connect/openid-connect
 */

import { createPublicKey, verify, type webcrypto } from "node:crypto";

const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const CLOCK_SKEW_SECONDS = 60;
const DEFAULT_KEY_TTL_MS = 60 * 60 * 1000;

export type GoogleKey = webcrypto.JsonWebKey & { kid?: string };

export interface GoogleIdentity {
  /** Google's permanent user id */
  sub: string;
  email: string | null;
  /** Google itself runs this mailbox, so it proves who owns the address */
  emailTrusted: boolean;
  name: string | null;
}

interface VerifyOptions {
  audience: string;
  /** Required for the website flow, where we chose the nonce ourselves */
  nonce?: string;
  getKeys?: (forceRefresh: boolean) => Promise<GoogleKey[]>;
  now?: number;
}

let cachedKeys: { keys: GoogleKey[]; expiresAt: number } | null = null;

async function fetchGoogleKeys(forceRefresh: boolean): Promise<GoogleKey[]> {
  if (!forceRefresh && cachedKeys && cachedKeys.expiresAt > Date.now()) {
    return cachedKeys.keys;
  }
  const res = await fetch(JWKS_URL, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Google keys request failed: ${res.status}`);
  const body = (await res.json()) as { keys: GoogleKey[] };
  const maxAge = /max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "");
  const ttl = maxAge ? Number(maxAge[1]) * 1000 : DEFAULT_KEY_TTL_MS;
  cachedKeys = { keys: body.keys, expiresAt: Date.now() + ttl };
  return body.keys;
}

function decodePart(part: string): Record<string, unknown> {
  const value: unknown = JSON.parse(
    Buffer.from(part, "base64url").toString("utf8"),
  );
  if (!value || typeof value !== "object") throw new Error("Malformed token");
  return value as Record<string, unknown>;
}

/** Check a Google ID token and return who it belongs to. Throws if invalid. */
export async function verifyGoogleIdToken(
  token: string,
  options: VerifyOptions,
): Promise<GoogleIdentity> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Malformed token");
  const [headerPart, payloadPart, signaturePart] = parts as [
    string,
    string,
    string,
  ];

  const header = decodePart(headerPart);
  // Fixed algorithm: the token must not choose how it is checked
  if (header["alg"] !== "RS256") throw new Error("Unexpected algorithm");

  const getKeys = options.getKeys ?? fetchGoogleKeys;
  const matches = (key: GoogleKey) => key.kid === header["kid"];
  // Google rotates keys, so an unknown one earns a single refresh
  const jwk =
    (await getKeys(false)).find(matches) ?? (await getKeys(true)).find(matches);
  if (!jwk) throw new Error("Unknown signing key");

  const isSigned = verify(
    "RSA-SHA256",
    Buffer.from(`${headerPart}.${payloadPart}`),
    createPublicKey({ key: jwk, format: "jwk" }),
    Buffer.from(signaturePart, "base64url"),
  );
  if (!isSigned) throw new Error("Bad signature");

  const claims = decodePart(payloadPart);
  const now = Math.floor((options.now ?? Date.now()) / 1000);

  if (!ISSUERS.includes(String(claims["iss"]))) throw new Error("Wrong issuer");
  if (claims["aud"] !== options.audience) throw new Error("Wrong audience");
  if (
    typeof claims["exp"] !== "number" ||
    claims["exp"] + CLOCK_SKEW_SECONDS < now
  ) {
    throw new Error("Token expired");
  }
  if (options.nonce !== undefined && claims["nonce"] !== options.nonce) {
    throw new Error("Wrong nonce");
  }
  if (typeof claims["sub"] !== "string" || !claims["sub"]) {
    throw new Error("Missing user id");
  }

  const email =
    typeof claims["email"] === "string" ? claims["email"].toLowerCase() : null;
  // A Google account can use someone else's mail provider, where the address may
  // since have changed hands. Google only vouches for Gmail and Workspace ones.
  const emailTrusted =
    claims["email_verified"] === true &&
    !!email &&
    (email.endsWith("@gmail.com") || typeof claims["hd"] === "string");

  return {
    sub: claims["sub"],
    email,
    emailTrusted,
    name: typeof claims["name"] === "string" ? claims["name"] : null,
  };
}
