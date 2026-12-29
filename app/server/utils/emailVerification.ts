import { db } from "~/server/db";
import { emailVerificationTokens } from "~/server/db/schema";
import { createLogger } from "~/server/utils/logger";
import {
  generateSecureToken,
  hashToken,
  generateTokenExpiry,
  generateId,
} from "~/server/utils/tokens";
import { sendEmail, isEmailConfigured } from "~/server/utils/email";
import { emailVerificationEmail } from "~/server/templates/email";

const logger = createLogger("email:verification");

/** Create a 24-hour verification token and email the link to the user */
export async function sendVerificationLink(user: {
  id: string;
  username: string;
  email: string;
}): Promise<void> {
  if (!isEmailConfigured()) {
    logger.warn("Verification email skipped: SMTP not configured", {
      userId: user.id,
    });
    return;
  }

  const token = generateSecureToken();
  await db.insert(emailVerificationTokens).values({
    id: generateId(),
    userId: user.id,
    tokenHash: hashToken(token),
    expiresAt: generateTokenExpiry(24),
  });

  // sendEmail logs its own failures
  await sendEmail({
    to: user.email,
    ...emailVerificationEmail(user.username, token),
  });
}
