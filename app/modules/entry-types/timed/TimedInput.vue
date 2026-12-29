<script setup lang="ts">
/**
 * TimedInput — Core input component for the timed entry type module.
 *
 * Full timer application: fixed/unlimited modes, interval bells,
 * warm-up, session recovery, voice reflection, post-session capture.
 */
import {
  CATEGORY_DEFAULTS,
  getSubcategoriesForCategory,
  getSubcategoryEmoji,
  getTimedCategories,
} from "~/utils/categoryDefaults";
import { isValidUrl, type LinkMetadata } from "~/utils/linkPreview";
import { ringBell, unlockBells } from "~/utils/bellPlayer";
import { bellName, parseBell } from "~/utils/bells";
import { describeSession, sessionActivities } from "~/utils/presetSummary";
import type { ExtractedTada } from "~/types/extraction";
import type { TimerPreset } from "~/server/db/schema";
import type { EntryInput } from "~/utils/entrySchemas";

// Use unified entry engine composable
const { createEntry, createTadaEntry, isLoading: isSaving } = useEntryEngine();
const route = useRoute();
const { success: showSuccess, error: showError } = useToast();

// Session recovery for interrupted timed entries
const {
  recoveredDraft,
  showRecoveryModal,
  recoveredDisplayTime,
  recoveredLiveDisplayTime,
  recoveredStartTimeLabel,
  recoveredEndTimeLabel,
  recoveredDescription,
  estimateLiveElapsed,
  persistDraft,
  updateDraft,
  clearDraft,
  checkForRecovery,
  startPeriodicUpdates,
  stopPeriodicUpdates,
  setupVisibilityHandler,
  teardownVisibilityHandler,
} = useSessionRecovery();

// Silent resume banner state (shown when a recent backgrounded session resumes automatically)
const showSilentResumeBanner = ref(false);
const silentResumeStartLabel = ref("");

// Service-worker-scheduled bells (Phase 1.1) — fire when phone is locked or
// page is backgrounded and the page's own setInterval has been suspended.
const notifications = useSessionNotifications();
const sessionId = ref<string>("");

// Timer state
const timerMode = ref<"fixed" | "unlimited">("unlimited");
const targetMinutes = ref(10); // Fallback duration in minutes
const elapsedSeconds = ref(0);
const isRunning = ref(false);
const isPaused = ref(false);
const timerInterval = ref<ReturnType<typeof setInterval> | null>(null);
const isWarmingUp = ref(false);
const warmUpSeconds = ref<number>(10);

// Time tracking for accurate background timing
const sessionStartTime = ref<number | null>(null); // Date.now() when session started
const pausedElapsed = ref(0); // Accumulated elapsed time when paused
// Wall-clock moment the session began. Unlike sessionStartTime (an elapsed
// anchor that resets on every resume), this never moves, so the saved entry
// sits on the timeline where the session started, not where it ended.
const sessionWallStart = ref<number | null>(null);

// Interval configuration - unified for both modes
interface TimerInterval {
  durationMinutes: number;
  repeats: number; // 0 = forever
  bellSound: string; // see utils/bells: "gong" or "gong_x3"
  activity?: string; // subcategory slug, when a block differs from the session
  customDuration: string; // for custom input
}

const intervals = ref<TimerInterval[]>([
  { durationMinutes: 10, repeats: 0, bellSound: "bell", customDuration: "" },
]);

// Legacy compat
const fixedIntervals = computed(() => {
  // Build the full sequence of intervals in seconds
  const result: number[] = [];
  for (const int of intervals.value) {
    const durationSec = int.durationMinutes * 60;
    if (int.repeats === 0) {
      // "Forever" - for fixed mode, we just use one occurrence
      // For unlimited, this drives the milestone interval
      result.push(durationSec);
    } else {
      for (let i = 0; i < int.repeats; i++) {
        result.push(durationSec);
      }
    }
  }
  return result;
});

const nextIntervalIndex = ref(0); // index in cumulative targets
const isOvertime = ref(false);
const overtimeSeconds = ref(0);
const showSaveOptionsModal = ref(false);
const ringsCount = ref(0);

// Track interval completion for smooth circle animation
const lastCompletedIntervalIndex = ref(-1);
const isTransitioningInterval = ref(false);

// Milestone interval for unlimited mode (derived from first interval)
const milestoneInterval = computed(() => {
  if (intervals.value.length > 0 && intervals.value[0]) {
    return intervals.value[0].durationMinutes;
  }
  return 10;
});

// Category hierarchy - parent category and subcategory
const selectedCategory = ref("mindfulness");
const selectedSubcategory = ref("sitting");

// Practice URL - optional link to what you're practicing
const practiceUrl = ref("");
const practiceTitle = ref(""); // Auto-extracted or user-provided title
const practiceMetadata = ref<LinkMetadata | null>(null);
const isFetchingLinkPreview = ref(false);

// Debounced fetch for practice URL metadata
let practiceUrlDebounceTimer: ReturnType<typeof setTimeout> | null = null;

watch(practiceUrl, (newUrl) => {
  // Clear previous timer
  if (practiceUrlDebounceTimer) {
    clearTimeout(practiceUrlDebounceTimer);
  }

  // Reset metadata if URL is cleared
  if (!newUrl.trim()) {
    practiceMetadata.value = null;
    return;
  }

  // Debounce the fetch (wait 500ms after user stops typing)
  practiceUrlDebounceTimer = setTimeout(async () => {
    if (!isValidUrl(newUrl)) return;

    isFetchingLinkPreview.value = true;
    try {
      const metadata = await $fetch<LinkMetadata>("/api/link-preview", {
        query: { url: newUrl },
      });
      practiceMetadata.value = metadata;

      // Auto-fill title if not already set by user
      if (metadata.title && !practiceTitle.value) {
        practiceTitle.value = metadata.title;
      }
    } catch (error) {
      console.error("Failed to fetch link preview:", error);
      practiceMetadata.value = null;
    } finally {
      isFetchingLinkPreview.value = false;
    }
  }, 500);
});

// User preferences for filtering categories and custom emojis
const {
  loadPreferences,
  isCategoryVisible,
  preferences: _preferences,
} = usePreferences();

// Load preferences on mount
onMounted(() => {
  loadPreferences();
});

// Preset state (managed directly for PresetDock + PresetSettingsDrawer)
const presets = ref<TimerPreset[]>([]);
const isLoadingPresets = ref(true);
const selectedPresetId = ref<string | null>(null);
const selectedPresetName = ref<string | null>(null);
const isApplyingPreset = ref(false);
const presetDirty = ref(false);
const isUpdatingPreset = ref(false);
const showSavePresetModal = ref(false);
const newPresetName = ref("");
const isSavingPreset = ref(false);

const startBell = ref("bell");
const milestoneFired = ref<Set<number>>(new Set()); // Track which milestones have fired
const showSettings = ref(false);
const wakeLock = ref<WakeLockSentinel | null>(null);
const noIntervalBells = ref(false); // Unlimited timer with no interval bells
const warmUpCountdown = ref(0); // For displaying countdown during warm-up

// Post-session capture (global settings from localStorage)
const captureMood = ref(false);
const captureReflection = ref(false);
const showPostSessionModal = ref(false);
const sessionMood = ref<number | null>(null);
const sessionReflection = ref("");
const pendingIncludeOvertime = ref(true);

// Voice recording for reflection
const showVoiceRecorder = ref(false);
const voiceTranscription = ref<string | null>(null);
const isTranscribing = ref(false);
// Voice-extracted data for timer sessions
const extractedQualityRating = ref<number | null>(null);
const extractedBonusTadas = ref<ExtractedTada[]>([]);
const showBonusTadasPanel = ref(false);
const timerLiveTranscriptionText = ref("");

// Handle live transcription during recording
function handleVoiceLiveTranscription(text: string) {
  timerLiveTranscriptionText.value = text;
}

function handleVoiceError(message: string) {
  console.error("Voice recording error:", message);
  showVoiceRecorder.value = false;
}

// Handle voice reflection completion
function handleReflectionVoiceComplete(
  _blob: Blob,
  _duration: number,
  transcription: string,
) {
  console.log("[Sessions] Voice reflection complete:", transcription);
  if (transcription.trim()) {
    sessionReflection.value = transcription.trim();
  }
  showVoiceRecorder.value = false;
}

// Toggle selection of a bonus tada
function toggleBonusTada(tadaId: string) {
  const tada = extractedBonusTadas.value.find((t) => t.id === tadaId);
  if (tada) {
    tada.selected = !tada.selected;
  }
}

// Dismiss bonus tadas panel
function dismissBonusTadas() {
  showBonusTadasPanel.value = false;
}

// Derive subcategory options from selected category
const subcategoryOptions = computed(() => {
  return getSubcategoriesForCategory(selectedCategory.value).map((s) => ({
    value: s.slug,
    label: s.label,
    icon: s.emoji,
  }));
});

// Get current emoji for display
// Before starting, the whole sequence (🧘🚶🧘). While running, what to do now.
const currentEmojis = computed(() => {
  const emojiFor = (activity: string) =>
    getSubcategoryEmoji(selectedCategory.value, activity);
  if (isRunning.value && timerMode.value === "fixed") {
    return [emojiFor(currentBlock.value?.activity || selectedSubcategory.value)];
  }
  return sessionActivities(intervals.value, selectedSubcategory.value).map(emojiFor);
});
const currentEmoji = computed(() => currentEmojis.value.join(""));

