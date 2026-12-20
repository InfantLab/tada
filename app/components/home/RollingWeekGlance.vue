<script setup lang="ts">
import type { Entry } from "~/server/db/schema";
import type { StripEntryData } from "~/components/timeline/TimelineStrip.vue";
import {
  CATEGORY_DEFAULTS,
  getEntryDisplayProps,
  getSubcategoryInCategory,
} from "~/utils/categoryDefaults";

export interface ActivitySelection {
  category: string;
  subcategory: string;
  label: string;
  emoji: string;
}

interface Props {
  selectedDay?: string | null;
  selectedCategory?: string;
  selectedSubcategory?: string;
}

const props = withDefaults(defineProps<Props>(), {
  selectedDay: null,
  selectedCategory: "",
  selectedSubcategory: "",
});

const emit = defineEmits<{
  "select-day": [dateStr: string | null];
  "select-activity": [activity: ActivitySelection | null];
}>();

const VIEW_STORAGE_KEY = "tada:home-glance-view";
type GlanceView = "cloud" | "strips";

const viewMode = ref<GlanceView>("strips");
const windowOffsetWeeks = ref(0); // 0 = rolling last 7 days ending today
const entries = ref<Entry[]>([]);
const isLoading = ref(true);

const { getCustomEmoji, loadPreferences } = usePreferences();
const { refreshKey } = useTimelineRefresh();

// Local YYYY-MM-DD key so evening entries never drift across UTC midnight
function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

interface DayBucket {
  dateKey: string;
  shortLabel: string;
  railLabel: string;
  fullLabel: string;
  isToday: boolean;
  rangeStart: Date;
  rangeEnd: Date;
  entries: Entry[];
}

// Rolling 7 days: index 0 = oldest (6 days before end), index 6 = end (Today when offset === 0)
const rollingDays = computed<DayBucket[]>(() => {
  const now = new Date();
  const todayKey = toLocalDateKey(now);
  const endDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - windowOffsetWeeks.value * 7,
  );

  const byDate = new Map<string, Entry[]>();
  for (const e of entries.value) {
    const key = toLocalDateKey(new Date(e.timestamp));
    const list = byDate.get(key) ?? [];
    list.push(e);
    byDate.set(key, list);
  }

  const buckets: DayBucket[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const dayStart = new Date(
      endDate.getFullYear(),
      endDate.getMonth(),
      endDate.getDate() - offset,
    );
    const dayEnd = new Date(
      dayStart.getFullYear(),
      dayStart.getMonth(),
      dayStart.getDate() + 1,
    );
    const key = toLocalDateKey(dayStart);
    const isToday = key === todayKey;
    const weekdayShort = dayStart.toLocaleDateString("en-GB", {
      weekday: "short",
    });
    const fullLabel = dayStart.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    buckets.push({
      dateKey: key,
      shortLabel: isToday ? "Today" : weekdayShort,
      railLabel: isToday ? "Today" : weekdayShort.charAt(0),
      fullLabel,
      isToday,
      rangeStart: dayStart,
      rangeEnd: dayEnd,
      entries: byDate.get(key) ?? [],
    });
  }
  return buckets;
});

// Reverse-chronological order for stacked 7-row strips (Today on top, flowing into feed below)
const stackedDays = computed(() => [...rollingDays.value].reverse());

const windowTitle = computed(() => {
  if (windowOffsetWeeks.value === 0) return "Last 7 days";
  const first = rollingDays.value[0];
  const last = rollingDays.value[rollingDays.value.length - 1];
  if (!first || !last) return "7 days";
  const startLabel = first.rangeStart.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
  const endLabel = last.rangeStart.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
  return `${startLabel} – ${endLabel}`;
});

const windowSubLabel = computed(() => {
  const first = rollingDays.value[0];
  const last = rollingDays.value[rollingDays.value.length - 1];
  if (!first || !last) return "";
  return `${first.fullLabel} – ${last.fullLabel}`;
});

