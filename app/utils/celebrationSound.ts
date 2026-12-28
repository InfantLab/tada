import { readDeviceSettings } from "~/utils/deviceSettings";

/** Celebration sounds by the value stored in local settings */
export const CELEBRATION_SOUNDS: Record<string, string> = {
  "tada-short": "/sounds/tada-f-versionD.mp3",
  "tada-long": "/sounds/tada-f-versionA.mp3",
  twinkle: "/sounds/twinkle.mp3",
};

const DEFAULT_SOUND = "/sounds/tada-f-versionD.mp3";

/** The chosen celebration sound file, or an empty string for silence */
export function getCelebrationSound(): string {
  const choice = String(readDeviceSettings()["tadaSound"] ?? "");
  if (choice === "none") return "";
  return CELEBRATION_SOUNDS[choice] ?? DEFAULT_SOUND;
}
