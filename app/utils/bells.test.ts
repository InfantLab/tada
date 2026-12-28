import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bellName, parseBell } from "./bells";

describe("bell names", () => {
  it("round-trips a sound and its strike count", () => {
    for (const strikes of [1, 2, 3, 4]) {
      expect(parseBell(bellName("gong2", strikes))).toEqual({ sound: "gong2", strikes });
    }
  });

  it("reads names from older presets", () => {
    expect(parseBell("bell.mp3")).toEqual({ sound: "bell", strikes: 1 });
    expect(bellName("chime.mp3")).toBe("chime");
  });

  it("keeps silence silent and strikes in range", () => {
    expect(bellName("silence", 3)).toBe("silence");
    expect(bellName("gong", 9)).toBe("gong_x4");
  });

  it("has a recording for the web and Android for every combination", () => {
    for (const sound of ["bell", "inkin", "chime", "gong", "gong2", "cymbal"]) {
      for (const strikes of [1, 2, 3, 4]) {
        const file = `${bellName(sound, strikes)}.mp3`;
        expect(existsSync(`public/sounds/${file}`), file).toBe(true);
        expect(existsSync(`android/app/src/main/res/raw/${file}`), file).toBe(true);
      }
    }
  });
});