function resolveEmoji(entry: Entry): string {
  if (entry.emoji) return entry.emoji;
  if (entry.type === "tada") return "⚡";
  const cat = entry.category || "";
  const sub = entry.subcategory || "";
  if (cat && sub) {
    const custom = getCustomEmoji(`${cat}:${sub}`);
    if (custom) return custom;
  }
  if (cat) {
    const custom = getCustomEmoji(cat);
    if (custom) return custom;
  }
  return getEntryDisplayProps(entry).emoji;
}

function resolveColor(category?: string | null): string {
  if (!category) return "#B88CF2";
  return CATEGORY_DEFAULTS[category]?.color ?? "#B88CF2";
}

function resolveActivityLabel(entry: Entry): string {
  if (entry.category && entry.subcategory) {
    const subDef = getSubcategoryInCategory(entry.category, entry.subcategory);
    if (subDef) return subDef.label;
  }
  if (entry.category && CATEGORY_DEFAULTS[entry.category]) {
    return CATEGORY_DEFAULTS[entry.category]!.label;
  }
  return entry.name || "Moment";
}

// Organic tidepool coordinates (up to 9 floating practice clusters)
const CLOUD_SLOTS = [
  { x: 50, y: 48 },
  { x: 24, y: 38 },
  { x: 76, y: 40 },
  { x: 34, y: 74 },
  { x: 68, y: 75 },
  { x: 14, y: 66 },
  { x: 87, y: 68 },
  { x: 39, y: 19 },
  { x: 64, y: 19 },
] as const;

interface CloudOrb {
  key: string;
  category: string;
  subcategory: string;
  label: string;
  emoji: string;
  color: string;
  count: number;
  score: number;
  x: number;
  y: number;
  fontSize: number;
  boxSize: number;
}

const cloudOrbs = computed<CloudOrb[]>(() => {
  const map = new Map<
    string,
    {
      key: string;
      category: string;
      subcategory: string;
      label: string;
      emoji: string;
      color: string;
      count: number;
      score: number;
    }
  >();

  for (const e of entries.value) {
    const category = e.category || "";
    const subcategory = e.subcategory || "";
    const key = `${category}:${subcategory}`;
    const existing = map.get(key);
    const weight = e.durationSeconds
      ? Math.max(8, Math.round(e.durationSeconds / 60))
      : 14;
    if (existing) {
      existing.count += 1;
      existing.score += weight;
    } else {
      map.set(key, {
        key,
        category,
        subcategory,
        label: resolveActivityLabel(e),
        emoji: resolveEmoji(e),
        color: resolveColor(category),
        count: 1,
        score: weight,
      });
    }
  }

  const sorted = [...map.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, CLOUD_SLOTS.length);
  const maxScore = Math.max(...sorted.map((item) => item.score), 30);

  return sorted.map((item, idx) => {
    const slot = CLOUD_SLOTS[idx] ?? { x: 50, y: 50 };
    const ratio = item.score / maxScore;
    const fontSize = Math.round(24 + ratio * 24);
    return {
      ...item,
      x: slot.x,
      y: slot.y,
      fontSize,
      boxSize: fontSize + 20,
    };
  });
});

const activeOrbKey = computed(() => {
  if (!props.selectedCategory && !props.selectedSubcategory) return null;
  return `${props.selectedCategory || ""}:${props.selectedSubcategory || ""}`;
});

const selectedOrb = computed(() => {
  if (!activeOrbKey.value) return null;
  return cloudOrbs.value.find((o) => o.key === activeOrbKey.value) ?? null;
});

function handleOrbClick(orb: CloudOrb) {
  if (activeOrbKey.value === orb.key) {
    emit("select-activity", null);
  } else {
    emit("select-activity", {
      category: orb.category,
      subcategory: orb.subcategory,
      label: orb.label,
      emoji: orb.emoji,
    });
  }
}

function handleDayClick(dateKey: string) {
  if (props.selectedDay === dateKey) {
    emit("select-day", null);
  } else {
    emit("select-day", dateKey);
  }
}

