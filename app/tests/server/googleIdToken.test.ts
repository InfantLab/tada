import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { verifyGoogleIdToken, type GoogleKey } from "~/server/utils/googleIdToken";

const AUDIENCE = "ta-da.apps.googleusercontent.com";
const google = generateKeyPairSync("rsa", { modulusLength: 2048 });
const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 });
const googleKey = {
  ...google.publicKey.export({ format: "jwk" }),
  kid: "k1",
} as GoogleKey;
const getKeys = async () => [googleKey];

function makeToken(
  claims: Record<string, unknown> = {},
  key: KeyObject = google.privateKey,
  header: Record<string, unknown> = { alg: "RS256", kid: "k1" },
) {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = `${encode(header)}.${encode({
    iss: "https://accounts.google.com",
    aud: AUDIENCE,
    sub: "1234",
    email: "Anna@gmail.com",
    email_verified: true,
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...claims,
  })}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), key).toString("base64url")}`;
}

const check = (token: string, nonce?: string) =>
  verifyGoogleIdToken(token, { audience: AUDIENCE, getKeys, nonce });

describe("verifyGoogleIdToken", () => {
  it("accepts a genuine token", async () => {
    expect(await check(makeToken({ name: "Anna" }))).toEqual({
      sub: "1234",
      email: "anna@gmail.com",
      emailTrusted: true,
      name: "Anna",
    });
  });

  it.each([
    ["another app's token", { aud: "someone-else" }, "Wrong audience"],
    ["another issuer", { iss: "https://evil.example" }, "Wrong issuer"],
    ["an old token", { exp: 1000 }, "Token expired"],
    ["a token with no user", { sub: "" }, "Missing user id"],
  ])("rejects %s", async (_name, claims, message) => {
    await expect(check(makeToken(claims))).rejects.toThrow(message);
  });

  it("rejects a forged signature", async () => {
    await expect(check(makeToken({}, stranger.privateKey))).rejects.toThrow(
      "Bad signature",
    );
  });

  it("rejects a token that picks its own algorithm", async () => {
    const token = makeToken({}, google.privateKey, { alg: "none", kid: "k1" });
    await expect(check(token)).rejects.toThrow("Unexpected algorithm");
  });

  it("rejects a token made for a different sign-in attempt", async () => {
    await expect(check(makeToken({ nonce: "a" }), "b")).rejects.toThrow(
      "Wrong nonce",
    );
    await expect(check(makeToken(), "b")).rejects.toThrow("Wrong nonce");
  });

  it("fetches the keys again when Google has changed them", async () => {
    const rotated = vi.fn(async (force: boolean) => (force ? [googleKey] : []));
    await verifyGoogleIdToken(makeToken(), {
      audience: AUDIENCE,
      getKeys: rotated,
    });
    expect(rotated).toHaveBeenCalledTimes(2);
  });

  it("trusts Gmail and Workspace addresses only", async () => {
    const trusted = async (claims: Record<string, unknown>) =>
      (await check(makeToken(claims))).emailTrusted;
    expect(await trusted({ email: "a@work.org", hd: "work.org" })).toBe(true);
    expect(await trusted({ email: "a@yahoo.com" })).toBe(false);
    expect(await trusted({ email_verified: false })).toBe(false);
  });
});
