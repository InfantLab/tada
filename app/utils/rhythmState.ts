/**
 * Shared living-season state, emoji resolution, and quick-launch targets
 * for Rhythms across both Home's `RhythmDeck` and `/rhythms`.
 */

import type {
  RhythmProgress,
  RhythmPulseDay,
  RhythmSummary,
} from "~/composables/useRhythms";
import {
  CATEGORY_DEFAULTS,
  getSubcategoriesForCategory,
} from "~/utils/categoryDefaults";

export type RhythmSeason = "in_flow" | "nudge" | "resting";

export const RESTING_THRESHOLD_DAYS = 14;
export const NUDGE_THRESHOLD_DAYS = 3;

export interface RhythmLaunchTarget {
  path: string;
  label: string;
}

export interface RhythmSnapshot {
  rhythm: RhythmSummary;
  emoji: string;
  pulse14: RhythmPulseDay[];
  pulse7: RhythmPulseDay[];
  completedInLast7: number;
  completedInLast14: number;
  daysQuiet: number; // 0 = active today, 1 = yesterday, ..., 14+ = resting
  season: RhythmSeason;
  seasonLabel: string;
  statusLine: string;
  targetLine: string;
  launch: RhythmLaunchTarget;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Resolve a rhythm's representative emoji consistently:
 * explicit emoji -> ⚡ for tada -> subcategory -> category -> type fallback.
 */
export function resolveRhythmEmoji(r: RhythmSummary): string {
  if (r.emoji) return r.emoji;
  if (r.matchType === "tada") return "⚡";

  if (r.matchCategory && r.matchSubcategory) {
    const subs = getSubcategoriesForCategory(r.matchCategory);
    const match = subs.find((s) => s.slug === r.matchSubcategory);
    if (match?.emoji) return match.emoji;
  }

  if (r.matchCategory && CATEGORY_DEFAULTS[r.matchCategory]) {
    return CATEGORY_DEFAULTS[r.matchCategory]!.emoji;
  }

  if (r.matchType === "moment") return "🪶";
  if (r.matchType === "tally") return "💪";
  if (r.matchType === "timed") return "⏱️";
  return "✨";
}

/**
 * Direct launch target so every rhythm card can start the matching practice in 1 tap.
 */
export function getRhythmLaunchTarget(r: RhythmSummary): RhythmLaunchTarget {
  if (r.matchType === "tally") {
    return { path: "/tally", label: `Count ${r.name}` };
  }
  if (r.matchType === "tada") {
    return { path: "/tada", label: `Celebrate ${r.name}` };
  }
  if (r.matchType === "moment") {
    return { path: "/moments", label: `Capture ${r.name}` };
  }
  const query = r.matchCategory
    ? `?category=${encodeURIComponent(r.matchCategory)}`
    : "";
  return { path: `/sessions${query}`, label: `Start ${r.name}` };
}

/**
 * Human-readable gentle daily target label.
 */
export function formatRhythmTarget(r: RhythmSummary): string {
  if (r.matchType === "tally") {
    return r.countThreshold ? `${r.countThreshold} reps/day` : "any count";
  }
  if (r.matchType === "moment" || r.matchType === "tada") {
    return "just show up";
  }
  const mins = Math.floor((r.durationThresholdSeconds || 0) / 60);
  return mins > 0 ? `${mins} min/day` : "any session";
}

/**
 * Build a unified living-season snapshot for a rhythm.
 * Uses `rhythm.recentDays` immediately from GET /api/rhythms, and upgrades
 * seamlessly if full `progress` has been fetched.
 */
export function buildRhythmSnapshot(
  rhythm: RhythmSummary,
  progress?: RhythmProgress,
  now: Date = new Date(),
): RhythmSnapshot {
  const pulse14: RhythmPulseDay[] = [];

  if (progress?.days && progress.days.length > 0) {
    const byDate = new Map(progress.days.map((d) => [d.date, d]));
    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - offset,
      );
      const key = toLocalDateKey(d);
      const st = byDate.get(key);
      pulse14.push({
        date: key,
        isComplete: Boolean(st?.isComplete),
        hasActivity: Boolean(st && st.entryCount > 0),
      });
    }
  } else if (rhythm.recentDays && rhythm.recentDays.length > 0) {
    pulse14.push(...rhythm.recentDays.slice(-14));
  } else {
    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - offset,
      );
      pulse14.push({
        date: toLocalDateKey(d),
        isComplete: false,
        hasActivity: false,
      });
    }
  }

  const pulse7 = pulse14.slice(-7);
  const completedInLast7 = pulse7.filter((d) => d.isComplete).length;
  const completedInLast14 = pulse14.filter((d) => d.isComplete).length;

  // Count consecutive quiet days backward from today (using activity or completion)
  let daysQuietFromPulse = 0;
  for (let i = pulse14.length - 1; i >= 0; i--) {
    const day = pulse14[i];
    if (day && (day.isComplete || day.hasActivity)) break;
    daysQuietFromPulse += 1;
  }

  const daysQuiet =
    daysQuietFromPulse < pulse14.length
      ? daysQuietFromPulse
      : rhythm.daysSinceLastActivity !== undefined &&
          rhythm.daysSinceLastActivity !== null
        ? rhythm.daysSinceLastActivity
        : RESTING_THRESHOLD_DAYS;

  let season: RhythmSeason;
  if (daysQuiet >= RESTING_THRESHOLD_DAYS) {
    season = "resting";
  } else if (daysQuiet >= NUDGE_THRESHOLD_DAYS && completedInLast7 < 3) {
    season = "nudge";
  } else {
    season = "in_flow";
  }

  let seasonLabel: string;
  let statusLine: string;
  if (season === "resting") {
    seasonLabel = "Resting";
    if (
      rhythm.daysSinceLastActivity !== undefined &&
      rhythm.daysSinceLastActivity !== null &&
      rhythm.daysSinceLastActivity < 56
    ) {
      const weeks = Math.floor(rhythm.daysSinceLastActivity / 7);
      statusLine =
        weeks >= 2
          ? `Resting · ${weeks} weeks quiet`
          : `Resting · ${rhythm.daysSinceLastActivity} days quiet`;
    } else {
      statusLine = "Resting · ready whenever you are";
    }
  } else if (season === "nudge") {
    seasonLabel = "Gentle nudge";
    statusLine = `${daysQuiet} days quiet`;
  } else {
    seasonLabel = "In flow";
    statusLine =
      completedInLast7 > 0
        ? `In flow · ${completedInLast7} of 7`
        : "Active recently";
  }

  return {
    rhythm,
    emoji: resolveRhythmEmoji(rhythm),
    pulse14,
    pulse7,
    completedInLast7,
    completedInLast14,
    daysQuiet,
    season,
    seasonLabel,
    statusLine,
    targetLine: formatRhythmTarget(rhythm),
    launch: getRhythmLaunchTarget(rhythm),
  };
}
