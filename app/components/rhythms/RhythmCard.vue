<script setup lang="ts">
/**
 * RhythmCard — v0.8 condensed rhythm strip with one-tap-deeper archaeology.
 *
 * Collapsed: generous emoji tile, name, living seasonal status, 14-day rolling
 * pulse strip, and direct one-tap ▶ launch button.
 * Expanded: 28-day bar chart, year heatmap with clickable day popover + backfill,
 * graceful chain tabs, identity encouragement, and Edit / Delete controls.
 */

import type {
  RhythmProgress,
  RhythmSummary,
  TypedChain,
} from "~/composables/useRhythms";
import type { RhythmSnapshot } from "~/utils/rhythmState";
import {
  CHAIN_TYPE_ORDER,
  formatChainValue,
  type ChainType,
} from "~/utils/tierCalculator";

interface PopoverEntry {
  id: string;
  name: string;
  type: string;
  durationSeconds: number | null;
  emoji: string | null;
}

const props = defineProps<{
  snapshot: RhythmSnapshot;
  expanded: boolean;
  progress?: RhythmProgress;
  loadingProgress?: boolean;
}>();

const emit = defineEmits<{
  toggle: [rhythmId: string];
  launch: [path: string];
  edit: [rhythm: RhythmSummary];
  delete: [rhythmId: string];
  "add-entry": [payload: { rhythmId: string; date: string }];
}>();

const bestActiveChain = computed<TypedChain | null>(() => {
  if (!props.progress?.chains) return null;
  const active = props.progress.chains.filter((c) => c.current > 0);
  if (active.length === 0) return null;
  active.sort((a, b) => {
    const aIdx = CHAIN_TYPE_ORDER.indexOf(a.type as ChainType);
    const bIdx = CHAIN_TYPE_ORDER.indexOf(b.type as ChainType);
    return aIdx - bIdx;
  });
  return active[0] ?? null;
});

const dailyGaps = computed<string[]>(() => {
  const dailyChain = props.progress?.chains.find((c) => c.type === "daily");
  return dailyChain?.gaps ?? [];
});

// Day popover state for tapping heatmap cells
const dayPopover = ref<{
  date: string;
  hasActivity: boolean;
  entries: PopoverEntry[];
  loadingEntries: boolean;
} | null>(null);

async function handleDayClick(date: string, hasActivity: boolean) {
  if (dayPopover.value?.date === date) {
    dayPopover.value = null;
    return;
  }

  dayPopover.value = {
    date,
    hasActivity,
    entries: [],
    loadingEntries: hasActivity,
  };

  if (hasActivity) {
    try {
      const r = props.snapshot.rhythm;
      const params: Record<string, string> = { date };
      if (r.matchType) params["type"] = r.matchType;
      if (r.matchCategory) params["category"] = r.matchCategory;

      const result = await $fetch<{ data: PopoverEntry[] }>("/api/v1/entries", {
        params,
      });
      if (dayPopover.value?.date === date) {
        dayPopover.value.entries = result.data || [];
        dayPopover.value.loadingEntries = false;
      }
    } catch {
      if (dayPopover.value?.date === date) {
        dayPopover.value.loadingEntries = false;
      }
    }
  }
}

function formatEntryDuration(seconds: number | null): string {
  if (!seconds) return "";
  return `${Math.round(seconds / 60)} min`;
}

function formatPopoverDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function handleAddFromPopover(date: string) {
  dayPopover.value = null;
  emit("add-entry", { rhythmId: props.snapshot.rhythm.id, date });
}

function formatPulseTooltip(dateStr: string, isComplete: boolean, hasActivity: boolean): string {
  const d = new Date(`${dateStr}T12:00:00`);
  const label = d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  if (isComplete) return `${label} · Complete`;
  if (hasActivity) return `${label} · Logged`;
  return `${label} · Quiet`;
}
</script>