function handleStripEntryClick(entry: StripEntryData) {
  const category = entry.category || "";
  const subcategory = entry.subcategory || "";
  const key = `${category}:${subcategory}`;
  if (activeOrbKey.value === key) {
    emit("select-activity", null);
    return;
  }
  const full = entries.value.find((e) => e.id === entry.id);
  emit("select-activity", {
    category,
    subcategory,
    label: full ? resolveActivityLabel(full) : entry.name || "Activity",
    emoji: full ? resolveEmoji(full) : entry.emoji || "✨",
  });
}

function setViewMode(mode: GlanceView) {
  viewMode.value = mode;
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }
}

function stepBack() {
  windowOffsetWeeks.value += 1;
}

function stepForward() {
  if (windowOffsetWeeks.value > 0) {
    windowOffsetWeeks.value -= 1;
  }
}

async function loadWindowEntries() {
  const first = rollingDays.value[0];
  const last = rollingDays.value[rollingDays.value.length - 1];
  if (!first || !last) return;

  isLoading.value = true;
  try {
    // Pad by 1 day on both ends for timezone safety, then rollingDays groups by local day
    const fromPad = new Date(first.rangeStart);
    fromPad.setDate(fromPad.getDate() - 1);
    const toPad = new Date(last.rangeEnd);

    const params = new URLSearchParams({
      from: fromPad.toISOString(),
      to: toPad.toISOString(),
      limit: "100",
    });

    const data = await $fetch<{
      entries: Entry[];
      nextCursor: string | null;
      hasMore: boolean;
    }>(`/api/entries?${params.toString()}`);

    entries.value = data.entries;
  } catch (err) {
    console.error("Failed to fetch rolling 7-day entries:", err);
  } finally {
    isLoading.value = false;
  }
}

watch(windowOffsetWeeks, () => {
  void loadWindowEntries();
});

watch(refreshKey, () => {
  void loadWindowEntries();
});

onMounted(() => {
  if (typeof localStorage !== "undefined") {
    const saved = localStorage.getItem(VIEW_STORAGE_KEY);
    if (saved === "cloud" || saved === "strips") {
      viewMode.value = saved;
    }
  }
  void loadPreferences();
  void loadWindowEntries();
});
</script>