// The block in progress, or the last one once the planned time is up
const currentBlock = computed(() => {
  let end = 0;
  for (const block of intervals.value) {
    end += Math.max(1, block.repeats);
    if (nextIntervalIndex.value < end) return block;
  }
  return intervals.value[intervals.value.length - 1];
});

// Get current preset name for headline display
const currentPresetName = computed(() => {
  if (selectedPresetName.value) {
    return selectedPresetName.value;
  }
  // Default: use subcategory label
  const subcat = subcategoryOptions.value.find(
    (s) => s.value === selectedSubcategory.value,
  );
  return subcat?.label || "Timer";
});

// Get current preset description for headline display
const currentPresetDescription = computed(() => {
  const catOption = categoryOptions.value.find(
    (c) => c.value === selectedCategory.value,
  );
  const catLabel = catOption?.label || selectedCategory.value;

  const timing = describeSession(
    intervals.value.map((int) => ({
      minutes: int.durationMinutes,
      repeats: int.repeats,
      sound: noIntervalBells.value ? "silence" : int.bellSound,
    })),
    timerMode.value === "fixed" ? targetMinutes.value * 60 : null,
  );
  return `${catLabel} · ${timing}`;
});

// Category options for parent category selection
const categoryOptions = computed(() => {
  // Only show categories that make sense for timed activities
  const timedCategories = getTimedCategories();
  // Filter out hidden categories
  const visibleCategories = timedCategories.filter((slug) =>
    isCategoryVisible(slug),
  );
  return visibleCategories.map((slug) => {
    const category = CATEGORY_DEFAULTS[slug]!;
    return {
      value: slug,
      label: category.label,
      icon: category.emoji,
      color: category.color,
    };
  });
});

// When category changes via user action, reset subcategory to first option
// (Skipped while applying a preset or recovery draft so subcategory is preserved)
watch(selectedCategory, (newCategory) => {
  if (isApplyingPreset.value) return;
  // Block activities belong to the old category
  intervals.value = intervals.value.map((int) => ({ ...int, activity: undefined }));
  const subs = getSubcategoriesForCategory(newCategory);
  if (subs.length > 0 && subs[0]) {
    selectedSubcategory.value = subs[0].slug;
  } else {
    selectedSubcategory.value = newCategory;
  }
  presetDirty.value = true;
});

watch(
  [selectedSubcategory, startBell, warmUpSeconds, noIntervalBells, practiceUrl],
  () => {
    if (!isApplyingPreset.value) presetDirty.value = true;
  },
);

watch([captureMood, captureReflection], () => {
  if (typeof localStorage === "undefined") return;
  try {
    const saved = JSON.parse(localStorage.getItem("tada-settings") || "{}");
    saved.captureMood = captureMood.value;
    saved.captureReflection = captureReflection.value;
    localStorage.setItem("tada-settings", JSON.stringify(saved));
  } catch {
    // Ignore storage errors
  }
});

// Exact SVG ring circumference for r = 45 (2 * π * 45)
const RING_CIRCUMFERENCE = 2 * Math.PI * 45;
const isSweepingEmpty = ref(false);
let sweepTimer: ReturnType<typeof setTimeout> | null = null;

function clearRingSweep() {
  if (sweepTimer) {
    clearTimeout(sweepTimer);
    sweepTimer = null;
  }
  isSweepingEmpty.value = false;
}

// Visual bell track pills displayed directly beneath the timer ring
const bellTrackNodes = computed<Array<{ label: string; accent: boolean }>>(() => {
  const bellEmoji: Record<string, string> = {
    bell: "🔔",
    chime: "🎐",
    gong: "🪘",
    gong2: "🥁",
    inkin: "🛎️",
    cymbal: "✨",
    silence: "🔕",
  };
  const iconFor = (s: string) => {
    const { sound, strikes } = parseBell(s);
    return `${bellEmoji[sound] ?? "🔔"}${strikes > 1 ? `×${strikes}` : ""}`;
  };
  const hasActivities = intervals.value.some((int) => int.activity);
  const nodes: Array<{ label: string; accent: boolean }> = [];

  if (warmUpSeconds.value > 0) {
    nodes.push({ label: `⏳ ${warmUpSeconds.value}s`, accent: false });
  }
  if (startBell.value !== "silence") {
    nodes.push({ label: iconFor(startBell.value), accent: false });
  }

  if (noIntervalBells.value) {
    nodes.push({ label: "🔕 Silent", accent: true });
    if (timerMode.value === "unlimited") {
      nodes.push({ label: "∞", accent: false });
    }
    return nodes;
  }

  if (timerMode.value === "unlimited") {
    const first = intervals.value[0];
    const mins = first?.durationMinutes ?? 10;
    const icon = iconFor(first?.bellSound ?? "bell");
    nodes.push({ label: `${icon} every ${mins}m`, accent: true });
    nodes.push({ label: "∞", accent: false });
  } else {
    intervals.value.forEach((int, idx) => {
      const repStr = int.repeats > 1 ? ` ×${int.repeats}` : "";
      nodes.push({
        label: `${hasActivities ? `${getSubcategoryEmoji(selectedCategory.value, int.activity || selectedSubcategory.value)} ` : ""}${int.durationMinutes}m${repStr} ${iconFor(int.bellSound)}`,
        accent: idx === intervals.value.length - 1,
      });
    });
  }
  return nodes;
});

// Auto-determine timer mode from intervals:
// - If any interval has repeats=0 (Forever) → unlimited
// - Otherwise → fixed
watch(
  intervals,
  (newIntervals) => {
    const hasForeverInterval = newIntervals.some((int) => int.repeats === 0);
    timerMode.value = hasForeverInterval ? "unlimited" : "fixed";
  },
  { deep: true },
);

// When preset is cleared, reset the preset name
watch(selectedPresetId, (newId) => {
  if (!newId) {
    selectedPresetName.value = null;
  }
});
// Load settings, presets, query-launched category, and check recovery on mount
onMounted(async () => {
  await nextTick();

  let lastPresetId: string | null = null;
  try {
    const saved = localStorage.getItem("tada-settings");
    if (saved) {
      const settings = JSON.parse(saved);
      if (typeof settings.captureMood === "boolean") {
        captureMood.value = settings.captureMood;
      }
      if (typeof settings.captureReflection === "boolean") {
        captureReflection.value = settings.captureReflection;
      }
      if (typeof settings.lastPresetId === "string") {
        lastPresetId = settings.lastPresetId;
      }
    }
  } catch (error) {
    console.error("Failed to load timer settings:", error);
  }

  // Fetch presets once for the responsive PresetDock
  isLoadingPresets.value = true;
  try {
    const response = await $fetch<TimerPreset[]>("/api/presets");
    presets.value = Array.isArray(response) ? response : [];
  } catch (err) {
    console.error("Failed to load presets:", err);
    presets.value = [];
  } finally {
    isLoadingPresets.value = false;
  }

  // If launched from Home RhythmDeck (?category=...), match a preset in that category first
  const queryCategory =
    typeof route.query["category"] === "string" ? route.query["category"] : "";
  if (queryCategory) {
    const matchedPreset = presets.value.find((p) => p.category === queryCategory);
    if (matchedPreset) {
      handlePresetSelect(matchedPreset);
    } else if (CATEGORY_DEFAULTS[queryCategory]) {
      isApplyingPreset.value = true;
      selectedPresetId.value = null;
      selectedPresetName.value = null;
      selectedCategory.value = queryCategory;
      const firstSub = getSubcategoriesForCategory(queryCategory)[0];
      selectedSubcategory.value = firstSub?.slug ?? queryCategory;
      await nextTick();
      isApplyingPreset.value = false;
      presetDirty.value = false;
    }
  } else if (lastPresetId) {
    const lastPreset = presets.value.find((p) => p.id === lastPresetId);
    if (lastPreset) {
      handlePresetSelect(lastPreset);
    }
  } else if (presets.value[0]) {
    handlePresetSelect(presets.value[0]);
  }

  // Check for interrupted session draft (silent resume vs ambiguous sheet)
  const recovery = checkForRecovery();
  if (recovery === "silent") {
    handleRecoveryResume(true);
  }
});

// Computed display values
const displayTime = computed(() => {
  const mins = Math.floor(elapsedSeconds.value / 60);
  const secs = elapsedSeconds.value % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
});

const overtimeDisplay = computed(() => {
  const mins = Math.floor(overtimeSeconds.value / 60);
  const secs = overtimeSeconds.value % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
});

// Format seconds to MM:SS
function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

// Progress within current interval (0-100%), resets cleanly each lap
const intervalProgress = computed(() => {
  if (timerMode.value === "fixed") {
    const intrvls =
      fixedIntervals.value.length > 0
        ? fixedIntervals.value
        : [targetMinutes.value * 60];

    // During overtime, loop cleanly using the final interval's duration
    // (avoiding currentTarget - prevTarget === 0 which previously produced Infinity/NaN -> 100%)
    if (isOvertime.value) {
      const lastIntervalLen = Math.max(1, intrvls[intrvls.length - 1] ?? 60);
      return (
        ((Math.max(0, overtimeSeconds.value) % lastIntervalLen) /
          lastIntervalLen) *
        100
      );
    }

    const cumulative = buildCumulativeTargets(intrvls);
    const prevTarget =
      nextIntervalIndex.value > 0
        ? (cumulative[nextIntervalIndex.value - 1] ?? 0)
        : 0;
    const currentTarget =
      cumulative[nextIntervalIndex.value] ??
      cumulative[cumulative.length - 1] ??
      0;
    const intervalLength = Math.max(1, currentTarget - prevTarget);
    const elapsedInInterval = Math.max(0, elapsedSeconds.value - prevTarget);

    return Math.min(100, (elapsedInInterval / intervalLength) * 100);
  }

  // Unlimited: progress within current celebration interval
  const intervalSecs = Math.max(1, milestoneInterval.value * 60);
  const elapsedInInterval = Math.max(0, elapsedSeconds.value) % intervalSecs;
  return (elapsedInInterval / intervalSecs) * 100;
});

