<script setup lang="ts">
import {
  useRhythms,
  type RhythmProgress,
  type RhythmSummary,
} from "~/composables/useRhythms";
import { CATEGORY_DEFAULTS } from "~/utils/categoryDefaults";

const router = useRouter();
const { rhythms, loading, fetchRhythms, fetchProgress } = useRhythms();
const { refreshKey } = useTimelineRefresh();

const progressById = ref<Map<string, RhythmProgress>>(new Map());
const hasLoadedOnce = ref(false);

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Rolling last 7 date keys (oldest -> today)
const last7DateKeys = computed<string[]>(() => {
  const now = new Date();
  const keys: string[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - offset,
    );
    keys.push(toLocalDateKey(d));
  }
  return keys;
});

interface RhythmDeckCard {
  rhythm: RhythmSummary;
  emoji: string;
  dots: boolean[]; // 7 booleans matching last7DateKeys
  completedInLast7: number;
  daysQuiet: number;
  isQuiet: boolean;
  statusLine: string;
  launchPath: string;
  launchLabel: string;
}

function getRhythmEmoji(r: RhythmSummary): string {
  if (r.emoji) return r.emoji;
  if (r.matchCategory && CATEGORY_DEFAULTS[r.matchCategory]) {
    return CATEGORY_DEFAULTS[r.matchCategory]!.emoji;
  }
  return "✨";
}

function getLaunchTarget(r: RhythmSummary): { path: string; label: string } {
  if (r.matchType === "tally") {
    return { path: "/tally", label: `Count ${r.name}` };
  }
  if (r.matchType === "tada") {
    return { path: "/tada", label: `Celebrate ${r.name}` };
  }
  if (r.matchType === "moment") {
    return { path: "/moments", label: `Capture ${r.name}` };
  }
  const query = r.matchCategory
    ? `?category=${encodeURIComponent(r.matchCategory)}`
    : "";
  return { path: `/sessions${query}`, label: `Start ${r.name} session` };
}

function buildCard(r: RhythmSummary): RhythmDeckCard {
  const prog = progressById.value.get(r.id);
  const completedSet = new Set<string>();
  if (prog?.days) {
    for (const day of prog.days) {
      if (day.isComplete) {
        completedSet.add(day.date);
      }
    }
  }

  const dots = last7DateKeys.value.map((k) => completedSet.has(k));
  const completedInLast7 = dots.filter(Boolean).length;

  // Count consecutive quiet days counting backward from today (capped at 7)
  let daysQuiet = 0;
  for (let i = dots.length - 1; i >= 0; i--) {
    if (dots[i]) break;
    daysQuiet += 1;
  }

  // Gentle quiet nudge: 3+ days quiet once progress is loaded
  const isQuiet = Boolean(prog) && daysQuiet >= 3;

  let statusLine: string;
  if (!prog) {
    statusLine = `${r.journeyStageLabel} · ${r.daysCompleted}d this wk`;
  } else if (isQuiet) {
    statusLine = daysQuiet >= 7 ? "Quiet this week" : `${daysQuiet} days quiet`;
  } else {
    statusLine = `${r.journeyStageLabel} · ${completedInLast7} of 7`;
  }

  const target = getLaunchTarget(r);

  return {
    rhythm: r,
    emoji: getRhythmEmoji(r),
    dots,
    completedInLast7,
    daysQuiet,
    isQuiet,
    statusLine,
    launchPath: target.path,
    launchLabel: target.label,
  };
}

// Show up to 4 cards: quiet rhythms needing a gentle nudge first, then most active
const visibleCards = computed<RhythmDeckCard[]>(() => {
  const all = rhythms.value.map(buildCard);
  return all
    .sort((a, b) => {
      if (a.isQuiet !== b.isQuiet) return a.isQuiet ? -1 : 1;
      if (a.isQuiet && b.isQuiet) return b.daysQuiet - a.daysQuiet;
      return (
        b.completedInLast7 - a.completedInLast7 ||
        b.rhythm.currentChain - a.rhythm.currentChain
      );
    })
    .slice(0, 4);
});

const hasMoreRhythms = computed(() => rhythms.value.length > 4);

async function loadRhythmsAndProgress() {
  try {
    await fetchRhythms();
    hasLoadedOnce.value = true;
    // Fetch progress for up to 8 rhythms so sorting by quiet/active is accurate
    const toFetch = rhythms.value.slice(0, 8);
    await Promise.all(
      toFetch.map(async (r) => {
        try {
          const prog = await fetchProgress(r.id);
          progressById.value.set(r.id, prog);
        } catch {
          // Non-fatal: card still renders summary data
        }
      }),
    );
  } catch {
    hasLoadedOnce.value = true;
  }
}

