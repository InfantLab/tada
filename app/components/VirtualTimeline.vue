<script setup lang="ts">
// VirtualTimeline - Virtualized infinite-scrolling entry list
import type { Attachment, Entry } from "~/server/db/schema";
import type { StripEntryData } from "~/components/timeline/TimelineStrip.vue";
import { getEntryDisplayProps } from "~/utils/categoryDefaults";
import {
  describeTimeGap,
  formatDayHeading,
  formatEntryTimestamp,
  type RecencyTier,
} from "~/utils/timePassage";

// Compute day range (midnight to midnight) for a given entry timestamp
function getDayRange(timestamp: string): { start: Date; end: Date } {
  const d = new Date(timestamp);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

// Get usePreferences to check for custom emojis
const { getCustomEmoji, loadPreferences } = usePreferences();
const { fetchAttachmentsByEntryIds } = useAttachments();

// Timeline refresh trigger - reload when entries are created/updated
const { refreshKey } = useTimelineRefresh();
const { isOffline } = useOfflineStatus();

// Entry highlighted by tapping an emoji on a day's TimelineStrip
const highlightedEntryId = ref<string | null>(null);
let highlightTimer: ReturnType<typeof setTimeout> | null = null;

function handleStripSelectEntry(entry: StripEntryData) {
  if (highlightTimer) clearTimeout(highlightTimer);
  if (highlightedEntryId.value === entry.id) {
    highlightedEntryId.value = null;
    return;
  }
  highlightedEntryId.value = entry.id;
  nextTick(() => {
    const el = document.getElementById(`timeline-entry-${entry.id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  highlightTimer = setTimeout(() => {
    highlightedEntryId.value = null;
  }, 4000);
}

// Load preferences on mount (if not already loaded)
onMounted(() => {
  loadPreferences();
});

interface Props {
  category?: string;
  subcategory?: string;
  timeRange?: string;
  search?: string;
  fromDate?: string; // Custom date range override
  toDate?: string; // Custom date range override
}

const props = withDefaults(defineProps<Props>(), {
  category: "",
  subcategory: "",
  timeRange: "all",
  search: "",
  fromDate: "",
  toDate: "",
});

const router = useRouter();
const entries = ref<Entry[]>([]);
const attachmentsByEntry = ref<Record<string, Attachment[]>>({});
const isLoading = ref(true);
const isLoadingMore = ref(false);
const error = ref<string | null>(null);
const nextCursor = ref<string | null>(null);
const hasMore = ref(true);

// Navigate to entry only if no text was selected
function handleEntryClick(entry: Entry, event: MouseEvent) {
  // Don't navigate if user selected text
  const selection = window.getSelection();
  if (selection && selection.toString().trim().length > 0) {
    return;
  }
  // Don't navigate if clicking a link or button inside
  if ((event.target as HTMLElement).closest("a, button")) {
    return;
  }
  router.push(`/entry/${entry.id}`);
}

// Calculate date range based on timeRange or custom props
function getDateRange(): { from?: string; to?: string } {
  // Use custom date range if provided
  if (props.fromDate || props.toDate) {
    return {
      from: props.fromDate || undefined,
      to: props.toDate || undefined,
    };
  }

  const now = new Date();
  const today = now.toISOString().split("T")[0];

  switch (props.timeRange) {
    case "today":
      return { from: today, to: today };
    case "week": {
      const startOfWeek = new Date(now);
      const day = now.getDay();
      const diff = day === 0 ? 6 : day - 1;
      startOfWeek.setDate(now.getDate() - diff);
      return { from: startOfWeek.toISOString().split("T")[0], to: today };
    }
    case "month": {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: startOfMonth.toISOString().split("T")[0], to: today };
    }
    case "year": {
      const startOfYear = new Date(now.getFullYear(), 0, 1);
      return { from: startOfYear.toISOString().split("T")[0], to: today };
    }
    case "custom":
      // Custom range handled above
      return {};
    case "all":
    default:
      return {};
  }
}

// Fetch entries with current filters
async function fetchEntries(cursor?: string) {
  const { from, to } = getDateRange();

  const params = new URLSearchParams();
  params.set("limit", "50");
  if (cursor) params.set("cursor", cursor);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (props.category) params.set("category", props.category);
  if (props.subcategory) params.set("subcategory", props.subcategory);
  if (props.search) params.set("search", props.search);

  const data = await $fetch<{
    entries: Entry[];
    nextCursor: string | null;
    hasMore: boolean;
  }>(`/api/entries?${params.toString()}`);
  return data;
}

// Initial load
async function loadInitial() {
  try {
    isLoading.value = true;
    error.value = null;
    entries.value = [];
    nextCursor.value = null;

    const data = await fetchEntries();
    entries.value = data.entries;
    nextCursor.value = data.nextCursor;
    hasMore.value = data.hasMore;
    announceFilterResults();
    attachmentsByEntry.value = {};
    void fetchAttachmentsByEntryIds(data.entries.map((e) => e.id)).then(
      (byId) => {
        attachmentsByEntry.value = byId;
      },
    );
  } catch (err: unknown) {
    console.error("Failed to fetch entries:", err);
    error.value = err instanceof Error ? err.message : "Failed to load entries";
  } finally {
    isLoading.value = false;
  }
}

// Load more entries (infinite scroll)
async function loadMore() {
  if (isLoadingMore.value || !hasMore.value || !nextCursor.value) return;

  try {
    isLoadingMore.value = true;
    const data = await fetchEntries(nextCursor.value);
    entries.value = [...entries.value, ...data.entries];
    nextCursor.value = data.nextCursor;
    hasMore.value = data.hasMore;
    void fetchAttachmentsByEntryIds(data.entries.map((e) => e.id)).then(
      (byId) => {
        if (Object.keys(byId).length > 0) {
          attachmentsByEntry.value = {
            ...attachmentsByEntry.value,
            ...byId,
          };
        }
      },
    );
  } catch (err: unknown) {
    console.error("Failed to load more entries:", err);
  } finally {
    isLoadingMore.value = false;
  }
}

// Screen reader announcement for filter results (debounced)
const filterAnnouncement = ref('');
let announceTimer: ReturnType<typeof setTimeout> | null = null;

function announceFilterResults() {
  if (announceTimer) clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    const count = entries.value.length;
    filterAnnouncement.value = count === 0
      ? 'No entries found'
      : `${count} ${count === 1 ? 'entry' : 'entries'} found`;
  }, 300);
}

// Reload when filters change
watch(
  () => [
    props.category,
    props.subcategory,
    props.timeRange,
    props.search,
    props.fromDate,
    props.toDate,
  ],
  () => {
    loadInitial();
  },
);

// Reload when entries are created/updated elsewhere
watch(refreshKey, () => {
  loadInitial();
});

onMounted(loadInitial);

// Format per-entry time with clear date context when older
function formatRelativeTime(timestamp: string): string {
  return formatEntryTimestamp(new Date(timestamp));
}

// Format duration with readable abbreviations
function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hours > 0) {
    const hourStr = hours === 1 ? "1 hr" : `${hours} hrs`;
    if (mins === 0) return hourStr;
    const minStr = `${mins} min`;
    return `${hourStr} ${minStr}`;
  }
  if (mins > 0) {
    const minStr = `${mins} min`;
    if (secs === 0) return minStr;
    const secStr = `${secs} secs`;
    return `${minStr} ${secStr}`;
  }
  return secs === 1 ? "1 sec" : `${secs} secs`;
}

// Get count from tally entry data
function getTallyCount(entry: Entry): number | null {
  if (entry.type !== "tally") return null;
  if (entry.data && typeof entry.data === "object" && "count" in entry.data) {
    return Number(entry.data["count"]) || null;
  }
  return null;
}

// Get display title for entry (includes count for tally entries)
function getEntryTitle(entry: Entry): string {
  const count = getTallyCount(entry);
  if (count !== null) {
    return `${count} ${entry.name}`;
  }
  return entry.name;
}

// Get icon for entry type - checking custom emojis first
function getEntryEmoji(entry: Entry): string {
  // First check if entry has its own emoji
  if (entry.emoji) return entry.emoji;

  // Ta-Da! wins always default to ⚡ unless explicitly customised so they stay unmistakable on the timeline
  if (entry.type === "tada") return "⚡";

  // Then check for custom emoji for subcategory (category:subcategory key)
  const category = entry.category || entry.type || "";
  const subcategory = entry.subcategory || "";
  if (category && subcategory) {
    const customSubcategoryEmoji = getCustomEmoji(`${category}:${subcategory}`);
    if (customSubcategoryEmoji) return customSubcategoryEmoji;
  }

  // Then check for custom emoji for category
  if (category) {
    const customCategoryEmoji = getCustomEmoji(category);
    if (customCategoryEmoji) return customCategoryEmoji;
  }

  // Fall back to default display props
  return getEntryDisplayProps(entry).emoji;
}

// Group entries by local date with clear time-passage headings and gap dividers
interface DateGroup {
  date: string;
  heading: string;
  distanceBadge: string | null;
  tier: RecencyTier;
  gapBefore: string | null;
  entries: Entry[];
}

const groupedEntries = computed<DateGroup[]>(() => {
  const now = new Date();
  const groups: DateGroup[] = [];
  const byKey = new Map<string, { dateObj: Date; entries: Entry[] }>();

  for (const entry of entries.value) {
    const ts = entry.timestamp;
    if (!ts) continue;
    const d = new Date(ts);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    let bucket = byKey.get(key);
    if (!bucket) {
      bucket = { dateObj: d, entries: [] };
      byKey.set(key, bucket);
    }
    bucket.entries.push(entry);
  }

  let prevDate: Date | null = null;
  for (const [key, bucket] of byKey.entries()) {
    const { primary, badge, tier } = formatDayHeading(bucket.dateObj, now);
    const gapBefore = prevDate ? describeTimeGap(prevDate, bucket.dateObj) : null;
    groups.push({
      date: key,
      heading: primary,
      distanceBadge: badge,
      tier,
      gapBefore,
      entries: bucket.entries,
    });
    prevDate = bucket.dateObj;
  }

  return groups;
});

// Intersection observer for infinite scroll
const loadTrigger = ref<HTMLElement | null>(null);
const observer = ref<IntersectionObserver | null>(null);

// Setup observer when component mounts and loadTrigger is available
watch(loadTrigger, (el) => {
  // Cleanup old observer
  if (observer.value) {
    observer.value.disconnect();
    observer.value = null;
  }

  // Create new observer if element exists
  if (el) {
    observer.value = new IntersectionObserver(
      (observerEntries) => {
        if (
          observerEntries[0]?.isIntersecting &&
          hasMore.value &&
          !isLoadingMore.value
        ) {
          loadMore();
        }
      },
      { threshold: 0.1, rootMargin: "100px" },
    );
    observer.value.observe(el);
  }
});

onUnmounted(() => {
  if (observer.value) {
    observer.value.disconnect();
  }
});

// Expose for parent component
defineExpose({ loadInitial, entries });
</script>

<template>
  <div class="virtual-timeline">
    <!-- Screen reader announcement for filter results -->
    <div role="status" aria-live="polite" class="sr-only">
      {{ filterAnnouncement }}
    </div>

    <!-- Loading state -->
    <div v-if="isLoading" class="flex items-center justify-center py-12">
      <div
        class="animate-spin rounded-full h-8 w-8 border-2 border-tada-300 border-t-transparent dark:border-tada-600"
      />
    </div>

    <!-- Error state -->
    <div v-else-if="error" class="text-center py-12">
      <div class="text-5xl mb-3">{{ isOffline ? "📡" : "⚠️" }}</div>
      <h2 class="text-lg font-semibold text-text-light-primary dark:text-text-dark-primary mb-2">
        {{ isOffline ? "You’re offline" : "Couldn’t load entries" }}
      </h2>
      <p class="text-sm text-text-light-muted dark:text-text-dark-muted mb-4 max-w-sm mx-auto">
        {{
          isOffline
            ? "No cached entries for this view yet. New entries you capture will queue and sync automatically."
            : error
        }}
      </p>
      <button
        type="button"
        class="px-4 py-2 bg-tada-600 hover:opacity-90 text-stone-900 rounded-lg font-medium transition-colors dark:bg-tada-600 dark:text-stone-900"
        @click="loadInitial"
      >
        Try again
      </button>
    </div>

    <!-- Empty state -->
    <div v-else-if="entries.length === 0" class="text-center py-12">
      <div class="text-6xl mb-4">{{ search ? "🔍" : "⚡" }}</div>
      <h2 class="text-xl font-semibold text-stone-700 dark:text-stone-200 mb-2">
        {{ search ? "No matching entries" : "No entries yet" }}
      </h2>
      <p class="text-stone-500 dark:text-stone-400 max-w-md mx-auto">
        {{
          search
            ? "Try adjusting your search or filters"
            : "Start capturing moments from your life"
        }}
      </p>
    </div>

    <!-- Entries list -->
    <div v-else class="space-y-6">
      <!-- Quiet offline notice when showing cached entries -->
      <div
        v-if="isOffline"
        class="px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2"
      >
        <span>📡</span>
        <span>You’re offline — showing cached entries. New captures will sync when you’re back online.</span>
      </div>

      <div v-for="group in groupedEntries" :key="group.date">
        <!-- Visible time-passage divider when days/weeks/months separate entries -->
        <div
          v-if="group.gapBefore"
          class="flex items-center gap-3 py-3 mb-2"
          aria-hidden="true"
        >
          <span class="flex-1 border-t border-dashed border-text-light-muted/35 dark:border-text-dark-muted/35" />
          <span class="text-xs font-semibold px-3 py-1 rounded-full bg-pearl-mist dark:bg-cosmic-void/85 text-text-light-secondary dark:text-text-dark-secondary border border-text-light-muted/20 dark:border-text-dark-muted/25 shadow-xs">
            ⏳ {{ group.gapBefore }}
          </span>
          <span class="flex-1 border-t border-dashed border-text-light-muted/35 dark:border-text-dark-muted/35" />
        </div>

        <h3
          class="flex items-center justify-between gap-2 mb-1 sticky top-14 sm:top-20 bg-pearl-base/95 dark:bg-cosmic-violet/95 backdrop-blur-sm py-1.5 z-10 border-b border-text-light-muted/10 dark:border-text-dark-muted/15"
        >
          <span
            class="text-xs font-bold uppercase tracking-wider"
            :class="
              group.tier === 'today'
                ? 'text-gold-light dark:text-gold-dark'
                : group.tier === 'recent'
                  ? 'text-lotus-teal'
                  : 'text-text-light-secondary dark:text-text-dark-secondary'
            "
          >
            {{ group.heading }}
          </span>
          <span
            v-if="group.distanceBadge"
            class="text-[11px] font-semibold px-2 py-0.5 rounded-full"
            :class="
              group.tier === 'recent'
                ? 'bg-lotus-teal/15 text-lotus-teal'
                : 'bg-pearl-mist dark:bg-cosmic-indigo text-text-light-muted dark:text-text-dark-muted'
            "
          >
            {{ group.distanceBadge }}
          </span>
        </h3>

        <!-- Interactive day timeline strip (preserved!) -->
        <TimelineStrip
          :entries="group.entries"
          :range-start="getDayRange(group.entries[0]?.timestamp ?? '').start"
          :range-end="getDayRange(group.entries[0]?.timestamp ?? '').end"
          interactive
          :active-entry-id="highlightedEntryId"
          @select-entry="handleStripSelectEntry"
        />

        <div class="space-y-2">
          <div
            v-for="entry in group.entries"
            :id="'timeline-entry-' + entry.id"
            :key="entry.id"
            class="rounded-xl p-3.5 sm:p-4 shadow-sm border transition-all cursor-pointer"
            :class="[
              highlightedEntryId === entry.id
                ? 'bg-white/95 dark:bg-cosmic-indigo border-gold-light dark:border-gold-dark ring-2 ring-gold-light/40 dark:ring-gold-dark/40'
                : group.tier === 'archive'
                  ? 'bg-white/65 dark:bg-cosmic-indigo/55 border-text-light-muted/10 dark:border-text-dark-muted/15 opacity-90 hover:opacity-100 hover:border-tada-300 dark:hover:border-tada-600'
                  : 'bg-white/90 dark:bg-cosmic-indigo/85 border-text-light-muted/15 dark:border-text-dark-muted/20 hover:border-tada-300 dark:hover:border-tada-600',
            ]"
            @click="handleEntryClick(entry, $event)"
          >
            <div class="flex items-start gap-3">
              <!-- Entry type icon -->
              <div
                class="flex-shrink-0 w-10 h-10 rounded-full bg-tada-100/30 dark:bg-tada-600/20 flex items-center justify-center"
              >
                <span class="text-lg">{{ getEntryEmoji(entry) }}</span>
              </div>

              <!-- Entry content -->
              <div class="flex-1 min-w-0">
                <div class="flex items-center justify-between gap-2 mb-1">
                  <h4 class="font-semibold text-stone-800 dark:text-stone-100">
                    {{ getEntryTitle(entry) }}
                  </h4>
                  <span
                    class="text-xs text-stone-500 dark:text-stone-400 flex-shrink-0"
                  >
                    {{ formatRelativeTime(entry.timestamp) }}
                  </span>
                </div>

                <!-- Entry metadata -->
                <div
                  class="flex items-center gap-3 text-sm text-stone-600 dark:text-stone-300 mb-2"
                >
                  <span
                    v-if="entry.durationSeconds"
                    class="flex items-center gap-1"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      class="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    {{ formatDuration(entry.durationSeconds) }}
                  </span>
                  <span
                    v-if="entry.tags && entry.tags.length > 0"
                    class="flex items-center gap-1"
                  >
                    <span
                      v-for="tag in entry.tags.slice(0, 3)"
                      :key="tag"
                      class="text-xs bg-stone-100 dark:bg-stone-700 px-2 py-0.5 rounded"
                    >
                      {{ tag }}
                    </span>
                    <span
                      v-if="entry.tags.length > 3"
                      class="text-xs text-stone-400"
                    >
                      +{{ entry.tags.length - 3 }}
                    </span>
                  </span>
                </div>

                <!-- Notes -->
                <p
                  v-if="entry.notes"
                  class="text-sm text-stone-600 dark:text-stone-300 line-clamp-2"
                >
                  {{ entry.notes }}
                </p>

                <!-- Photo thumbnails -->
                <AttachmentGallery
                  v-if="attachmentsByEntry[entry.id]?.length"
                  :attachments="attachmentsByEntry[entry.id]"
                  strip
                  class="mt-2.5"
                />
              </div>
            </div>

            <!-- Per-card timeline indicator -->
            <TimelineCardTimeIndicator
              :entry="entry"
              :range-start="getDayRange(entry.timestamp).start"
              :range-end="getDayRange(entry.timestamp).end"
            />
          </div>
        </div>
      </div>

      <!-- Load more trigger -->
      <div ref="loadTrigger" class="py-4">
        <div v-if="isLoadingMore" class="flex justify-center">
          <div
            class="animate-spin rounded-full h-6 w-6 border-2 border-tada-300 border-t-transparent dark:border-tada-600"
          />
        </div>
        <div v-else-if="hasMore" class="text-center">
          <button
            class="text-sm text-tada-600 dark:text-tada-400 hover:underline"
            @click="loadMore"
          >
            Load more
          </button>
        </div>
        <div v-else class="text-center text-sm text-stone-400">
          — End of timeline —
        </div>
      </div>
    </div>
  </div>
</template>