<template>
  <section
    class="rounded-2xl bg-white/80 dark:bg-cosmic-indigo/90 border border-text-light-muted/15 dark:border-text-dark-muted/20 p-3 sm:p-4 shadow-sm"
    aria-label="Rolling 7 days at a glance"
  >
    <!-- Header row: Rolling 7-day stepper + Cloud/Strips toggle -->
    <div class="flex items-center justify-between gap-2 mb-2">
      <div class="flex items-center gap-1 min-w-0">
        <button
          type="button"
          class="w-7 h-7 rounded-lg flex items-center justify-center text-text-light-secondary dark:text-text-dark-secondary hover:bg-pearl-mist dark:hover:bg-cosmic-void/60 transition-colors"
          aria-label="Previous 7 days"
          @click="stepBack"
        >
          ‹
        </button>
        <span
          class="text-sm font-bold text-text-light-primary dark:text-text-dark-primary truncate"
        >
          {{ windowTitle }}
        </span>
        <button
          type="button"
          class="w-7 h-7 rounded-lg flex items-center justify-center text-text-light-secondary dark:text-text-dark-secondary hover:bg-pearl-mist dark:hover:bg-cosmic-void/60 transition-colors disabled:opacity-30 disabled:cursor-default"
          :disabled="windowOffsetWeeks === 0"
          aria-label="Next 7 days"
          @click="stepForward"
        >
          ›
        </button>
      </div>

      <!-- View switcher: Cloud vs 7 Stacked Strips -->
      <div
        class="inline-flex items-center p-0.5 rounded-full bg-pearl-base dark:bg-cosmic-void/70 border border-text-light-muted/15 dark:border-text-dark-muted/20 shrink-0"
        role="tablist"
        aria-label="Week view style"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="viewMode === 'cloud'"
          class="px-2.5 py-1 rounded-full text-xs font-semibold transition-colors"
          :class="
            viewMode === 'cloud'
              ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 text-gold-light dark:text-gold-dark'
              : 'text-text-light-muted dark:text-text-dark-muted hover:text-text-light-primary dark:hover:text-text-dark-primary'
          "
          @click="setViewMode('cloud')"
        >
          🫧 Cloud
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="viewMode === 'strips'"
          class="px-2.5 py-1 rounded-full text-xs font-semibold transition-colors"
          :class="
            viewMode === 'strips'
              ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 text-gold-light dark:text-gold-dark'
              : 'text-text-light-muted dark:text-text-dark-muted hover:text-text-light-primary dark:hover:text-text-dark-primary'
          "
          @click="setViewMode('strips')"
        >
          ≡ 7 Strips
        </button>
      </div>
    </div>

    <!-- Loading skeleton -->
    <div
      v-if="isLoading && entries.length === 0"
      class="h-[168px] flex items-center justify-center text-xs text-text-light-muted dark:text-text-dark-muted"
    >
      <span class="animate-pulse">Gathering your last 7 days…</span>
    </div>

    <!-- Empty state -->
    <div
      v-else-if="entries.length === 0"
      class="py-8 text-center text-sm text-text-light-muted dark:text-text-dark-muted"
    >
      <p class="mb-1">Quiet stretch ({{ windowSubLabel }})</p>
      <p class="text-xs opacity-80">
        Capture a session, win, or moment and it will appear here.
      </p>
    </div>

    <!-- MODE A: Organic Tidepool Emoji Cloud -->
    <div v-else-if="viewMode === 'cloud'">
      <div class="flex items-center justify-between px-1 mb-1">
        <span class="text-xs font-semibold text-text-light-secondary dark:text-text-dark-secondary">
          <template v-if="selectedOrb">
            {{ selectedOrb.emoji }} {{ selectedOrb.label }}
          </template>
          <template v-else>
            {{ windowSubLabel }}
          </template>
        </span>
        <span class="text-xs text-text-light-muted dark:text-text-dark-muted">
          <template v-if="selectedOrb">
            {{ selectedOrb.count }} {{ selectedOrb.count === 1 ? "entry" : "entries" }}
          </template>
          <template v-else>
            {{ entries.length }} {{ entries.length === 1 ? "moment" : "moments" }}
          </template>
        </span>
      </div>

      <!-- Floating Tidepool Orbs -->
      <div
        class="relative w-full h-[146px] sm:h-[160px]"
        role="group"
        aria-label="Rolling 7-day emoji cloud"
      >
        <button
          v-for="orb in cloudOrbs"
          :key="orb.key"
          type="button"
          class="absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center transition-all duration-200 hover:scale-110 focus:outline-none focus:ring-2 focus:ring-gold-dark"
          :class="[
            activeOrbKey === orb.key
              ? 'scale-115 z-20 ring-2 ring-gold-light dark:ring-gold-dark shadow-lg'
              : activeOrbKey
                ? 'opacity-35 z-10'
                : 'z-10',
          ]"
          :style="{
            left: orb.x + '%',
            top: orb.y + '%',
            width: orb.boxSize + 'px',
            height: orb.boxSize + 'px',
            backgroundColor: orb.color + '26',
          }"
          :title="`${orb.label} · ${orb.count} in 7 days`"
          :aria-label="`${orb.label}: ${orb.count} entries in the last 7 days`"
          :aria-pressed="activeOrbKey === orb.key"
          @click="handleOrbClick(orb)"
        >
          <span
            class="leading-none select-none drop-shadow-sm"
            :style="{ fontSize: orb.fontSize + 'px' }"
          >
            {{ orb.emoji }}
          </span>
          <span
            v-if="orb.count > 1"
            class="absolute -bottom-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-pearl-cream dark:bg-cosmic-void border border-text-light-muted/25 dark:border-text-dark-muted/30 text-[10px] font-bold text-text-light-primary dark:text-text-dark-primary flex items-center justify-center"
          >
            {{ orb.count }}
          </span>
        </button>
      </div>

      <!-- Slim rolling 7-day cadence rail -->
      <div
        class="grid grid-cols-7 gap-1 pt-2 mt-1 border-t border-text-light-muted/15 dark:border-text-dark-muted/15"
        role="group"
        aria-label="Filter by day"
      >
        <button
          v-for="day in rollingDays"
          :key="day.dateKey"
          type="button"
          class="flex flex-col items-center gap-1 py-1 rounded-lg transition-colors text-[11px] font-semibold"
          :class="[
            selectedDay === day.dateKey
              ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 text-text-light-primary dark:text-text-dark-primary'
              : day.isToday
                ? 'text-gold-light dark:text-gold-dark hover:bg-pearl-mist dark:hover:bg-cosmic-void/50'
                : 'text-text-light-muted dark:text-text-dark-muted hover:bg-pearl-mist dark:hover:bg-cosmic-void/50',
          ]"
          :aria-label="`${day.fullLabel}, ${day.entries.length} entries`"
          :aria-pressed="selectedDay === day.dateKey"
          @click="handleDayClick(day.dateKey)"
        >
          <span class="flex items-center gap-0.5 h-1.5" aria-hidden="true">
            <span
              v-for="dotEntry in day.entries.slice(0, 4)"
              :key="dotEntry.id"
              class="w-1.5 h-1.5 rounded-full"
              :style="{ backgroundColor: resolveColor(dotEntry.category) }"
            />
          </span>
          <span>{{ day.railLabel }}</span>
        </button>
      </div>
    </div>

    <!-- MODE B: 7 Stacked Daily TimelineStrip Rows -->
    <div v-else class="pt-0.5">
      <!-- Circadian time axis -->
      <div class="grid grid-cols-[44px_1fr] items-center gap-2 mb-1 px-1">
        <span />
        <div
          class="relative h-3 text-[10px] font-mono text-text-light-muted/80 dark:text-text-dark-muted/80"
          aria-hidden="true"
        >
          <span class="absolute left-[25%] -translate-x-1/2">6a</span>
          <span class="absolute left-[50%] -translate-x-1/2">12p</span>
          <span class="absolute left-[75%] -translate-x-1/2">6p</span>
        </div>
      </div>

      <!-- 7 rows: Today on top -> 6 days ago -->
      <div class="space-y-0.5">
        <div
          v-for="day in stackedDays"
          :key="day.dateKey"
          role="button"
          tabindex="0"
          class="grid grid-cols-[44px_1fr] items-center gap-2 px-1.5 py-0.5 rounded-lg transition-colors cursor-pointer"
          :class="
            selectedDay === day.dateKey
              ? 'bg-gold-highlight/35 dark:bg-gold-dark/20'
              : 'hover:bg-pearl-mist/70 dark:hover:bg-cosmic-void/45'
          "
          :aria-label="`Filter to ${day.fullLabel} (${day.entries.length} entries)`"
          @click="handleDayClick(day.dateKey)"
          @keydown.enter.prevent="handleDayClick(day.dateKey)"
          @keydown.space.prevent="handleDayClick(day.dateKey)"
        >
          <span
            class="text-[11px] font-bold truncate"
            :class="
              day.isToday
                ? 'text-gold-light dark:text-gold-dark'
                : 'text-text-light-muted dark:text-text-dark-muted'
            "
          >
            {{ day.shortLabel }}
          </span>
          <TimelineStrip
            :entries="day.entries"
            :range-start="day.rangeStart"
            :range-end="day.rangeEnd"
            compact
            show-guides
            interactive
            :active-category="selectedCategory || null"
            :active-subcategory="selectedSubcategory || null"
            @select-entry="handleStripEntryClick"
          />
        </div>
      </div>
    </div>
  </section>
</template>
