/**
 * Device-local settings shared by the settings page and the entry screens.
 *
 * Several screens keep their own keys in this one localStorage object, so
 * writes always merge into what is there rather than replacing it.
 */
const STORAGE_KEY = "tada-settings";

export function readDeviceSettings(): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function updateDeviceSettings(patch: Record<string, unknown>): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...readDeviceSettings(), ...patch }),
  );
}
