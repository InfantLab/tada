import { describe, expect, it } from "vitest";
import { describeSession, sessionActivities } from "./presetSummary";

describe("describeSession", () => {
  it("names the repeating bell of an open-ended session", () => {
    expect(describeSession([{ minutes: 6, repeats: 0, sound: "bell.mp3" }], null)).toBe(
      "Open-ended · bell every 6m",
    );
  });

  it("doesn't mention intervals when every bell is silent", () => {
    expect(describeSession([{ minutes: 10, repeats: 0, sound: "silence" }], null)).toBe(
      "Open-ended · no bells",
    );
  });

  it("lists each block of a fixed session", () => {
    expect(describeSession([{ minutes: 25 }, { minutes: 5 }], 1800)).toBe("25m + 5m");
    expect(describeSession([{ minutes: 10, repeats: 3 }], 1800)).toBe("10m ×3");
  });

  it("falls back to the total for presets saved without blocks", () => {
    expect(describeSession([], 1200)).toBe("20m");
  });
});

describe("sessionActivities", () => {
  it("follows sit, walk, sit", () => {
    expect(sessionActivities([{}, { activity: "walking" }, {}], "sitting")).toEqual([
      "sitting",
      "walking",
      "sitting",
    ]);
  });

  it("gives one activity when nothing changes", () => {
    expect(sessionActivities([{}, {}], "sitting")).toEqual(["sitting"]);
    expect(sessionActivities([], "yoga")).toEqual(["yoga"]);
  });
});
