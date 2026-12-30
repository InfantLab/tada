import { createStarterPresets } from "~/server/utils/starterPresets";
import { createLogger } from "~/server/utils/logger";
import {
  upsertWeeklyRhythmSettings,
  refreshNextDueTimes,
} from "~/server/services/weekly-rhythms/settings";

const logger = createLogger("auth:new-user");

/** What every new account starts with, however the person signed up */
export async function setUpNewUser(userId: string): Promise<void> {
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
}
