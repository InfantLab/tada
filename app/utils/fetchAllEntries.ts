/**
 * Fetch every entry by following the cursor. The entries API caps each page at
 * 100, so a single large `limit` silently returns only the newest 100.
 */
export interface EntriesPage<T> {
  entries: T[];
  nextCursor: string | null;
  hasMore: boolean;
  totalCount?: number;
}

const PAGE_SIZE = 100;

export async function fetchAllEntries<T>(
  fetchPage: (params: Record<string, string | number>) => Promise<EntriesPage<T>>,
  onProgress?: (loaded: number, total: number | undefined) => void,
): Promise<T[]> {
  const all: T[] = [];
  let cursor: string | null = null;
  let total: number | undefined;

  do {
    const page: EntriesPage<T> = await fetchPage({
      limit: PAGE_SIZE,
      ...(cursor ? { cursor } : { includeTotal: 1 }),
    });
    total ??= page.totalCount;
    all.push(...page.entries);
    onProgress?.(all.length, total);

    if (page.hasMore && (!page.nextCursor || page.nextCursor === cursor)) {
      throw new Error("The server stopped before sending every entry");
    }
    cursor = page.hasMore ? page.nextCursor : null;
  } while (cursor);

  // Never hand over a partial export as if it were complete
  if (total !== undefined && all.length < total) {
    throw new Error(`Only ${all.length} of ${total} entries arrived`);
  }
  return all;
}
