/**
 * One reusable audio player for session bells.
 *
 * iPhones only let a player make sound later if a tap started it first. Bells
 * ring minutes after the tap on Start, so that tap unlocks this player with a
 * moment of silence and every bell then goes through it.
 */
const SILENCE =
  "data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==";

let player: HTMLAudioElement | null = null;
let isUnlocked = false;

/** Call from a tap handler, before the first bell is due. */
export function unlockBells(): void {
  if (isUnlocked) return;
  try {
    player ??= new Audio();
    player.src = SILENCE;
    player
      .play()
      .then(() => {
        isUnlocked = true;
      })
      .catch(() => {
        // Also lands here when a bell replaces the silence; the next tap retries
      });
  } catch {
    // Audio not available
  }
}

export function ringBell(url: string): void {
  if (!url) return;
  try {
    player ??= new Audio();
    player.src = url;
    player.play().catch((error: unknown) => {
      console.warn("Bell sound failed to play", error);
    });
  } catch {
    // Audio not available
  }
}