// Monotonic lap counter across unlimited, fixed intervals, and overtime.
// Drives a clean clockwise empty-circle sweep on every circuit completion
// instead of rewinding anticlockwise.
const currentLap = computed(() => {
  if (timerMode.value === "fixed") {
    const intrvls =
      fixedIntervals.value.length > 0
        ? fixedIntervals.value
        : [targetMinutes.value * 60];
    if (isOvertime.value) {
      const lastLen = Math.max(1, intrvls[intrvls.length - 1] ?? 60);
      return intrvls.length + Math.floor(overtimeSeconds.value / lastLen);
    }
    return nextIntervalIndex.value;
  }
  const intervalSecs = Math.max(1, milestoneInterval.value * 60);
  return Math.floor(elapsedSeconds.value / intervalSecs);
});

watch(currentLap, (next, prev) => {
  if (isRunning.value && next > prev) {
    clearRingSweep();
    isSweepingEmpty.value = true;
    sweepTimer = setTimeout(() => {
      isSweepingEmpty.value = false;
      sweepTimer = null;
    }, 550);
  }
});

const _isComplete = computed(() => {
  if (timerMode.value !== "fixed") return false;
  const totalTarget = fixedIntervals.value.reduce((a, b) => a + b, 0);
  return elapsedSeconds.value >= totalTarget;
});

// Milestone-based bell trigger for count-up mode
function checkMilestones() {
  if (timerMode.value !== "unlimited") return;
  const currentMinutes = Math.floor(elapsedSeconds.value / 60);
  const interval = milestoneInterval.value;

  // Find all milestones we should have hit
  const lastMilestone = Math.floor(currentMinutes / interval) * interval;

  // Count missed milestones and play ONE bell if any were missed (handles backgrounded tabs)
  let missedCount = 0;
  for (let m = interval; m <= lastMilestone; m += interval) {
    if (!milestoneFired.value.has(m)) {
      milestoneFired.value.add(m);
      ringsCount.value += 1;
      missedCount += 1;
    }
  }
  // Play single bell for all missed milestones (avoid cacophony)
  if (missedCount > 0) {
    playBell("interval", 0);
  }
}

function buildCumulativeTargets(intervals: number[]): number[] {
  const result: number[] = [];
  let sum = 0;
  for (const s of intervals) {
    sum += s;
    result.push(sum);
  }
  return result;
}

// Track previous elapsed for milestone/interval boundary detection
let _lastCheckedElapsed = 0;

// Shared timer tick — updates elapsed time, checks milestones/intervals
function timerTick() {
  const now = Date.now();
  const newElapsed =
    Math.floor((now - sessionStartTime.value!) / 1000) + pausedElapsed.value;
  elapsedSeconds.value = newElapsed;

  // Check for milestones in count-up mode
  if (timerMode.value === "unlimited") {
    checkMilestones();
  }

  // Fixed mode interval boundaries and overtime
  if (timerMode.value === "fixed") {
    const intrvls =
      fixedIntervals.value.length > 0
        ? fixedIntervals.value
        : [targetMinutes.value * 60];
    const cumulative = buildCumulativeTargets(intrvls);

    // Handle potentially jumping past multiple intervals (backgrounded tab)
    if (!isOvertime.value && nextIntervalIndex.value < cumulative.length) {
      let crossedCount = 0;
      let lastCrossedIndex = nextIntervalIndex.value;
      while (lastCrossedIndex < cumulative.length) {
        const target = cumulative[lastCrossedIndex] ?? 0;
        if (elapsedSeconds.value >= target) {
          ringsCount.value += 1;
          crossedCount += 1;
          lastCrossedIndex += 1;
        } else {
          break;
        }
      }
      if (crossedCount > 0) {
        playBell("interval", lastCrossedIndex - 1);

        // Mark transition for smooth circle animation
        if (lastCrossedIndex < cumulative.length) {
          isTransitioningInterval.value = true;
          setTimeout(() => {
            isTransitioningInterval.value = false;
          }, 1000);
        }

        nextIntervalIndex.value = lastCrossedIndex;
      }
      if (nextIntervalIndex.value >= cumulative.length) {
        isOvertime.value = true;
      }
    }

    if (isOvertime.value) {
      const totalTarget = cumulative[cumulative.length - 1] || 0;
      overtimeSeconds.value = Math.max(0, elapsedSeconds.value - totalTarget);
    }
  }
}

// --- Service-worker bell scheduling (Phase 1.1) ---

const BELL_HORIZON_MS = 2 * 60 * 60 * 1000; // schedule up to 2h ahead

function newSessionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function bellSoundForFixedIndex(idx: number): string {
  let count = 0;
  for (const int of intervals.value) {
    const reps = int.repeats === 0 ? 1 : int.repeats;
    if (idx < count + reps) return int.bellSound || "bell";
    count += reps;
  }
  return intervals.value[0]?.bellSound || "bell";
}

function bellSoundUrl(name: string): string {
  if (!name || name === "silence") return "";
  return `/sounds/${name}.mp3`;
}

type ScheduledBell = {
  atMs: number;
  kind: "start" | "interval" | "completion";
  soundUrl: string;
  label: string;
};

function computeBellSchedule(): ScheduledBell[] {
  if (sessionStartTime.value == null) return [];
  // virtualStart = the timestamp that elapsedSeconds counts from, accounting
  // for any pause/resume cycles where sessionStartTime got reset.
  const virtualStartMs =
    sessionStartTime.value - pausedElapsed.value * 1000;
  const horizonAt = Date.now() + BELL_HORIZON_MS;
  const bells: ScheduledBell[] = [];

  if (timerMode.value === "fixed") {
    const intrvls =
      fixedIntervals.value.length > 0
        ? fixedIntervals.value
        : [targetMinutes.value * 60];
    let acc = 0;
    for (let i = 0; i < intrvls.length; i++) {
      acc += intrvls[i] ?? 0;
      const atMs = virtualStartMs + acc * 1000;
      if (atMs <= Date.now() || atMs > horizonAt) continue;
      const isLast = i === intrvls.length - 1;
      const soundUrl = bellSoundUrl(bellSoundForFixedIndex(i));
      if (!soundUrl) continue;
      bells.push({
        atMs,
        kind: isLast ? "completion" : "interval",
        soundUrl,
        label: isLast
          ? "Session complete"
          : `${Math.round(acc / 60)} min`,
      });
    }
  } else {
    // Unlimited: schedule milestone bells out to the horizon (capped).
    if (noIntervalBells.value) return [];
    const intervalMs = milestoneInterval.value * 60 * 1000;
    if (intervalMs <= 0) return [];
    const soundUrl = bellSoundUrl(intervals.value[0]?.bellSound || "bell");
    if (!soundUrl) return [];
    const elapsedMs = Date.now() - virtualStartMs;
    let n = Math.floor(elapsedMs / intervalMs) + 1;
    while (bells.length < 24) {
      const atMs = virtualStartMs + n * intervalMs;
      if (atMs > horizonAt) break;
      if (atMs > Date.now()) {
        bells.push({
          atMs,
          kind: "interval",
          soundUrl,
          label: `${n * milestoneInterval.value} min`,
        });
      }
      n += 1;
    }
  }
  return bells;
}

// True while native OS notifications own this session's interval/completion
// bells (Capacitor Android). playBell() then stays silent for those bells —
// otherwise each one rings twice, and again late when the throttled JS timer
// catches up after the screen is unlocked.
const nativeBellsActive = ref(false);

function scheduleBellsForCurrentSession() {
  if (!sessionId.value) return;
  const id = sessionId.value;
  void notifications.schedule(id, computeBellSchedule()).then((owned) => {
    if (sessionId.value === id && !isPaused.value) nativeBellsActive.value = owned;
  });
}

function cancelScheduledBells() {
  nativeBellsActive.value = false;
  if (!sessionId.value) return;
  void notifications.cancel(sessionId.value);
}

