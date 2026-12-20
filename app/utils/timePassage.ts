/**
 * Time-passage formatting helpers shared across Home Timeline, Tally,
 * Moments, and Ta-Da! so the passage of days, weeks, and months feels
 * unmistakable at a glance.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function calendarDaysBetween(newer: Date, older: Date): number {
  const a = startOfLocalDay(newer).getTime();
  const b = startOfLocalDay(older).getTime();
  return Math.round((a - b) / DAY_MS);
}

export type RecencyTier = "today" | "recent" | "month" | "archive";

export function getRecencyTier(date: Date, now: Date = new Date()): RecencyTier {
  const days = calendarDaysBetween(now, date);
  if (days <= 0) return "today";
  if (days <= 7) return "recent";
  if (days <= 45) return "month";
  return "archive";
}

export function formatRelativeDistance(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "1 week ago";
  if (days < 30) return `${Math.round(days / 7)} weeks ago`;
  if (days < 46) return "1 month ago";
  if (days < 335) return `${Math.round(days / 30.4)} months ago`;
  const years = Math.round(days / 365.25);
  return years === 1 ? "1 year ago" : `${years} years ago`;
}

/**
 * Rich day heading for the main timeline:
 * - primary: "Today · Sun 20 Dec" | "Yesterday · Sat 19 Dec" | "Mon 23 Mar 2026"
 * - badge:   "3 days ago" | "9 months ago" | null (when already Today/Yesterday)
 */
export function formatDayHeading(
  date: Date,
  now: Date = new Date(),
): { primary: string; badge: string | null; tier: RecencyTier } {
  const days = calendarDaysBetween(now, date);
  const tier = getRecencyTier(date, now);
  const sameYear = date.getFullYear() === now.getFullYear();

  const shortDate = date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });

  if (days <= 0) {
    return { primary: `Today · ${shortDate}`, badge: null, tier };
  }
  if (days === 1) {
    return { primary: `Yesterday · ${shortDate}`, badge: null, tier };
  }

  return {
    primary: shortDate,
    badge: formatRelativeDistance(days),
    tier,
  };
}

/**
 * Returns a human-readable separator label when two adjacent dates are separated
 * by a meaningful pause (4+ days), or null for normal consecutive days.
 */
export function describeTimeGap(newer: Date, older: Date): string | null {
  const days = calendarDaysBetween(newer, older);
  if (days < 4) return null;
  if (days < 10) return `${days} days earlier`;
  if (days < 14) return "About a week earlier";
  if (days < 30) return `${Math.round(days / 7)} weeks earlier`;
  if (days < 46) return "1 month earlier";
  if (days < 335) return `${Math.round(days / 30.4)} months earlier`;
  const years = Math.round(days / 365.25);
  return years === 1 ? "1 year earlier" : `${years} years earlier`;
}

/**
 * Time-chapter bucket for compact recent-entry lists (Tally, Moments, Ta-Da!)
 * so entries from months ago never blend into this week's entries.
 */
export function getTimeBucket(
  date: Date,
  now: Date = new Date(),
): { key: string; label: string; subLabel: string | null; tier: RecencyTier } {
  const days = calendarDaysBetween(now, date);
  const tier = getRecencyTier(date, now);

  if (days <= 0) {
    return { key: "today", label: "Today", subLabel: null, tier };
  }
  if (days === 1) {
    return { key: "yesterday", label: "Yesterday", subLabel: null, tier };
  }
  if (days <= 7) {
    return { key: "this-week", label: "Earlier this week", subLabel: null, tier };
  }
  if (
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear()
  ) {
    return {
      key: "this-month",
      label: "Earlier this month",
      subLabel: formatRelativeDistance(days),
      tier,
    };
  }

  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const label = date.toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });
  return {
    key,
    label,
    subLabel: formatRelativeDistance(days),
    tier,
  };
}

/**
 * Clear per-entry timestamp label that always conveys exact date when older.
 */
export function formatEntryTimestamp(
  date: Date,
  now: Date = new Date(),
): string {
  const days = calendarDaysBetween(now, date);
  const timeStr = date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (days <= 0) {
    const diffMins = Math.floor((now.getTime() - date.getTime()) / 60000);
    if (diffMins >= 0 && diffMins < 1) return "Just now";
    if (diffMins > 0 && diffMins < 60) return `${diffMins}m ago · ${timeStr}`;
    return timeStr;
  }
  if (days === 1) return `Yesterday · ${timeStr}`;
  if (days < 7) {
    const wd = date.toLocaleDateString("en-GB", { weekday: "short" });
    return `${wd} · ${timeStr}`;
  }

  const sameYear = date.getFullYear() === now.getFullYear();
  const datePart = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  return `${datePart} · ${timeStr}`;
}

export interface TimeBucketGroup<T> {
  key: string;
  label: string;
  subLabel: string | null;
  tier: RecencyTier;
  gapBefore: string | null;
  entries: T[];
}

/**
 * Group any reverse-chronological list of timestamped entries into clear
 * time chapters (Today, Yesterday, Earlier this week, Month Year) with
 * gap dividers whenever 4+ days separate adjacent entries.
 */
export function groupEntriesByTimeBucket<T extends { timestamp: string }>(
  items: T[],
  now: Date = new Date(),
): TimeBucketGroup<T>[] {
  const groups: TimeBucketGroup<T>[] = [];
  const map = new Map<string, TimeBucketGroup<T>>();

  for (const item of items) {
    const d = new Date(item.timestamp);
    const bucket = getTimeBucket(d, now);
    let group = map.get(bucket.key);
    if (!group) {
      const prevGroup = groups[groups.length - 1];
      const prevOldest = prevGroup?.entries[prevGroup.entries.length - 1];
      const gapBefore = prevOldest
        ? describeTimeGap(new Date(prevOldest.timestamp), d)
        : null;
      group = {
        key: bucket.key,
        label: bucket.label,
        subLabel: bucket.subLabel,
        tier: bucket.tier,
        gapBefore,
        entries: [],
      };
      map.set(bucket.key, group);
      groups.push(group);
    }
    group.entries.push(item);
  }
  return groups;
}
