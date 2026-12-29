/**
 * Forgiving account lookup for login and registration.
 *
 * Phone keyboards capitalise the first letter and autocomplete appends a
 * space, so usernames and emails are matched ignoring case and outer spaces.
 */

import { eq, or, sql } from "drizzle-orm";
import { db } from "~/server/db";
import { users } from "~/server/db/schema";

type User = typeof users.$inferSelect;

/**
 * Choose which candidate an identifier refers to. An exact username always
 * wins, so older accounts that differ only by case can both still log in.
 * An ambiguous case-insensitive match returns null rather than guessing.
 */
export function pickLoginUser(
  candidates: User[],
  identifier: string,
): User | null {
  const trimmed = identifier.trim();
  const lowered = trimmed.toLowerCase();

  const exact =
    candidates.find((u) => u.username === identifier) ??
    candidates.find((u) => u.username === trimmed);
  if (exact) return exact;

  const byUsername = candidates.filter(
    (u) => u.username.toLowerCase() === lowered,
  );
  if (byUsername.length > 0) {
    return byUsername.length === 1 ? byUsername[0]! : null;
  }

  const byEmail = candidates.filter((u) => u.email?.toLowerCase() === lowered);
  return byEmail.length === 1 ? byEmail[0]! : null;
}

/** Find the account for a typed username or email */
export async function findLoginUser(identifier: string): Promise<User | null> {
  const lowered = identifier.trim().toLowerCase();
  const candidates = await db
    .select()
    .from(users)
    .where(
      or(
        eq(users.username, identifier),
        eq(users.username, identifier.trim()),
        sql`lower(${users.username}) = ${lowered}`,
        sql`lower(${users.email}) = ${lowered}`,
      ),
    )
    .limit(10);

  return pickLoginUser(candidates, identifier);
}

/** Whether an email is already on an account, ignoring case */
export async function isEmailTaken(email: string): Promise<boolean> {
  const existing = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${email.toLowerCase()}`)
    .limit(1);
  return existing.length > 0;
}

/** Whether a username is taken, ignoring case */
export async function isUsernameTaken(username: string): Promise<boolean> {
  const existing = await db
    .select()
    .from(users)
    .where(
      or(
        eq(users.username, username),
        sql`lower(${users.username}) = ${username.toLowerCase()}`,
      ),
    )
    .limit(1);
  return existing.length > 0;
}
