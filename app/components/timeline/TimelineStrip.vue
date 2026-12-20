<script setup lang="ts">
import { useTimelinePosition } from "~/composables/useTimelinePosition";
import { useTimelineStyle } from "~/composables/useTimelineStyle";

export interface StripEntryData {
  id: string;
  type: string;
  name?: string | null;
  timestamp: string;
  durationSeconds?: number | null;
  category?: string | null;
  subcategory?: string | null;
  emoji?: string | null;
}

interface Props {
  entries: StripEntryData[];
  rangeStart: Date;
  rangeEnd: Date;
  /** Compact single-row mode used by the rolling 7-day stacked view */
  compact?: boolean;
  /** Show subtle 6a / 12p / 6p vertical guide hairlines */
  showGuides?: boolean;
  /** Highlight a specific entry icon (e.g. when selected on a day strip) */
  activeEntryId?: string | null;
  /** Highlight icons matching a selected category/subcategory filter */
  activeCategory?: string | null;
  activeSubcategory?: string | null;
  /** Make icons clickable buttons that emit select-entry */
  interactive?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  compact: false,
  showGuides: false,
  activeEntryId: null,
  activeCategory: null,
  activeSubcategory: null,
  interactive: false,
});

const emit = defineEmits<{
  "select-entry": [entry: StripEntryData];
}>();

const { timelineStyle, toggleTimelineStyle } = useTimelineStyle();

const entryById = computed(() => {
  const map = new Map<string, StripEntryData>();
  for (const e of props.entries) {
    map.set(e.id, e);
  }
  return map;
});

const timelineEntries = computed(() => {
  const { toTimelineEntry, applyJitter } = useTimelinePosition(
    props.rangeStart,
    props.rangeEnd,
  );
  const mapped = props.entries.map((entry) => toTimelineEntry(entry));
  return applyJitter(mapped);
});

const bars = computed(() => timelineEntries.value.filter((e) => !e.isDot));
const dots = computed(() => timelineEntries.value.filter((e) => e.isDot));