function beginSession() {
  previewAudio?.pause();
  isRunning.value = true;
  isPaused.value = false;
  showSettings.value = false; // Hide settings when starting
  playBell("start"); // Play start bell

  // Request wake lock to keep screen on
  requestWakeLock();

  // Reset milestone tracking for new session
  milestoneFired.value = new Set();
  ringsCount.value = 0;
  isOvertime.value = false;
  overtimeSeconds.value = 0;
  nextIntervalIndex.value = 0;

  // Start time-based tracking (accurate even when backgrounded)
  sessionStartTime.value = Date.now();
  sessionWallStart.value = sessionStartTime.value;
  pausedElapsed.value = 0;
  _lastCheckedElapsed = 0;
  sessionId.value = newSessionId();

  // Persist session draft for crash recovery
  persistDraft({
    version: 1,
    sessionId: sessionId.value,
    sessionStartTime: sessionStartTime.value,
    elapsedSeconds: 0,
    wasPaused: false,
    pausedElapsed: 0,
    timerMode: timerMode.value,
    selectedCategory: selectedCategory.value,
    selectedSubcategory: selectedSubcategory.value,
    warmUpSeconds: warmUpSeconds.value,
    practiceUrl: practiceUrl.value,
    practiceTitle: practiceTitle.value,
    intervals: intervals.value.map((int) => ({
      durationMinutes: int.durationMinutes,
      repeats: int.repeats,
      bellSound: int.bellSound,
      activity: int.activity,
    })),
    lastSeenAt: Date.now(),
    presetId: selectedPresetId.value,
    presetName: selectedPresetName.value,
  });
  startPeriodicUpdates(
    () => elapsedSeconds.value,
    () => isPaused.value,
  );
  setupVisibilityHandler(
    () => elapsedSeconds.value,
    () => isPaused.value,
    handleVisibilityResume,
  );

  timerInterval.value = setInterval(timerTick, 1000);

  // Hand the SW a bell schedule so they fire even when JS is suspended.
  scheduleBellsForCurrentSession();
}

// Phase 1.3 — when returning from a hidden/suspended tab, force a recalc and
// refresh the SW bell schedule (we may have crossed bells while gone).
function handleVisibilityResume() {
  if (!isRunning.value || isPaused.value) return;
  if (sessionStartTime.value == null) return;
  timerTick();
  scheduleBellsForCurrentSession();
}

// Timer controls
function startTimer() {
  unlockBells(); // while the tap still counts
  // Warm-up phase (silence), then begin session
  if (warmUpSeconds.value > 0) {
    isWarmingUp.value = true;
    warmUpCountdown.value = warmUpSeconds.value;
    // Ensure no existing interval
    if (timerInterval.value) {
      clearInterval(timerInterval.value);
      timerInterval.value = null;
    }
    // Show running state during warm-up
    isRunning.value = true;
    showSettings.value = false;

    // Countdown interval for warm-up display
    timerInterval.value = setInterval(() => {
      warmUpCountdown.value--;
      if (warmUpCountdown.value <= 0) {
        clearInterval(timerInterval.value!);
        timerInterval.value = null;
        isWarmingUp.value = false;
        beginSession();
      }
    }, 1000);
  } else {
    beginSession();
  }
}

function pauseTimer() {
  isPaused.value = true;
  // Store current elapsed time before clearing interval
  if (sessionStartTime.value !== null) {
    pausedElapsed.value = elapsedSeconds.value;
  }
  if (timerInterval.value) {
    clearInterval(timerInterval.value);
    timerInterval.value = null;
  }
  updateDraft(elapsedSeconds.value, true);
  cancelScheduledBells();
}

function resumeTimer() {
  unlockBells();
  isPaused.value = false;
  // If resuming from warm-up, continue countdown
  if (isWarmingUp.value) {
    timerInterval.value = setInterval(() => {
      warmUpCountdown.value--;
      if (warmUpCountdown.value <= 0) {
        clearInterval(timerInterval.value!);
        timerInterval.value = null;
        isWarmingUp.value = false;
        beginSession();
      }
    }, 1000);
    return;
  }

  // Reset start time for resumed session, keeping accumulated elapsed
  sessionStartTime.value = Date.now();
  updateDraft(elapsedSeconds.value, false);

  timerInterval.value = setInterval(timerTick, 1000);
  scheduleBellsForCurrentSession();
}

function stopTimer() {
  isRunning.value = false;
  isPaused.value = false;
  if (timerInterval.value) {
    clearInterval(timerInterval.value);
    timerInterval.value = null;
  }
  stopPeriodicUpdates();
  teardownVisibilityHandler();
  cancelScheduledBells();
  sessionId.value = "";
  // Reset time tracking
  sessionStartTime.value = null;
  pausedElapsed.value = 0;
  clearRingSweep();
  releaseWakeLock();
}

function resetTimer() {
  stopTimer();
  clearDraft();
  elapsedSeconds.value = 0;
  isWarmingUp.value = false;
  isOvertime.value = false;
  overtimeSeconds.value = 0;
  ringsCount.value = 0;
  nextIntervalIndex.value = 0;
  isTransitioningInterval.value = false;
  lastCompletedIntervalIndex.value = -1;
  sessionMood.value = null;
  sessionReflection.value = "";
  showPostSessionModal.value = false;
  showSilentResumeBanner.value = false;
  sessionWallStart.value = null;
}

function playBell(
  bellType: "start" | "interval" = "interval",
  intervalIndex: number = 0,
) {
  // Skip interval bells if noIntervalBells is enabled
  if (bellType === "interval" && noIntervalBells.value) return;
  // Native notifications are already ringing this bell — don't double it.
  if (bellType === "interval" && nativeBellsActive.value) return;

  let bellToPlay: string;

  if (bellType === "start") {
    bellToPlay = startBell.value;
  } else {
    // Get bell from the specific interval configuration
    // Map intervalIndex in fixedIntervals back to intervals array
    let count = 0;
    for (const int of intervals.value) {
      const reps = int.repeats === 0 ? 1 : int.repeats;
      if (intervalIndex < count + reps) {
        bellToPlay = int.bellSound;
        break;
      }
      count += reps;
    }
    bellToPlay = bellToPlay! || intervals.value[0]?.bellSound || "bell";
  }

  if (bellToPlay === "silence") return;

  ringBell(bellSoundUrl(bellToPlay));
}

// Preview bell sound when selecting
let previewAudio: HTMLAudioElement | null = null;

function previewBellSound(soundValue: string) {
  previewAudio?.pause(); // several strikes ring for up to 20 seconds
  if (soundValue === "silence") return;

  try {
    previewAudio = new Audio(bellSoundUrl(soundValue));
    previewAudio.play().catch(() => {
      // Silently fail - user will see visual feedback
    });
  } catch {
    // Silently fail
  }
}

// Triggered by Save button - show modal if capture settings enabled
function requestSave(includeOvertime: boolean = true) {
  if (elapsedSeconds.value < 1) return;
  stopTimer();

  // If in overtime with fixed mode, show save options modal first
  if (timerMode.value === "fixed" && isOvertime.value) {
    showSaveOptionsModal.value = true;
    return;
  }

  // If mood or reflection capture is enabled, show modal first
  if (captureMood.value || captureReflection.value) {
    pendingIncludeOvertime.value = includeOvertime;
    showPostSessionModal.value = true;
  } else {
    saveSession(includeOvertime);
  }
}

// Handle save option selection (fixed vs total)
function selectSaveOption(includeOvertime: boolean) {
  showSaveOptionsModal.value = false;

  // If mood or reflection capture is enabled, show that modal next
  if (captureMood.value || captureReflection.value) {
    pendingIncludeOvertime.value = includeOvertime;
    showPostSessionModal.value = true;
  } else {
    saveSession(includeOvertime);
  }
}

// Called from modal or directly
async function saveSession(includeOvertime: boolean = true) {
  if (elapsedSeconds.value < 1) return;

  showPostSessionModal.value = false;

  // Get the subcategory label for the name
  const subcatOption = subcategoryOptions.value.find(
    (s) => s.value === selectedSubcategory.value,
  );
  const subcatLabel = subcatOption?.label || selectedSubcategory.value;
  const minutes = Math.floor(elapsedSeconds.value / 60);

  // Celebratory messaging: "You did 47 minutes!"
  const celebrateMessages = [
    `You did ${minutes}m of ${subcatLabel}!`,
    `${minutes} minutes of ${subcatLabel} - awesome!`,
    `You showed up for ${minutes}m of ${subcatLabel}!`,
    `${minutes} minutes well spent on ${subcatLabel}!`,
  ];
  const celebrationMessage =
    celebrateMessages[Math.floor(Math.random() * celebrateMessages.length)] ??
    `You did ${minutes}m!`;

  const totalFixedSeconds = fixedIntervals.value.reduce((a, b) => a + b, 0);
  const durationToSave =
    timerMode.value === "fixed"
      ? includeOvertime && isOvertime.value
        ? elapsedSeconds.value // Save actual elapsed time including overtime
        : Math.min(elapsedSeconds.value, totalFixedSeconds) // Save actual elapsed, capped at target
      : elapsedSeconds.value;

  // Timeline position = when the session began, not when Save was tapped.
  // Fall back to "now minus elapsed" if the start was lost (e.g. a recovery
  // draft written by an older build).
  const startMs =
    sessionWallStart.value ?? Date.now() - elapsedSeconds.value * 1000;

  // Create the main timer entry
  const result = await createEntry({
    type: "timed",
    name: celebrationMessage,
    category: selectedCategory.value,
    subcategory: selectedSubcategory.value,
    // Emoji resolved automatically by composable from category/subcategory
    timestamp: new Date(startMs).toISOString(),
    durationSeconds: durationToSave,
    data: {
      mode: timerMode.value,
      intervals: intervals.value.map((int) => ({
        durationMinutes: int.durationMinutes,
        repeats: int.repeats,
        bellSound: int.bellSound,
        activity: int.activity,
      })),
      warmUpSeconds: warmUpSeconds.value,
      mood: sessionMood.value,
      qualityRating: extractedQualityRating.value ?? undefined,
      reflection: sessionReflection.value || undefined,
      practiceUrl: practiceUrl.value || undefined,
      practiceTitle: practiceTitle.value || undefined,
    },
    tags: [selectedCategory.value, selectedSubcategory.value],
  } as EntryInput);

  // If main entry saved, also create any selected bonus tadas
  if (result && extractedBonusTadas.value.length > 0) {
    const selectedBonusTadas = extractedBonusTadas.value.filter(
      (t) => t.selected,
    );
    for (const tada of selectedBonusTadas) {
      await createTadaEntry(
        {
          name: tada.title,
          category: tada.category || "personal",
          subcategory: tada.subcategory,
          data: {
            fromVoice: true,
            significance: tada.significance,
            originalText: tada.originalText,
          },
          tags: [tada.category || "personal"],
        },
        { skipEmojiResolution: true },
      );
    }
  }

  // Navigate after all entries created
  if (result) {
    navigateTo("/");
    resetTimer();
    // Clear bonus tadas state
    extractedBonusTadas.value = [];
    extractedQualityRating.value = null;
    showBonusTadasPanel.value = false;
  }
}

