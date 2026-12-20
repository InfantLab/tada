<script setup lang="ts">
import {
  useRhythms,
  type RhythmProgress,
} from "~/composables/useRhythms";
import {
  buildRhythmSnapshot,
  type RhythmSnapshot,
} from "~/utils/rhythmState";

const router = useRouter();
const { rhythms, loading, fetchRhythms, fetchProgress } = useRhythms();
const { refreshKey } = useTimelineRefresh();

const progressById = ref<Map<string, RhythmProgress>>(new Map());
const hasLoadedOnce = ref(false);

// Show up to 4 cards: gentle nudges (3-13d quiet) first, then in-flow by activity,
// then resting only to fill remaining slots if needed.
const visibleCards = computed<RhythmSnapshot[]>(() => {
  const rank: Record<RhythmSnapshot["season"], number> = {
    nudge: 0,
    in_flow: 1,
    resting: 2,
  };
  return rhythms.value
    .map((r) => buildRhythmSnapshot(r, progressById.value.get(r.id)))
    .sort((a, b) => {
      if (rank[a.season] !== rank[b.season]) {
        return rank[a.season] - rank[b.season];
      }
      if (a.season === "nudge") return b.daysQuiet - a.daysQuiet;
      return (
        b.completedInLast7 - a.completedInLast7 ||
        b.rhythm.currentChain - a.rhythm.currentChain
      );
    })
    .slice(0, 4);
});

const hasMoreRhythms = computed(() => rhythms.value.length > 4);

async function loadRhythms() {
  try {
    await fetchRhythms();
    hasLoadedOnce.value = true;
    // Backward-compat: if connected to a pre-v0.8 server that doesn't include
    // `recentDays` on GET /api/rhythms, hydrate from /progress automatically.
    const needsFallback = rhythms.value.filter((r) => !r.recentDays);
    if (needsFallback.length > 0) {
      await Promise.all(
        needsFallback.slice(0, 8).map(async (r) => {
          try {
            const prog = await fetchProgress(r.id);
            progressById.value.set(r.id, prog);
          } catch {
            // Non-fatal
          }
        }),
      );
    }
  } finally {
    hasLoadedOnce.value = true;
  }
}

function handleLaunch(path: string) {
  void router.push(path);
}

watch(refreshKey, () => {
  void loadRhythms();
});

onMounted(() => {
  void loadRhythms();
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
            card.season === 'nudge'
              ? 'bg-gradient-to-br from-gold-highlight/25 to-white/90 dark:from-gold-dark/15 dark:to-cosmic-indigo/95 border-gold-light/45 dark:border-gold-dark/45'
              : card.season === 'resting'
                ? 'bg-white/60 dark:bg-cosmic-indigo/60 border-text-light-muted/15 dark:border-text-dark-muted/20 opacity-85'
                : 'bg-white/85 dark:bg-cosmic-indigo/90 border-text-light-muted/15 dark:border-text-dark-muted/20'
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
                card.season === 'nudge'
                  ? 'bg-gold-light dark:bg-gold-dark text-text-light-primary dark:text-cosmic-void shadow-sm'
                  : 'bg-pearl-mist dark:bg-cosmic-indigo-light text-text-light-primary dark:text-text-dark-primary'
              "
              :title="card.launch.label"
              :aria-label="card.launch.label"
              @click="handleLaunch(card.launch.path)"
            >
              <svg class="w-3 h-3 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5v14l11-7z" />
              </svg>
            </button>
          </div>

          <!-- 7-day rolling graceful pulse bars -->
          <div class="grid grid-cols-7 gap-1" aria-hidden="true">
            <span
              v-for="day in card.pulse7"
              :key="day.date"
              class="h-1.5 rounded-full transition-colors"
              :class="
                day.isComplete
                  ? 'bg-lotus-teal'
                  : day.hasActivity
                    ? 'bg-lotus-teal/45'
                    : card.season === 'nudge'
                      ? 'bg-gold-light/30 dark:bg-gold-dark/30'
                      : 'bg-text-light-muted/20 dark:bg-text-dark-muted/20'
              "
            />
          </div>

          <!-- Calm seasonal state -->
          <div
            class="text-[11px] truncate"
            :class="
              card.season === 'nudge'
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
