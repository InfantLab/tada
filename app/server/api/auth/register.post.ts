import { defineEventHandler, readBody, createError } from "h3";
import { createSession, setSessionCookie } from "~/server/utils/auth";
import { db } from "~/server/db";
import { users } from "~/server/db/schema";
import { nanoid } from "nanoid";
import { createStarterPresets } from "~/server/utils/starterPresets";
import { createLogger } from "~/server/utils/logger";
import { hashPassword } from "~/server/utils/password";
import { isEmailTaken, isUsernameTaken } from "~/server/utils/findUser";
import { sendVerificationLink } from "~/server/utils/emailVerification";
import { apiError, internalError } from "~/server/utils/response";
import { upsertWeeklyRhythmSettings, refreshNextDueTimes } from "~/server/services/weekly-rhythms/settings";

const logger = createLogger("api:auth:register");

interface RegisterBody {
  username: string;
  password: string;
  email?: string;
  timezone?: string;
}

export default defineEventHandler(async (event) => {
  try {
    const body = (await readBody(event)) as RegisterBody;

    // Validate input
    const username =
      typeof body?.username === "string" ? body.username.trim() : "";
    if (!username || typeof body.password !== "string" || !body.password) {
      throw createError(
        apiError(event, "MISSING_CREDENTIALS", "Username and password are required", 400)
      );
    }

    if (username.length > 31) {
      throw createError(
        apiError(event, "INVALID_USERNAME_LENGTH", "Username must be 31 characters or fewer", 400)
      );
    }

    if (body.password.length < 8) {
      throw createError(
        apiError(event, "PASSWORD_TOO_SHORT", "Password must be at least 8 characters", 400)
      );
    }

    // Optional: Android apps up to 0.8.2 have no email box on their form
    if (body.email != null && typeof body.email !== "string") {
      throw createError(
        apiError(event, "INVALID_EMAIL_FORMAT", "Please enter a valid email address", 400)
      );
    }
    const email = body.email?.trim().toLowerCase() || null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw createError(
        apiError(event, "INVALID_EMAIL_FORMAT", "Please enter a valid email address", 400)
      );
    }

    // Check if username already exists (ignoring case)
    if (await isUsernameTaken(username)) {
      throw createError(
        apiError(event, "USERNAME_TAKEN", "Username already taken", 400)
      );
    }

    if (email && (await isEmailTaken(email))) {
      throw createError(
        apiError(
          event,
          "EMAIL_TAKEN",
          "This email already has an account. Try signing in, or reset your password.",
          400
        )
      );
    }

    // Hash password
    const passwordHash = await hashPassword(body.password);

    // Create user
    const userId = nanoid();
    await db.insert(users).values({
      id: userId,
      username,
      email,
      passwordHash,
      timezone: body.timezone || "UTC",
    });

    // Create session
    const session = await createSession(userId);
    setSessionCookie(event, session.id);

    try {
      await createStarterPresets(userId);
    } catch (presetsErr) {
      // Non-fatal: the timer works without presets
      logger.error("Failed to create starter presets", presetsErr);
    }

    // Auto-enable weekly celebrations + encouragement for new users
    try {
      await upsertWeeklyRhythmSettings(userId, {
        celebrationEnabled: true,
        encouragementEnabled: true,
        celebrationTier: "stats_only",
        onboardingCompletedAt: new Date().toISOString(),
      });
      await refreshNextDueTimes(userId);
    } catch (settingsErr) {
      // Non-fatal — user can enable manually in settings
      logger.error("Failed to create default weekly rhythm settings", settingsErr);
    }

    // Not awaited, so a slow mail server can't hold up sign-up
    if (email) {
      sendVerificationLink({ id: userId, username, email }).catch(
        (emailErr: unknown) => {
          logger.error("Failed to send verification email", emailErr);
        }
      );
    }

    logger.info("User registered successfully", { username });

    return {
      success: true,
      user: {
        id: userId,
        username,
      },
    };
  } catch (error: unknown) {
    logger.error("Registration failed", error);

    if (error && typeof error === "object" && "statusCode" in error) {
      throw error;
    }

    throw createError(internalError(event, "Registration failed"));
  }
});
