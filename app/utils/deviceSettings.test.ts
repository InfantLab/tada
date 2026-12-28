import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getCelebrationSound } from "./celebrationSound";
import { readDeviceSettings, updateDeviceSettings } from "./deviceSettings";

describe("device settings", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it("keeps keys written by other screens", () => {
    updateDeviceSettings({ lastPresetId: "p1", captureMood: false });
    updateDeviceSettings({ theme: "light" });
    expect(readDeviceSettings()).toEqual({
      lastPresetId: "p1",
      captureMood: false,
      theme: "light",
    });
  });

  it("survives a corrupt value", () => {
    localStorage.setItem("tada-settings", "{oops");
    expect(readDeviceSettings()).toEqual({});
  });

  it("plays the default sound until another, or silence, is chosen", () => {
    expect(getCelebrationSound()).toContain("versionD");
    updateDeviceSettings({ tadaSound: "twinkle" });
    expect(getCelebrationSound()).toContain("twinkle");
    updateDeviceSettings({ tadaSound: "none" });
    expect(getCelebrationSound()).toBe("");
  });
});