// --- Session recovery handlers ---

function handleRecoveryResume(isSilent: boolean = false) {
  unlockBells();
  const draft = recoveredDraft.value;
  if (!draft) return;

  // The interrupted session's own sessionId is about to be replaced below, so
  // cancel its native alarms now — otherwise they're orphaned in AlarmManager
  // and fire alongside the newly-scheduled bells (duplicate bells).
  if (draft.sessionId) void notifications.cancel(draft.sessionId);

  // Restore session configuration from draft without clobbering subcategory
  isApplyingPreset.value = true;
  timerMode.value = draft.timerMode;
  selectedCategory.value = draft.selectedCategory;
  selectedSubcategory.value = draft.selectedSubcategory;
  warmUpSeconds.value = draft.warmUpSeconds;
  practiceUrl.value = draft.practiceUrl;
  practiceTitle.value = draft.practiceTitle;
  if (draft.presetId) selectedPresetId.value = draft.presetId;
  if (draft.presetName) selectedPresetName.value = draft.presetName;
  intervals.value = draft.intervals.map((int) => ({
    ...int,
    bellSound: int.bellSound.replace(/\.mp3$/i, ""),
    customDuration: "",
  }));
  nextTick(() => {
    isApplyingPreset.value = false;
  });

  // Close modal and set up timer state
  showRecoveryModal.value = false;
  isRunning.value = true;
  isPaused.value = false;
  showSettings.value = false;
  requestWakeLock();

  // Reset tracking state
  milestoneFired.value = new Set();
  ringsCount.value = 0;
  isOvertime.value = false;
  overtimeSeconds.value = 0;
  nextIntervalIndex.value = 0;

  // Resume from live wall-clock elapsed time so backgrounded time counts
  const liveElapsed = estimateLiveElapsed(draft);
  pausedElapsed.value = liveElapsed;
  elapsedSeconds.value = liveElapsed;
  sessionStartTime.value = Date.now();
  sessionWallStart.value = draft.sessionStartTime;
  sessionId.value = newSessionId();

  // Show a calm, dismissible top banner when resumed silently
  if (isSilent) {
    const startDate = new Date(draft.sessionStartTime);
    silentResumeStartLabel.value = `${String(startDate.getHours()).padStart(2, "0")}:${String(startDate.getMinutes()).padStart(2, "0")}`;
    showSilentResumeBanner.value = true;
  }

  // Re-persist and start updates
  persistDraft({
    ...draft,
    sessionId: sessionId.value,
    elapsedSeconds: liveElapsed,
    wasPaused: false,
    lastSeenAt: Date.now(),
  });
  startPeriodicUpdates(
    () => elapsedSeconds.value,
    () => isPaused.value,
  );
  setupVisibilityHandler(
    () => elapsedSeconds.value,
    () => isPaused.value,
    handleVisibilityResume,
  );

  timerInterval.value = setInterval(timerTick, 1000);
  scheduleBellsForCurrentSession();
}

function handleRecoverySave() {
  const draft = recoveredDraft.value;
  if (!draft) return;

  // Cancel the crashed session's native alarms — saveSession() below never
  // adopts the old sessionId, so it would otherwise be unreachable.
  if (draft.sessionId) void notifications.cancel(draft.sessionId);

  // Restore configuration so saveSession works correctly
  timerMode.value = draft.timerMode;
  selectedCategory.value = draft.selectedCategory;
  selectedSubcategory.value = draft.selectedSubcategory;
  practiceUrl.value = draft.practiceUrl;
  practiceTitle.value = draft.practiceTitle;
  warmUpSeconds.value = draft.warmUpSeconds;
  intervals.value = draft.intervals.map((int) => ({
    ...int,
    customDuration: "",
  }));
  elapsedSeconds.value = draft.elapsedSeconds;
  sessionWallStart.value = draft.sessionStartTime;

  showRecoveryModal.value = false;
  clearDraft();

  // Route through normal save flow (includes post-session modal if enabled)
  if (captureMood.value || captureReflection.value) {
    pendingIncludeOvertime.value = true;
    showPostSessionModal.value = true;
  } else {
    saveSession(true);
  }
}

function handleRecoveryDiscard() {
  const draft = recoveredDraft.value;
  if (draft?.sessionId) void notifications.cancel(draft.sessionId);
  clearDraft();
}

