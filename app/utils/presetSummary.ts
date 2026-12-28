/** Plain descriptions of a session's timing, e.g. "25m + 5m" */
export interface SummaryInterval {
  minutes: number;
  /** 0 = repeats until the session is stopped */
  repeats?: number;
  sound?: string;
}

export function describeSession(
  intervals: SummaryInterval[],
  durationSeconds: number | null | undefined,
): string {
  const first = intervals[0];
  if (!durationSeconds) {
    const isSilent = intervals.every(
      (int) => int.sound?.replace(/\.mp3$/i, "") === "silence",
    );
    if (!first || isSilent) return "Open-ended · no bells";
    return `Open-ended · bell every ${first.minutes}m`;
  }
  const blocks = intervals.map((int) =>
    (int.repeats ?? 1) > 1 ? `${int.minutes}m ×${int.repeats}` : `${int.minutes}m`,
  );
  return blocks.length > 0
    ? blocks.join(" + ")
    : `${Math.max(1, Math.round(durationSeconds / 60))}m`;
}

const MAX_ICONS = 3;

/**
 * The activities of a session in order, for its icon: ["sitting", "walking"].
 * Blocks without an activity use the preset's own. Sessions that stay with one
 * activity give a single entry; long ones keep the first few.
 */
export function sessionActivities(
  intervals: { activity?: string; repeats?: number }[],
  presetActivity: string,
): string[] {
  const sequence: string[] = [];
  for (const { activity } of intervals) {
    const next = activity || presetActivity;
    if (sequence[sequence.length - 1] !== next) sequence.push(next);
  }
  return sequence.length > 0 ? sequence.slice(0, MAX_ICONS) : [presetActivity];
}
