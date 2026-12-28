/**
 * Bell names. In the timer a bell is one string that is also its file name:
 * "gong" for a single strike, "gong_x3" for three. Presets store the sound and
 * the strike count separately, so app versions without strikes still ring once.
 */
export const MAX_STRIKES = 4;

export function parseBell(name: string): { sound: string; strikes: number } {
  const clean = name.replace(/\.mp3$/i, "");
  const match = /^(.+)_x([2-4])$/.exec(clean);
  return match
    ? { sound: match[1]!, strikes: Number(match[2]) }
    : { sound: clean, strikes: 1 };
}

export function bellName(sound: string | undefined, strikes = 1): string {
  const base = parseBell(sound || "bell").sound;
  const count = Math.min(MAX_STRIKES, Math.max(1, Math.round(strikes)));
  return base === "silence" || count === 1 ? base : `${base}_x${count}`;
}
