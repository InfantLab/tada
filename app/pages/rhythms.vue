<script setup lang="ts">
/**
 * Rhythms page — v0.8 condensed visual language.
 *
 * Overview shows scannable rhythm strip cards with 14-day rolling pulse bars,
 * living seasonal states (In flow / Gentle nudge / Resting), and one-tap ▶
 * launch buttons. Dormant rhythms (14+ days quiet) tuck quietly into a
 * collapsible "Resting" drawer. All deep charts & heatmaps live one tap deeper.
 */

import type { EntryMode } from "~/components/EntryTypeToggle.vue";
import {
  useRhythms,
  type CreateRhythmInput,
  type RhythmSummary,
  type RhythmProgress,
} from "~/composables/useRhythms";
import { useToast } from "~/composables/useToast";
import {
  buildRhythmSnapshot,
  type RhythmSnapshot,
} from "~/utils/rhythmState";

definePageMeta({
  layout: "default",
});

const router = useRouter();
const { showToast } = useToast();

const {
  rhythms,
  loading,
  error,
  fetchRhythms,
  createRhythm,
  updateRhythm,
  deleteRhythm,
  fetchProgress,
} = useRhythms();

// Modal state
const showCreateModal = ref(false);
const editingRhythm = ref<RhythmSummary | null>(null);
const deletingRhythmId = ref<string | null>(null);

// Expanded drill-down panels (by rhythm ID) + lazy progress cache
const expandedPanels = ref<Set<string>>(new Set());
const progressData = ref<Map<string, RhythmProgress>>(new Map());
const loadingProgressIds = ref<Set<string>>(new Set());

// Resting drawer toggle (collapsed by default when active rhythms exist)
const showRestingDrawer = ref(false);

// Onboarding state — show intro when user has no rhythms
const showOnboarding = ref(false);
const onboardingDismissed = ref(false);

// Quick entry modal state (for adding entries from heatmap day popover)
const showQuickEntry = ref(false);
const quickEntryMode = ref<EntryMode>("timed");
const quickEntryTimestamp = ref("");

onMounted(async () => {
  try {
    await fetchRhythms();
    if (rhythms.value.length === 0) {
      showOnboarding.value = true;
    }
    // Backward-compat: if connected to a pre-v0.8 server without `recentDays`,
    // hydrate pulse strips from /progress so rhythms never falsely appear resting.
    const needsFallback = rhythms.value.filter((r) => !r.recentDays);
    if (needsFallback.length > 0) {
      await Promise.all(
        needsFallback.map(async (r) => {
          try {
            const prog = await fetchProgress(r.id);
            progressData.value.set(r.id, prog);
          } catch {
            // Non-fatal
          }
        }),
      );
    }
  } catch (err) {
    console.error("Failed to fetch rhythms:", err);
  }
});

// Unified living snapshots
const snapshots = computed<RhythmSnapshot[]>(() =>
  rhythms.value.map((r) => buildRhythmSnapshot(r, progressData.value.get(r.id))),
);

const activeSnapshots = computed<RhythmSnapshot[]>(() =>
  snapshots.value
    .filter((s) => s.season !== "resting")
    .sort((a, b) => {
      // In-flow first (by 7-day activity), then gentle nudges (most urgent first)
      if (a.season !== b.season) {
        return a.season === "in_flow" ? -1 : 1;
      }
      if (a.season === "nudge") return b.daysQuiet - a.daysQuiet;
      return (
        b.completedInLast7 - a.completedInLast7 ||
        b.completedInLast14 - a.completedInLast14
      );
    }),
);

const restingSnapshots = computed<RhythmSnapshot[]>(() =>
  snapshots.value
    .filter((s) => s.season === "resting")
    .sort((a, b) => a.daysQuiet - b.daysQuiet),
);

// Auto-open the resting drawer if all rhythms are currently resting
watch(
  () => [activeSnapshots.value.length, restingSnapshots.value.length],
  ([activeCount, restingCount]) => {
    if (activeCount === 0 && (restingCount ?? 0) > 0) {
      showRestingDrawer.value = true;
    }
  },
  { immediate: true },
);