// Wake Lock API - keep screen on during meditation
async function requestWakeLock() {
  try {
    if ("wakeLock" in navigator) {
      wakeLock.value = await navigator.wakeLock.request("screen");
      console.log("Wake lock acquired");
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.log("Wake lock failed:", message);
  }
}

function releaseWakeLock() {
  if (wakeLock.value) {
    wakeLock.value.release().then(() => {
      wakeLock.value = null;
      console.log("Wake lock released");
    });
  }
}

// Preset & drawer handlers

function handlePresetSelect(preset: TimerPreset) {
  isApplyingPreset.value = true;
  selectedPresetId.value = preset.id;
  selectedPresetName.value = preset.name;

  // Save to localStorage as last used preset
  try {
    const saved = localStorage.getItem("tada-settings") || "{}";
    const settings = JSON.parse(saved);
    settings.lastPresetId = preset.id;
    localStorage.setItem("tada-settings", JSON.stringify(settings));
  } catch (error) {
    console.error("Failed to save last preset:", error);
  }

  // Apply preset settings
  selectedCategory.value = preset.category || "mindfulness";
  selectedSubcategory.value = preset.subcategory || "sitting";

  if (preset.durationSeconds) {
    timerMode.value = "fixed";
    targetMinutes.value = Math.floor(preset.durationSeconds / 60);
  } else {
    timerMode.value = "unlimited";
  }

  noIntervalBells.value = false;
  if (preset.bellConfig) {
    if (preset.bellConfig.startBell) {
      startBell.value = bellName(
        preset.bellConfig.startBell,
        preset.bellConfig.startStrikes,
      );
    }
    if (
      preset.bellConfig.intervalBells &&
      Array.isArray(preset.bellConfig.intervalBells) &&
      preset.bellConfig.intervalBells.length > 0
    ) {
      intervals.value = preset.bellConfig.intervalBells.map((int) => ({
        durationMinutes: int.minutes,
        repeats: int.repeats ?? (preset.durationSeconds ? 1 : 0),
        bellSound: bellName(int.sound, int.strikes),
        activity: int.activity,
        customDuration: "",
      }));
      if (intervals.value.every((int) => int.bellSound === "silence")) {
        noIntervalBells.value = true;
      }
    } else if (preset.durationSeconds) {
      intervals.value = [
        {
          durationMinutes: Math.max(1, Math.round(preset.durationSeconds / 60)),
          repeats: 1,
          bellSound: startBell.value || "bell",
          customDuration: "",
        },
      ];
    } else {
      intervals.value = [
        { durationMinutes: 10, repeats: 0, bellSound: "bell", customDuration: "" },
      ];
    }
  }

  nextTick(() => {
    isApplyingPreset.value = false;
    presetDirty.value = false;
  });
}

function handleSetMode(mode: "fixed" | "unlimited") {
  timerMode.value = mode;
  if (mode === "unlimited") {
    const first = intervals.value[0] ?? {
      durationMinutes: 10,
      repeats: 0,
      bellSound: "bell",
      customDuration: "",
    };
    intervals.value = [{ ...first, repeats: 0 }];
  } else {
    intervals.value = intervals.value.map((int) => ({
      ...int,
      repeats: int.repeats === 0 ? 1 : int.repeats,
    }));
  }
  presetDirty.value = true;
}

function handleUpdateInterval(
  index: number,
  patch: Partial<TimerInterval>,
) {
  const current = intervals.value[index];
  if (!current) return;
  if (patch.bellSound !== undefined && noIntervalBells.value) {
    // Every block was silent; only the one being changed gets a bell
    intervals.value = intervals.value.map((int) => ({ ...int, bellSound: "silence" }));
  }
  intervals.value[index] = { ...intervals.value[index]!, ...patch };
  if (patch.bellSound !== undefined) {
    noIntervalBells.value = intervals.value.every((int) => int.bellSound === "silence");
  }
  presetDirty.value = true;
}

function handleAddInterval() {
  intervals.value.push({
    durationMinutes: 10,
    repeats: 1,
    // One strike of the same bell to finish; the block before keeps its own
    bellSound: bellName(intervals.value[intervals.value.length - 1]?.bellSound),
    customDuration: "",
  });
  presetDirty.value = true;
}

function handleRemoveInterval(index: number) {
  if (intervals.value.length <= 1) return;
  intervals.value.splice(index, 1);
  noIntervalBells.value = intervals.value.every((int) => int.bellSound === "silence");
  presetDirty.value = true;
}

function buildPresetPayload() {
  const hasForeverInterval = intervals.value.some((int) => int.repeats === 0);
  let durationSeconds: number | null = null;
  if (!hasForeverInterval && timerMode.value === "fixed") {
    durationSeconds = intervals.value.reduce(
      (sum, int) => sum + int.durationMinutes * 60 * int.repeats,
      0,
    );
  }
  const start = parseBell(startBell.value);
  return {
    category: selectedCategory.value,
    subcategory: selectedSubcategory.value,
    durationSeconds,
    bellConfig: {
      startBell: `${start.sound}.mp3`,
      startStrikes: start.strikes,
      endBell: `${start.sound}.mp3`,
      intervalBells: intervals.value
        .filter((int) => int.durationMinutes > 0)
        .map((int) => {
          const { sound, strikes } = parseBell(int.bellSound);
          return {
            minutes: int.durationMinutes,
            sound: noIntervalBells.value ? "silence" : sound,
            strikes,
            repeats: int.repeats,
            activity: int.activity,
          };
        }),
    },
    backgroundAudio: null,
    isDefault: false,
  };
}

async function handleUpdateCurrentPreset() {
  if (!selectedPresetId.value || !selectedPresetName.value) return;
  isUpdatingPreset.value = true;
  try {
    const updated = await $fetch<TimerPreset>(
      `/api/presets/${selectedPresetId.value}`,
      {
        method: "PUT",
        body: {
          name: selectedPresetName.value,
          ...buildPresetPayload(),
        },
      },
    );
    const idx = presets.value.findIndex((p) => p.id === updated.id);
    if (idx !== -1) presets.value[idx] = updated;
    presetDirty.value = false;
    showSuccess(`Updated “${updated.name}”`);
  } catch {
    showError("Failed to update preset");
  } finally {
    isUpdatingPreset.value = false;
  }
}

function openSavePresetDialog() {
  newPresetName.value = "";
  showSavePresetModal.value = true;
}

async function handleSaveNewPreset() {
  const name = newPresetName.value.trim();
  if (!name) return;
  isSavingPreset.value = true;
  try {
    const created = await $fetch<TimerPreset>("/api/presets", {
      method: "POST",
      body: {
        name,
        ...buildPresetPayload(),
      },
    });
    presets.value.push(created);
    selectedPresetId.value = created.id;
    selectedPresetName.value = created.name;
    presetDirty.value = false;
    showSavePresetModal.value = false;
    showSuccess(`Saved “${created.name}”`);
  } catch {
    showError("Failed to save preset");
  } finally {
    isSavingPreset.value = false;
  }
}

async function handleDeletePreset(preset: TimerPreset) {
  if (!confirm(`Delete “${preset.name}” preset?`)) return;
  try {
    await $fetch<unknown>(`/api/presets/${preset.id}`, { method: "DELETE" });
    presets.value = presets.value.filter((p) => p.id !== preset.id);
    if (selectedPresetId.value === preset.id) {
      selectedPresetId.value = null;
      selectedPresetName.value = null;
      presetDirty.value = false;
    }
    showSuccess("Preset deleted");
  } catch {
    showError("Failed to delete preset");
  }
}

// Cleanup on unmount
onUnmounted(() => {
  if (timerInterval.value) {
    clearInterval(timerInterval.value);
  }
  stopPeriodicUpdates();
  teardownVisibilityHandler();
  cancelScheduledBells();
  clearRingSweep();
  releaseWakeLock();
  previewAudio?.pause();
});
</script>

<template>
  <div class="w-full max-w-4xl mx-auto flex flex-col items-center">
    <!-- TOP: Responsive Icon Preset Dock (6 slots on phone, all presets on tablet/web) -->
    <div v-if="!isRunning" class="w-full mb-4">
      <SessionsPresetDock
        :presets="presets"
        :selected-preset-id="selectedPresetId"
        :is-loading="isLoadingPresets"
        @select="handlePresetSelect"
        @delete="handleDeletePreset"
        @save-new="openSavePresetDialog"
      />
    </div>

    <!-- Calm dismissible banner when a recent backgrounded session silently resumed -->
    <div
      v-if="showSilentResumeBanner && isRunning"
      class="w-full max-w-md mb-4 px-3.5 py-2.5 rounded-2xl bg-lotus-teal/15 border border-lotus-teal/40 flex items-center justify-between gap-3"
      role="status"
    >
      <div class="min-w-0">
        <div class="text-xs font-bold text-lotus-teal">
          Kept counting while backgrounded
        </div>
        <div class="text-[11px] text-text-light-secondary dark:text-text-dark-secondary truncate">
          {{ currentPresetName }} · started {{ silentResumeStartLabel }}
        </div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          class="px-3 py-1 rounded-full text-xs font-bold bg-lotus-teal text-cosmic-void hover:opacity-90 transition-opacity"
          @click="requestSave(true)"
        >
          Finish
        </button>
        <button
          type="button"
          class="p-1 text-xs text-text-light-muted dark:text-text-dark-muted hover:text-text-light-primary"
          aria-label="Dismiss notice"
          @click="showSilentResumeBanner = false"
        >
          ✕
        </button>
      </div>
    </div>

    <!-- Main stage: centered column on phone and web (settings always sit below timer) -->
    <div
      class="w-full flex flex-col items-center"
      :class="isRunning ? 'justify-center min-h-[68vh]' : 'gap-4'"
    >
      <!-- Center column: Single Large Hero Icon, Minimal Count-up Ring, Controls -->
      <div class="flex flex-col items-center">
        <!-- Single focal hero icon (gently pulses while running) + clean preset title -->
        <div class="flex flex-col items-center text-center mb-2">
          <span
            class="leading-none select-none transition-transform duration-500"
            :class="[
              isRunning ? 'text-6xl sm:text-7xl mb-3' : 'text-6xl mb-2',
              isRunning && !isPaused ? 'animate-pulse' : '',
            ]"
          >
            <span
              v-for="(emoji, index) in currentEmojis"
              :key="index"
              :class="index % 2 === 1 ? 'mx-1' : ''"
            >{{ emoji }}</span>
          </span>
          <h1
            class="font-bold text-text-light-primary dark:text-text-dark-primary tracking-tight"
            :class="isRunning ? 'text-2xl' : 'text-xl'"
          >
            {{ currentPresetName }}
          </h1>
          <p
            v-if="!isRunning"
            class="text-xs text-text-light-muted dark:text-text-dark-muted mt-0.5"
          >
            {{ currentPresetDescription }}
          </p>
        </div>

        <!-- Minimal Timer Dial (restored Solar-Gold fill + clockwise empty-circle lap sweep) -->
        <div class="relative my-3 flex flex-col items-center justify-center">
          <svg
            class="transform -rotate-90 transition-all duration-300"
            :class="isRunning ? 'w-64 h-64 sm:w-72 sm:h-72' : 'w-52 h-52 sm:w-60 sm:h-60'"
            viewBox="0 0 100 100"
          >
            <!-- Background track circle (empty state) -->
            <circle
              class="text-stone-200 dark:text-stone-700"
              stroke="currentColor"
              stroke-width="4"
              fill="none"
              r="45"
              cx="50"
              cy="50"
            />

            <!-- End-of-circuit transition: completed ring stays full while a new empty circle sweeps clockwise over it -->
            <template v-if="isSweepingEmpty">
              <circle
                class="text-tada-500 dark:text-tada-400"
                stroke="currentColor"
                stroke-width="4"
                fill="none"
                r="45"
                cx="50"
                cy="50"
                :stroke-dasharray="RING_CIRCUMFERENCE"
                stroke-dashoffset="0"
              />
              <circle
                :key="`sweep-${currentLap}`"
                class="text-stone-200 dark:text-stone-700 ring-sweep-empty"
                stroke="currentColor"
                stroke-width="4.6"
                fill="none"
                r="45"
                cx="50"
                cy="50"
                :stroke-dasharray="RING_CIRCUMFERENCE"
              />
            </template>

            <!-- Normal clockwise progress arc (keyed by lap so it never rewinds anticlockwise) -->
            <circle
              v-else-if="intervalProgress > 0"
              :key="`lap-${currentLap}`"
              class="text-tada-500 dark:text-tada-400 transition-[stroke-dashoffset] duration-300 ease-linear"
              stroke="currentColor"
              stroke-width="4"
              stroke-linecap="round"
              fill="none"
              r="45"
              cx="50"
              cy="50"
              :stroke-dasharray="RING_CIRCUMFERENCE"
              :stroke-dashoffset="
                RING_CIRCUMFERENCE * (1 - Math.min(100, intervalProgress) / 100)
              "
            />
          </svg>

          <!-- Pure centered numeral readout -->
          <div class="absolute inset-0 flex flex-col items-center justify-center">
            <span
              v-if="isWarmingUp"
              class="font-mono font-light tracking-tight text-5xl sm:text-6xl text-text-light-muted dark:text-text-dark-muted tabular-nums"
            >
              -{{ warmUpCountdown }}
            </span>
            <span
              v-else
              class="font-mono font-light tracking-tight text-5xl sm:text-6xl text-text-light-primary dark:text-text-dark-primary tabular-nums"
            >
              {{ displayTime }}
            </span>
            <div v-if="!isWarmingUp" class="flex items-center gap-2.5 mt-1.5">
              <span class="text-xs tracking-wide text-text-light-muted dark:text-text-dark-muted">
                {{
                  isPaused
                    ? "paused"
                    : isRunning
                      ? "elapsed"
                      : "counts up"
                }}
              </span>
              <span
                v-if="ringsCount > 0"
                class="text-xs font-semibold text-gold-light dark:text-gold-dark"
              >
                🔔 {{ ringsCount }}
              </span>
            </div>
            <div
              v-if="isWarmingUp"
              class="mt-1.5 text-xs tracking-wide text-text-light-muted dark:text-text-dark-muted"
            >
              settling in…
            </div>
            <div
              v-if="isOvertime"
              class="mt-1 text-xs font-medium text-gold-light dark:text-gold-dark"
            >
              +{{ overtimeDisplay }} overtime
            </div>
          </div>
        </div>

        <!-- Visual Bell Track strip (shown during setup only; running screen stays serene) -->
        <div
          v-if="!isRunning && bellTrackNodes.length > 0"
          class="flex items-center justify-center flex-wrap gap-1.5 mb-4"
          aria-label="Bell schedule preview"
        >
          <template v-for="(node, idx) in bellTrackNodes" :key="idx">
            <span
              v-if="idx > 0"
              class="text-xs text-text-light-muted dark:text-text-dark-muted"
              aria-hidden="true"
            >
              →
            </span>
            <span
              class="px-2.5 py-1 rounded-full text-xs font-semibold border"
              :class="
                node.accent
                  ? 'bg-gold-highlight/30 dark:bg-gold-dark/15 border-gold-light/45 dark:border-gold-dark/45 text-gold-light dark:text-gold-dark'
                  : 'bg-white/75 dark:bg-cosmic-indigo/80 border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary'
              "
            >
              {{ node.label }}
            </span>
          </template>
        </div>

        <!-- Primary Controls -->
        <div
          class="flex items-center justify-center gap-4"
          :class="isRunning ? 'mt-5' : 'mb-1'"
        >
          <!-- Not running state -->
          <template v-if="!isRunning">
            <button
              type="button"
              aria-label="Start timer"
              class="w-20 h-20 rounded-full bg-gold-light dark:bg-gold-dark hover:opacity-95 text-text-light-primary dark:text-cosmic-void flex items-center justify-center shadow-lg transition-transform hover:scale-105"
              @click="startTimer"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-10 w-10 ml-1"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            </button>
          </template>

          <!-- Running state -->
          <template v-else>
            <!-- Pause/Resume -->
            <button
              type="button"
              :aria-label="isPaused ? 'Resume timer' : 'Pause timer'"
              class="w-16 h-16 rounded-full bg-white/85 dark:bg-cosmic-indigo border border-text-light-muted/20 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary flex items-center justify-center shadow transition-colors hover:border-gold-light dark:hover:border-gold-dark"
              @click="isPaused ? resumeTimer() : pauseTimer()"
            >
              <svg
                v-if="!isPaused"
                xmlns="http://www.w3.org/2000/svg"
                class="h-7 w-7"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
              </svg>
              <svg
                v-else
                xmlns="http://www.w3.org/2000/svg"
                class="h-7 w-7 ml-0.5"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            </button>

            <!-- Stop / Save -->
            <button
              type="button"
              aria-label="Stop and save"
              :disabled="isSaving"
              class="w-20 h-20 rounded-full bg-gold-light dark:bg-gold-dark hover:opacity-95 text-text-light-primary dark:text-cosmic-void disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center shadow-lg transition-transform hover:scale-105"
              @click="requestSave(true)"
            >
              <svg
                v-if="!isSaving"
                xmlns="http://www.w3.org/2000/svg"
                class="h-10 w-10"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2.4"
                  d="M5 13l4 4L19 7"
                />
              </svg>
              <div
                v-else
                class="animate-spin rounded-full h-8 w-8 border-2 border-current border-t-transparent"
              />
            </button>

            <!-- Reset -->
            <button
              type="button"
              aria-label="Reset timer"
              class="w-16 h-16 rounded-full bg-white/85 dark:bg-cosmic-indigo border border-text-light-muted/20 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary flex items-center justify-center shadow transition-colors hover:border-gold-light dark:hover:border-gold-dark"
              @click="resetTimer"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-7 w-7"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
            </button>
          </template>
        </div>
      </div>

      <!-- Below timer: Preset-Owned Tactile Settings Drawer -->
      <div v-if="!isRunning" class="w-full max-w-lg mb-20">
        <SessionsPresetSettingsDrawer
          v-model:open="showSettings"
          v-model:selected-category="selectedCategory"
          v-model:selected-subcategory="selectedSubcategory"
          v-model:start-bell="startBell"
          v-model:warm-up-seconds="warmUpSeconds"
          v-model:capture-mood="captureMood"
          v-model:capture-reflection="captureReflection"
          v-model:practice-url="practiceUrl"
          v-model:practice-title="practiceTitle"
          :preset-name="currentPresetName"
          :has-selected-preset="Boolean(selectedPresetId)"
          :is-dirty="presetDirty"
          :is-updating-preset="isUpdatingPreset"
          :category-options="categoryOptions"
          :subcategory-options="subcategoryOptions"
          :timer-mode="timerMode"
          :no-interval-bells="noIntervalBells"
          :intervals="intervals"
          :practice-metadata="practiceMetadata"
          :is-fetching-link-preview="isFetchingLinkPreview"
          @clear-practice-link="
            practiceUrl = '';
            practiceTitle = '';
            practiceMetadata = null;
          "
          @set-mode="handleSetMode"
          @update-interval="handleUpdateInterval"
          @add-interval="handleAddInterval"
          @remove-interval="handleRemoveInterval"
          @preview-bell="previewBellSound"
          @update-preset="handleUpdateCurrentPreset"
          @save-new-preset="openSavePresetDialog"
        />
      </div>
    </div>

    <!-- Calm Ambiguous Session Recovery Sheet -->
    <Teleport to="body">
      <div
        v-if="showRecoveryModal"
        class="fixed inset-0 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center z-50"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Recover interrupted session"
          class="w-full sm:max-w-md bg-pearl-base dark:bg-cosmic-indigo border-t sm:border border-text-light-muted/20 dark:border-text-dark-muted/25 rounded-t-3xl sm:rounded-2xl p-6 pb-8 sm:pb-6 shadow-2xl space-y-4"
        >
          <div
            class="sm:hidden w-10 h-1 rounded-full bg-text-light-muted/30 dark:bg-text-dark-muted/30 mx-auto"
            aria-hidden="true"
          />

          <div>
            <h2 class="text-lg font-bold text-text-light-primary dark:text-text-dark-primary">
              Welcome back to {{ currentEmoji }} {{ recoveredDescription }}
            </h2>
            <p class="text-xs text-text-light-secondary dark:text-text-dark-secondary mt-1">
              Started at <strong>{{ recoveredStartTimeLabel }}</strong>. Choose whether to save what you already completed or keep counting.
            </p>
          </div>

          <div
            class="flex items-center justify-between px-4 py-3 rounded-2xl bg-white/85 dark:bg-cosmic-void/70 border border-text-light-muted/20 dark:border-text-dark-muted/25"
          >
            <div>
              <div class="font-mono text-2xl font-semibold text-text-light-primary dark:text-text-dark-primary">
                {{ recoveredDisplayTime }}
              </div>
              <div class="text-xs text-text-light-muted dark:text-text-dark-muted">
                {{ recoveredStartTimeLabel }} → {{ recoveredEndTimeLabel }}
              </div>
            </div>
            <span class="text-xs font-semibold text-lotus-teal">
              ✓ Saves at {{ recoveredStartTimeLabel }}
            </span>
          </div>

          <div class="space-y-2.5">
            <button
              type="button"
              class="w-full px-5 py-3 rounded-2xl bg-gold-light dark:bg-gold-dark text-text-light-primary dark:text-cosmic-void font-bold text-sm hover:opacity-95 transition-opacity shadow-sm"
              @click="handleRecoverySave"
            >
              Save {{ recoveredDisplayTime }} (started {{ recoveredStartTimeLabel }})
            </button>

            <button
              type="button"
              class="w-full px-5 py-3 rounded-2xl bg-pearl-mist dark:bg-cosmic-indigo-light text-text-light-primary dark:text-text-dark-primary font-semibold text-sm hover:opacity-90 transition-opacity"
              @click="handleRecoveryResume(false)"
            >
              Still going — keep counting ({{ recoveredLiveDisplayTime }})
            </button>

            <button
              type="button"
              class="w-full py-2 text-xs font-semibold text-text-light-muted dark:text-text-dark-muted hover:text-text-light-primary dark:hover:text-text-dark-primary transition-colors"
              @click="handleRecoveryDiscard"
            >
              Discard draft
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Save New Preset Modal -->
    <Teleport to="body">
      <div
        v-if="showSavePresetModal"
        class="fixed inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center z-50 p-4"
        @click.self="showSavePresetModal = false"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Save new timer preset"
          class="w-full max-w-sm bg-pearl-base dark:bg-cosmic-indigo border border-text-light-muted/20 dark:border-text-dark-muted/25 rounded-2xl p-5 shadow-2xl space-y-4"
        >
          <h3 class="text-base font-bold text-text-light-primary dark:text-text-dark-primary">
            Save as preset
          </h3>
          <input
            v-model="newPresetName"
            type="text"
            placeholder="e.g. Morning Sit, Tai Chi, Portal…"
            class="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white dark:bg-cosmic-void border border-text-light-muted/25 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary focus:outline-none focus:ring-2 focus:ring-gold-light dark:focus:ring-gold-dark"
            @keyup.enter="handleSaveNewPreset"
          />
          <div class="flex justify-end gap-2">
            <button
              type="button"
              class="px-4 py-2 rounded-xl text-xs font-semibold text-text-light-secondary dark:text-text-dark-secondary hover:bg-pearl-mist dark:hover:bg-cosmic-void/60"
              @click="showSavePresetModal = false"
            >
              Cancel
            </button>
            <button
              type="button"
              :disabled="!newPresetName.trim() || isSavingPreset"
              class="px-4 py-2 rounded-xl text-xs font-bold bg-gold-light dark:bg-gold-dark text-text-light-primary dark:text-cosmic-void disabled:opacity-50"
              @click="handleSaveNewPreset"
            >
              {{ isSavingPreset ? "Saving…" : "Save preset" }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Post-session capture modal -->
    <div
      v-if="showPostSessionModal"
      class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
    >
      <div
        class="bg-white dark:bg-stone-800 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-6 max-h-[90vh] overflow-y-auto"
      >
        <h2
          class="text-xl font-semibold text-stone-800 dark:text-stone-100 text-center"
        >
          How was your session?
        </h2>

        <!-- Mood capture -->
        <div v-if="captureMood" class="space-y-2">
          <label
            class="block text-sm font-medium text-stone-600 dark:text-stone-300"
          >
            Mood
          </label>
          <div class="flex justify-center gap-2">
            <button
              v-for="mood in [1, 2, 3, 4, 5]"
              :key="mood"
              class="w-12 h-12 rounded-full text-2xl transition-all"
              :class="
                sessionMood === mood
                  ? 'bg-tada-100 dark:bg-tada-600/30 ring-2 ring-tada-500 scale-110'
                  : 'bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 dark:hover:bg-stone-600'
              "
              @click="sessionMood = mood"
            >
              {{ ["😔", "😐", "🙂", "😊", "🤩"][mood - 1] }}
            </button>
          </div>
        </div>

        <!-- Reflection capture -->
        <div v-if="captureReflection" class="space-y-2">
          <label
            class="block text-sm font-medium text-stone-600 dark:text-stone-300"
          >
            Reflection (optional)
          </label>

          <!-- Text input (collapsible when voice active) -->
          <div v-if="!showVoiceRecorder" class="space-y-2">
            <textarea
              v-model="sessionReflection"
              placeholder="Any thoughts from this session?"
              rows="3"
              class="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-700 text-stone-800 dark:text-stone-100 text-sm resize-none"
            />

            <!-- Show voice button -->
            <button
              type="button"
              class="w-12 h-12 rounded-full bg-green-600 hover:bg-green-700 text-white flex items-center justify-center shadow-lg transition-all"
              aria-label="Record voice reflection"
              @click="showVoiceRecorder = true"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="w-6 h-6"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"
                />
                <path
                  d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"
                />
              </svg>
            </button>
          </div>

          <!-- Voice recorder (auto-starts when shown) -->
          <div v-else class="flex flex-col items-center py-4 space-y-3">
            <p
              v-if="isTranscribing"
              class="text-sm text-indigo-600 dark:text-indigo-400"
            >
              Transcribing...
            </p>
            <VoiceRecorder
              v-else
              mode="journal"
              compact
              autostart
              @complete="handleReflectionVoiceComplete"
              @cancel="showVoiceRecorder = false"
              @error="handleVoiceError"
              @transcription="handleVoiceLiveTranscription"
            />
          </div>

          <!-- Show transcription preview if available -->
          <div
            v-if="voiceTranscription && !showVoiceRecorder"
            class="p-2 bg-indigo-50 dark:bg-indigo-900/20 rounded-lg text-sm text-indigo-700 dark:text-indigo-300"
          >
            🎤 {{ voiceTranscription }}
          </div>
        </div>

        <!-- Bonus Tadas Panel (from voice extraction) -->
        <div
          v-if="extractedBonusTadas.length > 0"
          class="space-y-2 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg border border-amber-200 dark:border-amber-700"
        >
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-medium text-amber-800 dark:text-amber-200">
              ✨ Bonus Ta-Das detected!
            </h3>
            <button
              type="button"
              class="text-xs text-amber-600 dark:text-amber-400 hover:underline"
              @click="dismissBonusTadas"
            >
              Dismiss all
            </button>
          </div>
          <p class="text-xs text-amber-700 dark:text-amber-300 mb-2">
            We heard you mention some accomplishments. Save them too?
          </p>
          <div class="space-y-2">
            <label
              v-for="tada in extractedBonusTadas"
              :key="tada.id"
              class="flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-colors"
              :class="
                tada.selected
                  ? 'bg-amber-100 dark:bg-amber-800/30'
                  : 'bg-white dark:bg-stone-700 opacity-60'
              "
            >
              <input
                type="checkbox"
                :checked="tada.selected"
                class="w-4 h-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                @change="toggleBonusTada(tada.id)"
              />
              <span class="flex-1 text-sm text-stone-800 dark:text-stone-100">
                {{ tada.title }}
              </span>
              <span
                v-if="tada.significance === 'major'"
                class="text-xs px-1.5 py-0.5 rounded bg-amber-200 dark:bg-amber-700 text-amber-800 dark:text-amber-200"
              >
                Major!
              </span>
            </label>
          </div>
        </div>

        <!-- Quality Rating (if detected from voice) -->
        <div
          v-if="extractedQualityRating"
          class="flex items-center gap-2 p-2 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-700"
        >
          <span class="text-lg">{{
            ["😔", "😐", "🙂", "😊", "🤩"][extractedQualityRating - 1]
          }}</span>
          <span class="text-sm text-green-800 dark:text-green-200">
            Quality rating auto-detected from your reflection
          </span>
          <button
            type="button"
            class="ml-auto text-xs text-green-600 dark:text-green-400 hover:underline"
            @click="
              extractedQualityRating = null;
              sessionMood = null;
            "
          >
            Clear
          </button>
        </div>

        <!-- Attachment Placeholder -->
        <div class="flex justify-start">
          <AttachmentPlaceholder />
        </div>

        <!-- Actions -->
        <div class="flex gap-3">
          <button
            class="flex-1 px-4 py-2 rounded-lg bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 dark:hover:bg-stone-600 text-stone-700 dark:text-stone-200 font-medium transition-colors"
            @click="
              showPostSessionModal = false;
              resetTimer();
            "
          >
            Skip
          </button>
          <button
            :disabled="isSaving"
            class="flex-1 px-4 py-2 rounded-lg bg-tada-600 hover:opacity-90 text-stone-900 dark:text-stone-900 font-medium transition-colors disabled:opacity-50"
            @click="saveSession(pendingIncludeOvertime)"
          >
            {{ isSaving ? "Saving..." : "Save" }}
          </button>
        </div>
      </div>
    </div>

    <!-- Save Options Modal (overtime: fixed vs total) -->
    <div
      v-if="showSaveOptionsModal"
      class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
    >
      <div
        class="bg-white dark:bg-stone-800 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-6 max-h-[90vh] overflow-y-auto"
      >
        <h2
          class="text-xl font-semibold text-stone-800 dark:text-stone-100 text-center"
        >
          Save your session
        </h2>

        <p class="text-sm text-stone-600 dark:text-stone-400 text-center">
          You went into overtime! Choose what to save:
        </p>

        <div class="space-y-3">
          <!-- Save total time (default) -->
          <button
            class="w-full px-6 py-4 rounded-xl bg-tada-600 hover:opacity-90 text-stone-900 dark:text-stone-900 font-medium transition-all shadow-md hover:shadow-lg"
            @click="selectSaveOption(true)"
          >
            <div class="flex items-center justify-between">
              <span>Save total time</span>
              <span class="text-sm opacity-80">{{ displayTime }}</span>
            </div>
            <div class="text-xs mt-1 opacity-70">
              Includes overtime (default)
            </div>
          </button>

          <!-- Save fixed amount only -->
          <button
            class="w-full px-6 py-4 rounded-xl bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 dark:hover:bg-stone-600 text-stone-700 dark:text-stone-200 font-medium transition-all"
            @click="selectSaveOption(false)"
          >
            <div class="flex items-center justify-between">
              <span>Save fixed amount only</span>
              <span class="text-sm opacity-80">{{
                formatTime(fixedIntervals.reduce((a, b) => a + b, 0))
              }}</span>
            </div>
            <div class="text-xs mt-1 opacity-70">
              Exclude +{{ overtimeDisplay }}
            </div>
          </button>
        </div>

        <!-- Cancel -->
        <button
          class="w-full px-4 py-2 text-sm text-stone-500 dark:text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition-colors"
          @click="
            showSaveOptionsModal = false;
            startTimer(); // Resume timer if they cancel
          "
        >
          Cancel
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
@keyframes ring-sweep-empty {
  from {
    stroke-dashoffset: 282.743;
  }
  to {
    stroke-dashoffset: 0;
  }
}

.ring-sweep-empty {
  animation: ring-sweep-empty 550ms cubic-bezier(0.4, 0, 0.2, 1) forwards;
}
</style>
