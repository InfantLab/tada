/** Account matching, against a real (temporary) database */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "~/server/db/schema";
import type { GoogleIdentity } from "~/server/utils/googleIdToken";

const holder = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("~/server/db", () => ({
  get db() {
    return holder.db;
  },
}));
vi.mock("~/server/utils/newUser", () => ({ setUpNewUser: vi.fn() }));

const google = await import("~/server/utils/googleAuth");
const dir = mkdtempSync(join(tmpdir(), "tada-google-"));
const client = createClient({ url: `file:${join(dir, "test.db")}` });
const db = drizzle(client, { schema });

const anna: GoogleIdentity = {
  sub: "g-anna",
  email: "anna@gmail.com",
  emailTrusted: true,
  name: "Anna Smith",
};

async function addUser(
  id: string,
  extra: Partial<typeof schema.users.$inferInsert> = {},
) {
  await db.insert(schema.users).values({ id, username: id, ...extra });
}

beforeAll(async () => {
  holder.db = db;
  await client.executeMultiple(`
    CREATE TABLE users (
      id text PRIMARY KEY NOT NULL, username text NOT NULL UNIQUE,
      email text UNIQUE, email_verified integer DEFAULT false,
      password_hash text, timezone text DEFAULT 'UTC' NOT NULL,
      subscription_tier text, subscription_status text,
      stripe_customer_id text, subscription_expires_at text,
      created_at text DEFAULT (datetime('now')) NOT NULL,
      updated_at text DEFAULT (datetime('now')) NOT NULL
    );
    ${readFileSync(join(process.cwd(), "server/db/migrations/0026_oauth_accounts.sql"), "utf8")}
  `);
});
beforeEach(async () => {
  await db.delete(schema.oauthAccounts);
  await db.delete(schema.users);
});
afterAll(() => {
  client.close();
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows can hold the file a moment longer; the temp folder is disposable
  }
});

describe("findUserForGoogle", () => {
  it("matches an address both sides have verified, then remembers it", async () => {
    await addUser("anna", { email: "Anna@gmail.com", emailVerified: true });
    expect(await google.findUserForGoogle(anna)).toBe("anna");
    // Found by Google's id from now on, whatever happens to the address
    expect(
      await google.findUserForGoogle({ ...anna, email: "new@gmail.com" }),
    ).toBe("anna");
  });

  it("does not match an address nobody verified on Ta-Da!", async () => {
    await addUser("squatter", { email: "anna@gmail.com", emailVerified: false });
    expect(await google.findUserForGoogle(anna)).toBeNull();
  });

  it("does not match an address Google can't vouch for", async () => {
    await addUser("anna", { email: "anna@gmail.com", emailVerified: true });
    expect(
      await google.findUserForGoogle({ ...anna, emailTrusted: false }),
    ).toBeNull();
  });
});

describe("connectGoogle", () => {
  it("keeps one Google account to one Ta-Da! account", async () => {
    await addUser("anna");
    await addUser("bob");
    expect(await google.connectGoogle("anna", anna)).toBe("connected");
    expect(await google.connectGoogle("anna", anna)).toBe("connected");
    expect(await google.connectGoogle("bob", anna)).toBe("in_use");
    expect(await google.connectGoogle("anna", { ...anna, sub: "other" })).toBe(
      "other_connected",
    );
  });

  it("goes when the account is deleted", async () => {
    await addUser("anna");
    await google.connectGoogle("anna", anna);
    await db.delete(schema.users).where(eq(schema.users.id, "anna"));
    expect(await google.findUserForGoogle(anna)).toBeNull();
  });
});

describe("createGoogleUser", () => {
  it("saves the verified address and connects Google", async () => {
    const id = await google.createGoogleUser(anna, "anna", "Europe/London");
    const [user] = await db.select().from(schema.users);
    expect(user).toMatchObject({
      id,
      email: "anna@gmail.com",
      emailVerified: true,
      passwordHash: null,
      timezone: "Europe/London",
    });
    expect(await google.findUserForGoogle(anna)).toBe(id);
    expect(await google.hasPassword(id)).toBe(false);
  });

  it("leaves an address another account typed in alone", async () => {
    await addUser("squatter", { email: "anna@gmail.com" });
    const id = await google.createGoogleUser(anna, "anna", "UTC");
    const [user] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, id));
    expect(user?.email).toBeNull();
  });
});

describe("suggestUsername and safeRedirect", () => {
  it("numbers a name that's taken", async () => {
    expect(await google.suggestUsername(anna)).toBe("anna");
    await addUser("Anna");
    expect(await google.suggestUsername(anna)).toBe("anna2");
  });

  it("only follows paths inside the app", () => {
    expect(google.safeRedirect("/tada?x=1")).toBe("/tada?x=1");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil", undefined]) {
      expect(google.safeRedirect(bad)).toBe("/");
    }
  });
});