async function seedDemoRhythms() {
  try {
    await $fetch<unknown>("/api/rhythms/seed-defaults", { method: "POST" });
    showOnboarding.value = false;
    onboardingDismissed.value = true;
    await fetchRhythms();
    showToast("Created 3 demo rhythms — you can delete them anytime", "success");
  } catch (err) {
    console.error("Failed to seed demos:", err);
    showToast("Failed to create demo rhythms", "error");
  }
}

function dismissOnboarding() {
  showOnboarding.value = false;
  onboardingDismissed.value = true;
}

async function togglePanel(rhythmId: string) {
  if (expandedPanels.value.has(rhythmId)) {
    expandedPanels.value.delete(rhythmId);
    return;
  }

  expandedPanels.value.add(rhythmId);
  if (!progressData.value.has(rhythmId)) {
    loadingProgressIds.value.add(rhythmId);
    try {
      const progress = await fetchProgress(rhythmId);
      progressData.value.set(rhythmId, progress);
    } catch (err) {
      console.error("Failed to fetch progress:", err);
    } finally {
      loadingProgressIds.value.delete(rhythmId);
    }
  }
}

function handleLaunch(path: string) {
  void router.push(path);
}

async function handleCreateRhythm(rhythmData: {
  name: string;
  matchCategory: string;
  matchType: string;
  durationThresholdSeconds?: number;
  countThreshold?: number;
  frequency: string;
}) {
  try {
    const createData: CreateRhythmInput = {
      ...rhythmData,
      goalType: rhythmData.matchType === "timed" ? "duration" : "count",
      goalValue:
        rhythmData.matchType === "timed"
          ? Math.floor((rhythmData.durationThresholdSeconds || 360) / 60)
          : rhythmData.countThreshold || 10,
      goalUnit: rhythmData.matchType === "timed" ? "minutes" : "reps",
    };

    await createRhythm(createData);
    showCreateModal.value = false;
    showToast("Rhythm created", "success");
  } catch (err) {
    console.error("Failed to create rhythm:", err);
    showToast("Failed to create rhythm. Please try again.", "error");
  }
}

async function handleUpdateRhythm(rhythmData: {
  id: string;
  name: string;
  durationThresholdSeconds: number;
  frequency: string;
}) {
  try {
    await updateRhythm(rhythmData.id, {
      name: rhythmData.name,
      durationThresholdSeconds: rhythmData.durationThresholdSeconds,
      frequency: rhythmData.frequency,
    });
    showCreateModal.value = false;
    editingRhythm.value = null;
    showToast("Rhythm updated", "success");
  } catch (err) {
    console.error("Failed to update rhythm:", err);
    showToast("Failed to update rhythm. Please try again.", "error");
  }
}

function openEditModal(rhythm: RhythmSummary) {
  editingRhythm.value = rhythm;
  showCreateModal.value = true;
}

function confirmDelete(rhythmId: string) {
  deletingRhythmId.value = rhythmId;
}

async function handleDelete() {
  if (!deletingRhythmId.value) return;
  try {
    await deleteRhythm(deletingRhythmId.value);
    expandedPanels.value.delete(deletingRhythmId.value);
    progressData.value.delete(deletingRhythmId.value);
    deletingRhythmId.value = null;
    showToast("Rhythm deleted", "success");
  } catch (err) {
    console.error("Failed to delete rhythm:", err);
    showToast("Failed to delete rhythm. Please try again.", "error");
  }
}

function handleOpenAddEntry(payload: { rhythmId: string; date: string }) {
  const rhythm = rhythms.value.find((r) => r.id === payload.rhythmId);
  const modeMap: Record<string, EntryMode> = {
    timed: "timed",
    tally: "tally",
    moment: "moment",
    tada: "tada",
  };
  quickEntryMode.value = modeMap[rhythm?.matchType || ""] || "timed";
  quickEntryTimestamp.value = `${payload.date}T12:00:00`;
  showQuickEntry.value = true;
}

