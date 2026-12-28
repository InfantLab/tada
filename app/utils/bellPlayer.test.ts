import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Behaves like iOS: a player only works later if a tap started it first. */
let isTap = false;
let players: FakeAudio[] = [];

class FakeAudio {
  src = "";
  isAllowed = false;
  played: string[] = [];
  constructor() {
    players.push(this);
  }
  play() {
    if (isTap) this.isAllowed = true;
    if (!this.isAllowed) return Promise.reject(new Error("NotAllowedError"));
    this.played.push(this.src);
    return Promise.resolve();
  }
}

describe("bellPlayer", () => {
  beforeEach(() => {
    isTap = false;
    players = [];
    vi.resetModules();
    vi.stubGlobal("Audio", FakeAudio);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("rings long after the tap that unlocked it, on one shared player", async () => {
    const { ringBell, unlockBells } = await import("./bellPlayer");
    isTap = true;
    unlockBells();
    isTap = false;
    ringBell("/sounds/inkin.mp3");
    ringBell("/sounds/bell.mp3");
    expect(players).toHaveLength(1);
    expect(players[0]!.played.slice(1)).toEqual(["/sounds/inkin.mp3", "/sounds/bell.mp3"]);
  });

  it("does not throw when sound is refused or missing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { ringBell } = await import("./bellPlayer");
    expect(() => ringBell("/sounds/bell.mp3")).not.toThrow();
    expect(() => ringBell("")).not.toThrow();
    await Promise.resolve();
    warn.mockRestore();
  });
});