function handleLaunch(path: string) {
  void router.push(path);
}

watch(refreshKey, () => {
  void loadRhythmsAndProgress();
});

onMounted(() => {
  void loadRhythmsAndProgress();
});
</script>

<template>
  <section aria-label="Active rhythms">
    <!-- Loading placeholder (only on very first load) -->
    <div
      v-if="loading && !hasLoadedOnce"
      class="h-[78px] rounded-2xl bg-white/50 dark:bg-cosmic-indigo/50 animate-pulse"
    />

    <!-- Empty state: gentle single-line invite -->
    <NuxtLink
      v-else-if="hasLoadedOnce && rhythms.length === 0"
      to="/rhythms"
      class="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white/70 dark:bg-cosmic-indigo/70 border border-dashed border-text-light-muted/30 dark:border-text-dark-muted/30 hover:border-gold-light dark:hover:border-gold-dark transition-colors"
    >
      <div class="flex items-center gap-2.5 min-w-0">
        <span class="text-lg">🌱</span>
        <span class="text-sm font-medium text-text-light-secondary dark:text-text-dark-secondary truncate">
          Start a rhythm to notice your practices gently
        </span>
      </div>
      <span class="text-xs font-semibold text-gold-light dark:text-gold-dark shrink-0">
        Explore →
      </span>
    </NuxtLink>

    <!-- Horizontal Actionable Rhythm Deck (top 4) -->
    <div v-else-if="visibleCards.length > 0">
      <div class="flex items-center justify-between px-1 mb-1.5">
        <span
          class="text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted"
        >
          Rhythms
        </span>
        <NuxtLink
          to="/rhythms"
          class="text-xs font-semibold text-gold-light dark:text-gold-dark hover:underline"
        >
          {{ hasMoreRhythms ? `All ${rhythms.length} rhythms →` : "All rhythms →" }}
        </NuxtLink>
      </div>

      <div
        class="flex gap-2 overflow-x-auto pb-1 scrollbar-hide snap-x sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:overflow-visible"
      >
        <div
          v-for="card in visibleCards"
          :key="card.rhythm.id"
          class="w-[164px] sm:w-auto shrink-0 snap-start rounded-2xl p-2.5 border transition-colors flex flex-col gap-1.5"
          :class="
            card.isQuiet
              ? 'bg-gradient-to-br from-gold-highlight/25 to-white/90 dark:from-gold-dark/15 dark:to-cosmic-indigo/95 border-gold-light/45 dark:border-gold-dark/45'
              : 'bg-white/80 dark:bg-cosmic-indigo/90 border-text-light-muted/15 dark:border-text-dark-muted/20'
          "
        >
          <!-- Top line: emoji + name + direct launch button -->
          <div class="flex items-center justify-between gap-1.5">
            <NuxtLink
              to="/rhythms"
              class="flex items-center gap-1.5 min-w-0 hover:opacity-80 transition-opacity"
            >
              <span class="text-lg leading-none shrink-0">{{ card.emoji }}</span>
              <span
                class="text-[13px] font-bold text-text-light-primary dark:text-text-dark-primary truncate"
              >
                {{ card.rhythm.name }}
              </span>
            </NuxtLink>

            <button
              type="button"
              class="w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-transform hover:scale-110"
              :class="
                card.isQuiet
                  ? 'bg-gold-light dark:bg-gold-dark text-text-light-primary dark:text-cosmic-void shadow-sm'
                  : 'bg-pearl-mist dark:bg-cosmic-indigo-light text-text-light-primary dark:text-text-dark-primary'
              "
              :title="card.launchLabel"
              :aria-label="card.launchLabel"
              @click="handleLaunch(card.launchPath)"
            >
              <svg class="w-3 h-3 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5v14l11-7z" />
              </svg>
            </button>
          </div>

          <!-- 7-day rolling graceful chain bars -->
          <div class="grid grid-cols-7 gap-1" aria-hidden="true">
            <span
              v-for="(done, idx) in card.dots"
              :key="idx"
              class="h-1.5 rounded-full transition-colors"
              :class="
                done
                  ? 'bg-lotus-teal'
                  : card.isQuiet
                    ? 'bg-gold-light/30 dark:bg-gold-dark/30'
                    : 'bg-text-light-muted/20 dark:bg-text-dark-muted/20'
              "
            />
          </div>

          <!-- Calm stage / quiet nudge -->
          <div
            class="text-[11px] truncate"
            :class="
              card.isQuiet
                ? 'font-semibold text-gold-light dark:text-gold-dark'
                : 'text-text-light-muted dark:text-text-dark-muted'
            "
          >
            {{ card.statusLine }}
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.scrollbar-hide {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
.scrollbar-hide::-webkit-scrollbar {
  display: none;
}
</style>