async function handleQuickEntrySaved() {
  showQuickEntry.value = false;
  await fetchRhythms();
  for (const rhythmId of expandedPanels.value) {
    fetchProgress(rhythmId)
      .then((progress) => {
        progressData.value.set(rhythmId, progress);
      })
      .catch(() => {});
  }
}
</script>

<template>
  <div class="max-w-2xl mx-auto space-y-6">
    <!-- Lean v0.8 Page Header -->
    <div class="flex items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-text-light-primary dark:text-text-dark-primary">
          Rhythms
        </h1>
        <div class="flex items-center gap-2 text-xs text-text-light-muted dark:text-text-dark-muted">
          <span>Your living patterns · views only, never alter your data</span>
          <HelpLink search="rhythms" label="Help" />
        </div>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-full bg-gold-light dark:bg-gold-dark px-4 py-2 text-xs font-bold text-text-light-primary dark:text-cosmic-void shadow-sm hover:opacity-95 transition-opacity shrink-0"
        @click="showCreateModal = true"
      >
        <span>＋</span>
        <span>New Rhythm</span>
      </button>
    </div>

    <!-- Loading state -->
    <div v-if="loading && rhythms.length === 0" class="space-y-3">
      <div
        v-for="n in 3"
        :key="n"
        class="h-20 rounded-2xl bg-white/60 dark:bg-cosmic-indigo/60 animate-pulse"
      />
    </div>

    <!-- Error state -->
    <div
      v-else-if="error"
      class="rounded-2xl border border-red-500/25 bg-red-500/10 p-4 text-center"
    >
      <p class="text-sm text-red-600 dark:text-red-400">{{ error }}</p>
      <button
        type="button"
        class="mt-2 text-xs font-semibold text-red-500 underline hover:no-underline"
        @click="fetchRhythms"
      >
        Try again
      </button>
    </div>

    <!-- Empty state with onboarding -->
    <div v-else-if="rhythms.length === 0">
      <OnboardingRhythmsOnboarding
        v-if="showOnboarding && !onboardingDismissed"
        :visible="showOnboarding"
        @seed-demos="seedDemoRhythms"
        @dismiss="dismissOnboarding"
      />
      <div
        v-if="!showOnboarding || onboardingDismissed"
        class="py-12 px-6 text-center rounded-2xl bg-white/75 dark:bg-cosmic-indigo/75 border border-text-light-muted/15 dark:border-text-dark-muted/20"
      >
        <div class="mb-3 text-6xl">🌊</div>
        <h2 class="mb-2 text-lg font-bold text-text-light-primary dark:text-text-dark-primary">
          No rhythms yet
        </h2>
        <p class="mx-auto mb-5 max-w-sm text-sm text-text-light-muted dark:text-text-dark-muted">
          Rhythms notice your practices gently over time — tap any card to drill
          into your history or launch straight in.
        </p>
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-full bg-gold-light dark:bg-gold-dark px-5 py-2.5 text-sm font-bold text-text-light-primary dark:text-cosmic-void shadow-sm hover:opacity-95 transition-opacity"
          @click="showCreateModal = true"
        >
          <span>＋</span>
          <span>Create your first rhythm</span>
        </button>
      </div>
    </div>

    <!-- Living Rhythms -->
    <div v-else class="space-y-6">
      <!-- Active / In-flow & Gentle-nudge rhythms -->
      <section v-if="activeSnapshots.length > 0" class="space-y-2.5">
        <div class="flex items-center justify-between px-1">
          <span class="text-xs font-bold uppercase tracking-wider text-lotus-teal">
            Active · {{ activeSnapshots.length }}
          </span>
          <span class="text-[11px] text-text-light-muted dark:text-text-dark-muted">
            Last 14 days · tap any rhythm to inspect
          </span>
        </div>

        <RhythmsRhythmCard
          v-for="snap in activeSnapshots"
          :key="snap.rhythm.id"
          :snapshot="snap"
          :expanded="expandedPanels.has(snap.rhythm.id)"
          :progress="progressData.get(snap.rhythm.id)"
          :loading-progress="loadingProgressIds.has(snap.rhythm.id)"
          @toggle="togglePanel"
          @launch="handleLaunch"
          @edit="openEditModal"
          @delete="confirmDelete"
          @add-entry="handleOpenAddEntry"
        />
      </section>

      <!-- Resting Drawer (14+ days quiet) -->
      <section v-if="restingSnapshots.length > 0" class="space-y-2.5">
        <button
          type="button"
          class="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-pearl-mist/70 dark:bg-cosmic-void/60 border border-text-light-muted/15 dark:border-text-dark-muted/20 hover:border-gold-light/40 transition-colors text-left"
          @click="showRestingDrawer = !showRestingDrawer"
        >
          <div class="flex items-center gap-2">
            <span class="text-base">🌙</span>
            <span class="text-xs font-bold uppercase tracking-wider text-text-light-secondary dark:text-text-dark-secondary">
              Resting · {{ restingSnapshots.length }}
            </span>
            <span class="text-xs text-text-light-muted dark:text-text-dark-muted hidden sm:inline">
              — quiet for 14+ days, ready whenever you return
            </span>
          </div>
          <span class="text-xs font-semibold text-text-light-muted dark:text-text-dark-muted">
            {{ showRestingDrawer ? "Hide ▲" : "Show ▾" }}
          </span>
        </button>

        <div v-if="showRestingDrawer" class="space-y-2.5">
          <RhythmsRhythmCard
            v-for="snap in restingSnapshots"
            :key="snap.rhythm.id"
            :snapshot="snap"
            :expanded="expandedPanels.has(snap.rhythm.id)"
            :progress="progressData.get(snap.rhythm.id)"
            :loading-progress="loadingProgressIds.has(snap.rhythm.id)"
            @toggle="togglePanel"
            @launch="handleLaunch"
            @edit="openEditModal"
            @delete="confirmDelete"
            @add-entry="handleOpenAddEntry"
          />
        </div>
      </section>
    </div>

    <!-- Create/Edit Modal -->
    <RhythmCreateModal
      :is-open="showCreateModal"
      :edit-rhythm="editingRhythm"
      @close="
        showCreateModal = false;
        editingRhythm = null;
      "
      @save="handleCreateRhythm"
      @update="handleUpdateRhythm"
    />

    <!-- Delete Confirmation Modal -->
    <Teleport to="body">
      <div
        v-if="deletingRhythmId"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs"
        @click.self="deletingRhythmId = null"
      >
        <div
          class="mx-4 w-full max-w-sm rounded-2xl bg-white dark:bg-cosmic-indigo border border-text-light-muted/20 dark:border-text-dark-muted/25 p-6 shadow-xl"
        >
          <h3 class="text-lg font-bold text-text-light-primary dark:text-text-dark-primary">
            Delete Rhythm?
          </h3>
          <p class="mt-2 text-sm text-text-light-secondary dark:text-text-dark-secondary">
            This removes the rhythm view only. None of your logged entries are
            touched.
          </p>
          <div class="mt-6 flex justify-end gap-2.5">
            <button
              type="button"
              class="rounded-xl px-4 py-2 text-sm font-semibold text-text-light-secondary dark:text-text-dark-secondary hover:bg-pearl-mist dark:hover:bg-cosmic-void/60"
              @click="deletingRhythmId = null"
            >
              Cancel
            </button>
            <button
              type="button"
              class="rounded-xl bg-red-500 px-4 py-2 text-sm font-bold text-white hover:bg-red-600"
              @click="handleDelete"
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Quick Entry Modal (for adding entries from heatmap) -->
    <QuickEntryModal
      v-model:open="showQuickEntry"
      :initial-mode="quickEntryMode"
      :initial-timestamp="quickEntryTimestamp"
      @saved="handleQuickEntrySaved"
    />
  </div>
</template>