<template>
  <article
    class="rounded-2xl border transition-all overflow-hidden"
    :class="
      snapshot.season === 'nudge'
        ? 'bg-gradient-to-br from-gold-highlight/20 to-white/90 dark:from-gold-dark/12 dark:to-cosmic-indigo/92 border-gold-light/45 dark:border-gold-dark/45 shadow-sm'
        : snapshot.season === 'resting'
          ? 'bg-white/65 dark:bg-cosmic-indigo/55 border-text-light-muted/15 dark:border-text-dark-muted/15 opacity-90 hover:opacity-100'
          : 'bg-white/90 dark:bg-cosmic-indigo/90 border-text-light-muted/15 dark:border-text-dark-muted/20 shadow-sm'
    "
  >
    <!-- Condensed Strip Header -->
    <div class="flex items-center gap-3 p-3.5 sm:p-4">
      <!-- Clickable main body toggles drill-down -->
      <button
        type="button"
        :aria-expanded="expanded"
        :aria-controls="`rhythm-panel-${snapshot.rhythm.id}`"
        class="flex flex-1 min-w-0 items-center gap-3.5 text-left bg-transparent border-0 appearance-none cursor-pointer group"
        @click="emit('toggle', snapshot.rhythm.id)"
      >
        <!-- Generous Emoji Tile -->
        <div
          class="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border transition-transform group-hover:scale-105"
          :class="
            snapshot.season === 'nudge'
              ? 'bg-gold-highlight/30 dark:bg-gold-dark/15 border-gold-light/35 dark:border-gold-dark/35'
              : 'bg-pearl-base dark:bg-cosmic-void/70 border-text-light-muted/15 dark:border-text-dark-muted/20'
          "
        >
          <span class="text-3xl leading-none">{{ snapshot.emoji }}</span>
        </div>

        <!-- Name + seasonal status + 14-day pulse strip -->
        <div class="flex-1 min-w-0 space-y-1.5">
          <div class="flex items-center gap-2 flex-wrap">
            <h3
              class="font-bold text-sm sm:text-base text-text-light-primary dark:text-text-dark-primary truncate"
            >
              {{ snapshot.rhythm.name }}
            </h3>
            <span
              class="text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0"
              :class="
                snapshot.season === 'nudge'
                  ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 text-text-light-primary dark:text-gold-dark'
                  : snapshot.season === 'resting'
                    ? 'bg-pearl-mist dark:bg-cosmic-void/70 text-text-light-muted dark:text-text-dark-muted'
                    : 'bg-lotus-teal/15 text-lotus-teal'
              "
            >
              {{ snapshot.statusLine }}
            </span>
            <span
              v-if="snapshot.rhythm.currentChain > 0 && snapshot.season !== 'resting'"
              class="text-[11px] font-medium text-text-light-muted dark:text-text-dark-muted hidden sm:inline"
            >
              · 🔗 {{ formatChainValue(snapshot.rhythm.currentChain, snapshot.rhythm.chainUnit) }}
            </span>
          </div>

          <!-- 14-day rolling pulse strip (only shown cleanly for active/nudge, subtle for resting) -->
          <div class="flex items-center gap-2">
            <div
              class="grid grid-cols-14 gap-1 flex-1 max-w-[260px]"
              aria-label="Last 14 days pulse"
            >
              <span
                v-for="(day, idx) in snapshot.pulse14"
                :key="day.date"
                :title="formatPulseTooltip(day.date, day.isComplete, day.hasActivity)"
                class="h-2 rounded-full transition-colors"
                :class="[
                  day.isComplete
                    ? 'bg-lotus-teal'
                    : day.hasActivity
                      ? 'bg-lotus-teal/45'
                      : snapshot.season === 'nudge'
                        ? 'bg-gold-light/25 dark:bg-gold-dark/25'
                        : 'bg-text-light-muted/18 dark:bg-text-dark-muted/18',
                  idx === snapshot.pulse14.length - 1
                    ? 'ring-1 ring-offset-1 ring-gold-light/60 dark:ring-gold-dark/60 dark:ring-offset-cosmic-indigo'
                    : '',
                ]"
              />
            </div>

            <span
              class="text-[11px] text-text-light-muted dark:text-text-dark-muted shrink-0 hidden sm:inline"
            >
              {{ snapshot.targetLine }}
            </span>
          </div>
        </div>
      </button>

      <!-- Right controls: direct ▶ launch + expand chevron -->
      <div class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          class="w-9 h-9 rounded-full flex items-center justify-center transition-all hover:scale-105 shadow-xs"
          :class="
            snapshot.season === 'nudge'
              ? 'bg-gold-light dark:bg-gold-dark text-text-light-primary dark:text-cosmic-void'
              : 'bg-pearl-mist dark:bg-cosmic-void/80 text-text-light-primary dark:text-text-dark-primary hover:bg-gold-light/30 dark:hover:bg-gold-dark/25'
          "
          :title="snapshot.launch.label"
          :aria-label="snapshot.launch.label"
          @click.stop="emit('launch', snapshot.launch.path)"
        >
          <svg class="w-4 h-4 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        </button>

        <button
          type="button"
          class="p-1.5 rounded-xl text-text-light-muted dark:text-text-dark-muted hover:text-text-light-primary dark:hover:text-text-dark-primary transition-colors"
          :aria-label="expanded ? 'Collapse details' : 'Expand details'"
          @click.stop="emit('toggle', snapshot.rhythm.id)"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-5 w-5 transition-transform duration-150"
            :class="{ 'rotate-180': expanded }"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </button>
      </div>
    </div>

    <!-- One Tap Deeper: Full Archaeology Drawer -->
    <div
      v-if="expanded"
      :id="`rhythm-panel-${snapshot.rhythm.id}`"
      class="border-t border-text-light-muted/15 dark:border-text-dark-muted/20 bg-pearl-base/55 dark:bg-cosmic-void/45 p-4 space-y-5"
    >
      <template v-if="progress">
        <!-- Meta summary row -->
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/80 dark:bg-cosmic-indigo/80 border border-text-light-muted/15 dark:border-text-dark-muted/20 font-semibold text-text-light-secondary dark:text-text-dark-secondary"
            >
              {{ snapshot.rhythm.journeyStageEmoji }}
              {{ snapshot.rhythm.journeyStageLabel }}
            </span>
            <span
              v-if="bestActiveChain"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-lotus-teal/15 text-lotus-teal font-semibold"
            >
              🔗
              {{ formatChainValue(bestActiveChain.current, bestActiveChain.unit) }}
              {{ bestActiveChain.label }}
            </span>
            <span class="text-text-light-muted dark:text-text-dark-muted">
              Target: {{ snapshot.targetLine }}
            </span>
          </div>

          <button
            type="button"
            class="px-3 py-1 rounded-full font-bold bg-gold-light dark:bg-gold-dark text-text-light-primary dark:text-cosmic-void hover:opacity-95 transition-opacity"
            @click="emit('launch', snapshot.launch.path)"
          >
            ▶ {{ snapshot.launch.label }}
          </button>
        </div>

        <!-- 28-Day Bar Chart (moved here from overview) -->
        <div
          class="rounded-xl bg-white/85 dark:bg-cosmic-indigo/75 border border-text-light-muted/15 dark:border-text-dark-muted/20 p-3.5"
        >
          <RhythmBarChart
            :days="progress.days"
            :goal-type="snapshot.rhythm.matchType === 'timed' ? 'duration' : 'count'"
            :threshold-seconds="snapshot.rhythm.durationThresholdSeconds"
            :threshold-count="snapshot.rhythm.countThreshold"
          />
        </div>

        <!-- Year Heatmap + Interactive Day Popover -->
        <div
          class="rounded-xl bg-white/85 dark:bg-cosmic-indigo/75 border border-text-light-muted/15 dark:border-text-dark-muted/20 p-3.5 relative"
        >
          <RhythmYearTracker
            :days="progress.days"
            :goal-type="snapshot.rhythm.matchType === 'timed' ? 'duration' : 'count'"
            :threshold-seconds="snapshot.rhythm.durationThresholdSeconds"
            :threshold-count="snapshot.rhythm.countThreshold"
            @day-click="handleDayClick"
          />

          <Transition name="fade">
            <div
              v-if="dayPopover"
              class="mt-2.5 rounded-xl border border-text-light-muted/20 dark:border-text-dark-muted/25 bg-pearl-base dark:bg-cosmic-void/90 px-3 py-2.5 text-sm shadow-sm"
            >
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-2">
                  <span
                    class="inline-block h-2.5 w-2.5 rounded-sm"
                    :class="
                      dayPopover.hasActivity
                        ? 'bg-lotus-teal'
                        : 'bg-text-light-muted/40'
                    "
                  />
                  <span class="font-medium text-text-light-primary dark:text-text-dark-primary">
                    {{ formatPopoverDate(dayPopover.date) }}
                  </span>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    class="rounded-lg px-2.5 py-1 text-xs font-semibold text-gold-light dark:text-gold-dark hover:bg-gold-highlight/20"
                    @click="handleAddFromPopover(dayPopover.date)"
                  >
                    + Add entry
                  </button>
                  <button
                    type="button"
                    class="rounded-lg p-1 text-text-light-muted hover:text-text-light-primary dark:hover:text-text-dark-primary"
                    @click="dayPopover = null"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div
                v-if="dayPopover.hasActivity"
                class="mt-2 border-t border-text-light-muted/15 dark:border-text-dark-muted/20 pt-2"
              >
                <div
                  v-if="dayPopover.loadingEntries"
                  class="flex items-center gap-2 py-1 text-xs text-text-light-muted"
                >
                  <div class="h-3 w-3 animate-spin rounded-full border border-gold-dark border-t-transparent" />
                  Loading entries…
                </div>
                <div
                  v-else-if="dayPopover.entries.length === 0"
                  class="py-1 text-xs text-text-light-muted"
                >
                  No matching entries found
                </div>
                <div v-else class="space-y-1">
                  <NuxtLink
                    v-for="entry in dayPopover.entries"
                    :key="entry.id"
                    :to="`/entry/${entry.id}`"
                    class="flex items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-white/70 dark:hover:bg-cosmic-indigo/70"
                    @click="dayPopover = null"
                  >
                    <span v-if="entry.emoji" class="shrink-0">{{ entry.emoji }}</span>
                    <span class="min-w-0 flex-1 truncate text-text-light-primary dark:text-text-dark-primary">
                      {{ entry.name }}
                    </span>
                    <span
                      v-if="entry.durationSeconds"
                      class="shrink-0 text-text-light-muted"
                    >
                      {{ formatEntryDuration(entry.durationSeconds) }}
                    </span>
                  </NuxtLink>
                </div>
              </div>
              <div v-else class="mt-1 text-xs text-text-light-muted">
                No activity logged on this day
              </div>
            </div>
          </Transition>

          <div
            v-if="dailyGaps.length > 0"
            class="mt-2 text-xs text-text-light-muted dark:text-text-dark-muted"
          >
            <button
              type="button"
              class="hover:text-text-light-primary dark:hover:text-text-dark-primary transition-colors"
              @click="handleDayClick(dailyGaps[0]!, false)"
            >
              {{ dailyGaps.length === 1 ? "1 gap" : `${dailyGaps.length} gaps` }}
              in your daily chain — tap to inspect
            </button>
          </div>
        </div>

        <!-- Graceful Chain Tabs -->
        <RhythmChainTabs
          :days="progress.days"
          :chains="progress.chains"
          :goal-type="snapshot.rhythm.matchType === 'timed' ? 'duration' : 'count'"
          :threshold-seconds="snapshot.rhythm.durationThresholdSeconds"
          :threshold-count="snapshot.rhythm.countThreshold"
          :weekly-target-minutes="
            progress.primaryChainType === 'weekly_target'
              ? (progress.chainTargetMinutes ?? undefined)
              : undefined
          "
          :monthly-target-minutes="
            progress.primaryChainType === 'monthly_target'
              ? (progress.chainTargetMinutes ?? undefined)
              : undefined
          "
          :nudge-message="progress.currentWeek.nudgeMessage"
        />

        <!-- Encouragement & Lifetime Totals -->
        <RhythmEncouragement
          :encouragement="progress.encouragement"
          :journey-stage="progress.journeyStage"
          :totals="progress.totals"
          :match-type="snapshot.rhythm.matchType"
        />

        <!-- Edit / Delete Footer -->
        <div
          class="flex items-center justify-end gap-2 pt-3 border-t border-text-light-muted/15 dark:border-text-dark-muted/20"
        >
          <button
            type="button"
            class="px-4 py-2 rounded-xl text-xs font-semibold text-text-light-secondary dark:text-text-dark-secondary hover:bg-white/80 dark:hover:bg-cosmic-indigo/80 transition-colors"
            @click.stop="emit('edit', snapshot.rhythm)"
          >
            Edit
          </button>
          <button
            type="button"
            class="px-4 py-2 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
            @click.stop="emit('delete', snapshot.rhythm.id)"
          >
            Delete
          </button>
        </div>
      </template>

      <div v-else class="flex items-center justify-center py-6">
        <div
          class="h-6 w-6 animate-spin rounded-full border-2 border-gold-dark border-t-transparent"
        />
      </div>
    </div>
  </article>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
