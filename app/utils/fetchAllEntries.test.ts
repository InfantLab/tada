import { describe, expect, it, vi } from "vitest";
import { fetchAllEntries } from "./fetchAllEntries";

const pages = [
  { entries: [1, 2], nextCursor: "a|1", hasMore: true, totalCount: 5 },
  { entries: [3, 4], nextCursor: "b|2", hasMore: true },
  { entries: [5], nextCursor: null, hasMore: false },
];

describe("fetchAllEntries", () => {
  it("follows the cursor until every entry has arrived", async () => {
    const fetchPage = vi.fn();
    pages.forEach((page) => fetchPage.mockResolvedValueOnce(page));

    expect(await fetchAllEntries(fetchPage)).toEqual([1, 2, 3, 4, 5]);
    expect(fetchPage.mock.calls.map(([params]) => params.cursor)).toEqual([
      undefined,
      "a|1",
      "b|2",
    ]);
  });

  it("fails rather than returning a partial list", async () => {
    const fetchPage = vi.fn().mockResolvedValueOnce({
      entries: [1],
      nextCursor: null,
      hasMore: false,
      totalCount: 5,
    });
    await expect(fetchAllEntries(fetchPage)).rejects.toThrow("Only 1 of 5");
  });

  it("stops if the server repeats a cursor", async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      entries: [1],
      nextCursor: "same",
      hasMore: true,
    });
    await expect(fetchAllEntries(fetchPage)).rejects.toThrow("stopped before");
  });

  it("returns an empty list for a new account", async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      entries: [],
      nextCursor: null,
      hasMore: false,
      totalCount: 0,
    });
    expect(await fetchAllEntries(fetchPage)).toEqual([]);
  });
});