function formatTooltip(entryId: string, fallback: string): string {
  const raw = entryById.value.get(entryId);
  if (!raw) return fallback;
  const timeStr = new Date(raw.timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const mins = raw.durationSeconds ? Math.round(raw.durationSeconds / 60) : 0;
  const label = raw.name || fallback;
  return mins > 0 ? `${timeStr} · ${label} (${mins}m)` : `${timeStr} · ${label}`;
}

function isHighlighted(entryId: string): boolean {
  if (props.activeEntryId && props.activeEntryId === entryId) return true;
  if (!props.activeCategory && !props.activeSubcategory) return false;
  const raw = entryById.value.get(entryId);
  if (!raw) return false;
  if (props.activeSubcategory) {
    return (
      raw.category === props.activeCategory &&
      raw.subcategory === props.activeSubcategory
    );
  }
  return raw.category === props.activeCategory;
}

function handleIconClick(entryId: string) {
  if (!props.interactive) return;
  const raw = entryById.value.get(entryId);
  if (raw) {
    emit("select-entry", raw);
  }
}
</script>

<template>
  <div class="relative group" :class="compact ? 'my-0' : 'my-2'">
    <!-- Toggle button: hover-only devices (omitted in compact stacked mode).
         On touch screens an invisible (opacity-0) button still takes taps, and
         silently flipped every strip to minimal. Touch users switch style in
         Settings -> Timelines. -->
    <button
      v-if="!compact"
      type="button"
      class="absolute -right-1 -top-1 z-20 w-5 h-5 rounded-full bg-stone-100 dark:bg-stone-700 border border-stone-300 dark:border-stone-500 hidden [@media(hover:hover)]:flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[10px] leading-none"
      :title="
        timelineStyle === 'minimal'
          ? 'Switch to beautiful view'
          : 'Switch to minimal view'
      "
      :aria-label="
        timelineStyle === 'minimal'
          ? 'Switch to beautiful view'
          : 'Switch to minimal view'
      "
      @click.stop="toggleTimelineStyle()"
    >
      {{ timelineStyle === "minimal" ? "✨" : "—" }}
    </button>

    <!-- Minimal style (only in full day-feed mode) -->
    <div v-if="!compact && timelineStyle === 'minimal'" class="relative w-full h-3">
      <div
        class="absolute inset-0 rounded-full bg-stone-200 dark:bg-stone-600 opacity-40"
      />

      <div
        v-for="entry in bars"
        :key="entry.id"
        class="absolute top-0 h-full rounded-full"
        :style="{
          left: entry.positionPercent + '%',
          width: entry.widthPercent + '%',
          backgroundColor: entry.color,
          opacity: 0.7,
        }"
        :aria-label="entry.categoryLabel || entry.type"
      />

      <div
        v-for="entry in dots"
        :key="entry.id"
        class="absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full"
        :style="{
          left: entry.positionPercent + '%',
          backgroundColor: entry.color,
        }"
      />
    </div>

    <!-- Beautiful style (full or compact stacked) -->
    <div v-else class="relative w-full" :class="compact ? 'h-6' : 'h-8'">
      <!-- Subtle 6a / 12p / 6p circadian guide hairlines -->
      <div v-if="showGuides" class="absolute inset-0 pointer-events-none" aria-hidden="true">
        <span class="absolute top-0 bottom-0 left-[25%] w-px bg-text-light-muted/15 dark:bg-text-dark-muted/15" />
        <span class="absolute top-0 bottom-0 left-[50%] w-px bg-text-light-muted/15 dark:bg-text-dark-muted/15" />
        <span class="absolute top-0 bottom-0 left-[75%] w-px bg-text-light-muted/15 dark:bg-text-dark-muted/15" />
      </div>

      <!-- Baseline -->
      <div
        class="absolute top-1/2 -translate-y-1/2 left-0 right-0 rounded-full bg-text-light-muted/25 dark:bg-text-dark-muted/25"
        :class="compact ? 'h-0.5' : 'h-1'"
      />

      <!-- Timed entries: colored bar (z-10) -->
      <div
        v-for="entry in bars"
        :key="entry.id"
        class="absolute top-1/2 -translate-y-1/2 rounded-full z-10 pointer-events-none"
        :class="compact ? 'h-1.5' : 'h-2'"
        :style="{
          left: entry.positionPercent + '%',
          width: entry.widthPercent + '%',
          backgroundColor: entry.color,
          opacity: 0.65,
        }"
        :aria-label="entry.categoryLabel || entry.type"
      />

      <!-- Timed entries: emoji at start of interval (z-20, above bar) -->
      <component
        :is="interactive ? 'button' : 'span'"
        v-for="entry in bars"
        :key="'icon-' + entry.id"
        :type="interactive ? 'button' : undefined"
        class="absolute top-1/2 leading-none select-none z-20 transition-transform"
        :class="[
          compact ? 'text-sm' : 'text-lg',
          interactive ? 'cursor-pointer hover:scale-125 focus:outline-none focus:scale-125' : '',
          isHighlighted(entry.id)
            ? 'scale-125 z-30 drop-shadow-[0_0_6px_rgba(255,200,61,0.9)]'
            : 'drop-shadow-sm',
        ]"
        :style="{
          left: entry.positionPercent + entry.jitterXPct + '%',
          transform: `translateX(-50%) translateY(calc(-50% + ${compact ? Math.round(entry.jitterYPx * 0.6) : entry.jitterYPx}px))`,
        }"
        :title="formatTooltip(entry.id, entry.categoryLabel || entry.type)"
        :aria-label="formatTooltip(entry.id, entry.categoryLabel || entry.type)"
        @click.stop="handleIconClick(entry.id)"
      >
        {{ entry.emoji }}
      </component>

      <!-- Instant entries: emoji only (z-20) -->
      <component
        :is="interactive ? 'button' : 'span'"
        v-for="entry in dots"
        :key="entry.id"
        :type="interactive ? 'button' : undefined"
        class="absolute top-1/2 leading-none select-none z-20 transition-transform"
        :class="[
          compact ? 'text-sm' : 'text-lg',
          interactive ? 'cursor-pointer hover:scale-125 focus:outline-none focus:scale-125' : '',
          isHighlighted(entry.id)
            ? 'scale-125 z-30 drop-shadow-[0_0_6px_rgba(255,200,61,0.9)]'
            : 'drop-shadow-sm',
        ]"
        :style="{
          left: entry.positionPercent + entry.jitterXPct + '%',
          transform: `translateX(-50%) translateY(calc(-50% + ${compact ? Math.round(entry.jitterYPx * 0.6) : entry.jitterYPx}px))`,
        }"
        :title="formatTooltip(entry.id, entry.categoryLabel || entry.type)"
        :aria-label="formatTooltip(entry.id, entry.categoryLabel || entry.type)"
        @click.stop="handleIconClick(entry.id)"
      >
        {{ entry.emoji }}
      </component>
    </div>
  </div>
</template>
