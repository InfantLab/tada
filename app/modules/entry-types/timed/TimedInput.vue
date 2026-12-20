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
import type { ExtractedTada } from "~/types/extraction";
import type { TimerPreset } from "~/server/db/schema";
import type { EntryInput } from "~/utils/entrySchemas";

// Use unified entry engine composable
const { createEntry, createTadaEntry, isLoading: isSaving } = useEntryEngine();

// Session recovery for interrupted timed entries
const {
  recoveredDraft,
  showRecoveryModal,
  recoveredDisplayTime,
  recoveredDescription,
  persistDraft,
  updateDraft,
  clearDraft,
  checkForRecovery,
  startPeriodicUpdates,
  stopPeriodicUpdates,
  setupVisibilityHandler,
  teardownVisibilityHandler,
} = useSessionRecovery();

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
const customWarmUpSeconds = ref<string>("");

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
  bellSound: string;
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

// Preset state
const selectedPresetId = ref<string | null>(null);
const selectedPresetName = ref<string | null>(null);
const presetPickerRef = ref<InstanceType<
  typeof import("~/components/TimerPresetPicker.vue").default
> | null>(null);

const startBell = ref("bell");
const milestoneFired = ref<Set<number>>(new Set()); // Track which milestones have fired
const showSettings = ref(false);
const showPresetSelector = ref(false); // New accordion for preset selection
const wakeLock = ref<WakeLockSentinel | null>(null);
const expandedIntervalIndex = ref(0); // Which interval accordion is open
const noIntervalBells = ref(false); // Unlimited timer with no interval bells
const warmUpCountdown = ref(0); // For displaying countdown during warm-up

// Check if interval at index is disabled (after a "forever" interval)
function isIntervalDisabled(idx: number): boolean {
  for (let i = 0; i < idx; i++) {
    if (intervals.value[i]?.repeats === 0) {
      return true;
    }
  }
  return false;
}

// Get interval summary for collapsed view
function getIntervalSummary(int: TimerInterval): string {
  if (int.repeats === 0) {
    return `${int.durationMinutes}m bells (unlimited)`;
  }
  const total = int.durationMinutes * int.repeats;
  return `${int.durationMinutes}m × ${int.repeats} = ${total}m total`;
}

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
const currentEmoji = computed(() => {
  return getSubcategoryEmoji(selectedCategory.value, selectedSubcategory.value);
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

  const modeLabel = timerMode.value === "fixed" ? "Fixed" : "Unlimited";
  const intervalInfo = intervals.value[0]?.durationMinutes
    ? `${intervals.value[0].durationMinutes}min intervals`
    : "";

  return `${catLabel} • ${modeLabel}${
    intervalInfo ? ` • ${intervalInfo}` : ""
  }`;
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

// When category changes, reset subcategory to first option
watch(selectedCategory, (newCategory) => {
  const subs = getSubcategoriesForCategory(newCategory);
  if (subs.length > 0 && subs[0]) {
    selectedSubcategory.value = subs[0].slug;
  } else {
    // Fallback if category has no subcategories
    console.warn(`Category ${newCategory} has no subcategories defined`);
    selectedSubcategory.value = newCategory; // Use category slug as fallback
  }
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
// Load settings from localStorage
onMounted(async () => {
  // Wait for component to fully mount
  await nextTick();

  try {
    const saved = localStorage.getItem("tada-settings");
    if (saved) {
      const settings = JSON.parse(saved);
      // Global post-session capture settings
      if (typeof settings.captureMood === "boolean") {
        captureMood.value = settings.captureMood;
      }
      if (typeof settings.captureReflection === "boolean") {
        captureReflection.value = settings.captureReflection;
      }

      // Load last used preset
      if (settings.lastPresetId) {
        console.log("[Sessions] Loading last preset:", settings.lastPresetId);
        try {
          const response = await $fetch<TimerPreset[]>("/api/presets");
          console.log(
            "[Sessions] API response type:",
            typeof response,
            "isArray:",
            Array.isArray(response),
          );
          console.log("[Sessions] API response:", response);

          const presets = Array.isArray(response) ? response : [];
          console.log(
            "[Sessions] Available presets:",
            presets.map((p) => ({ id: p.id, name: p.name })),
          );
          const lastPreset = presets.find(
            (p) => p.id === settings.lastPresetId,
          );
          console.log(
            "[Sessions] Found preset:",
            lastPreset?.name,
            "ID:",
            lastPreset?.id,
          );
          if (lastPreset) {
            selectedPresetId.value = lastPreset.id;
            console.log(
              "[Sessions] About to call handlePresetSelect with:",
              lastPreset.name,
            );
            handlePresetSelect(lastPreset);
            console.log(
              "[Sessions] Preset applied, selectedPresetName is now:",
              selectedPresetName.value,
            );
          } else {
            console.warn(
              "[Sessions] No preset found with ID:",
              settings.lastPresetId,
            );
          }
        } catch (err) {
          console.error("Failed to load last preset:", err);
        }
      } else {
        console.log("[Sessions] No lastPresetId in settings");
      }
    } else {
      console.log("[Sessions] No tada-settings in localStorage");
    }
  } catch (error) {
    console.error("Failed to load timer settings:", error);
  }

  // Check for interrupted session draft
  checkForRecovery();
});

// Bell sounds
const bellSounds = [
  { value: "bell", label: "Bell" },
  { value: "chime", label: "Chime" },
  { value: "gong", label: "Gong" },
  { value: "gong2", label: "Gong 2" },
  { value: "cymbal", label: "Cymbal" },
  { value: "silence", label: "None" },
];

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

// Progress within current interval (0-100%), resets each interval
const intervalProgress = computed(() => {
  if (timerMode.value === "fixed") {
    const intrvls =
      fixedIntervals.value.length > 0
        ? fixedIntervals.value
        : [targetMinutes.value * 60];
    const cumulative = buildCumulativeTargets(intrvls);
    const prevTarget =
      nextIntervalIndex.value > 0
        ? (cumulative[nextIntervalIndex.value - 1] ?? 0)
        : 0;
    const currentTarget =
      cumulative[nextIntervalIndex.value] ??
      cumulative[cumulative.length - 1] ??
      0;
    const intervalLength = (currentTarget ?? 0) - (prevTarget ?? 0);
    const elapsedInInterval = elapsedSeconds.value - (prevTarget ?? 0);

    // During overtime, continue showing progress within the last interval duration
    // This creates a looping circle animation effect
    if (isOvertime.value && intervalLength > 0) {
      const overtimeProgress =
        ((overtimeSeconds.value % intervalLength) / intervalLength) * 100;
      return overtimeProgress;
    }

    // Calculate base progress
    const progress = Math.min(100, (elapsedInInterval / intervalLength) * 100);

    return progress;
  }
  // Unlimited: progress within current celebration interval
  const intervalSecs = milestoneInterval.value * 60;
  const elapsedInInterval = elapsedSeconds.value % intervalSecs;
  const progress = (elapsedInInterval / intervalSecs) * 100;

  // Similar transition effect for milestone intervals

  return progress;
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

  const soundFiles: Record<string, string> = {
    bell: "/sounds/bell.mp3",
    chime: "/sounds/chime.mp3",
    gong: "/sounds/gong.mp3",
    gong2: "/sounds/gong2.mp3",
    cymbal: "/sounds/cymbal.mp3",
  };

  try {
    const audio = new Audio(soundFiles[bellToPlay]);
    audio.play().catch(() => {
      console.log("Bell sound failed to play");
    });
  } catch {
    console.log("Audio not available");
  }
}

// Preview bell sound when selecting
function previewBellSound(soundValue: string) {
  if (soundValue === "silence") return;

  const soundFiles: Record<string, string> = {
    bell: "/sounds/bell.mp3",
    chime: "/sounds/chime.mp3",
    gong: "/sounds/gong.mp3",
    gong2: "/sounds/gong2.mp3",
    cymbal: "/sounds/cymbal.mp3",
  };

  try {
    const audio = new Audio(soundFiles[soundValue]);
    audio.play().catch(() => {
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

function handleRecoveryResume() {
  const draft = recoveredDraft.value;
  if (!draft) return;

  // The crashed session's own sessionId is about to be replaced below, so
  // cancel its native alarms now — otherwise they're orphaned in AlarmManager
  // and fire alongside the newly-scheduled bells (duplicate bells).
  if (draft.sessionId) void notifications.cancel(draft.sessionId);

  // Restore session configuration from draft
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
    customDuration: "",
  }));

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

  // Resume from accumulated elapsed time
  pausedElapsed.value = draft.elapsedSeconds;
  elapsedSeconds.value = draft.elapsedSeconds;
  sessionStartTime.value = Date.now();
  sessionWallStart.value = draft.sessionStartTime;
  sessionId.value = newSessionId();

  // Re-persist and start updates
  persistDraft({ ...draft, sessionId: sessionId.value, lastSeenAt: Date.now() });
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

// Preset handling

function handlePresetSelect(preset: TimerPreset) {
  console.log("[Sessions] Selecting preset:", preset.id, preset.name);
  // Store preset name for headline
  selectedPresetName.value = preset.name;

  // Save to localStorage as last used preset
  try {
    const saved = localStorage.getItem("tada-settings") || "{}";
    const settings = JSON.parse(saved);
    settings.lastPresetId = preset.id;
    localStorage.setItem("tada-settings", JSON.stringify(settings));
    console.log("[Sessions] Saved preset to localStorage:", preset.id);
  } catch (error) {
    console.error("Failed to save last preset:", error);
  }

  // Apply preset settings
  selectedCategory.value = preset.category || "mindfulness";
  selectedSubcategory.value = preset.subcategory || "sitting";

  // Determine timer mode based on duration
  if (preset.durationSeconds) {
    timerMode.value = "fixed";
    targetMinutes.value = Math.floor(preset.durationSeconds / 60);
  } else {
    timerMode.value = "unlimited";
  }

  // Apply bell config if present
  if (preset.bellConfig) {
    if (preset.bellConfig.startBell) {
      startBell.value = preset.bellConfig.startBell.replace(".mp3", "");
    }
    if (
      preset.bellConfig.intervalBells &&
      Array.isArray(preset.bellConfig.intervalBells)
    ) {
      intervals.value = preset.bellConfig.intervalBells.map((int) => ({
        durationMinutes: int.minutes,
        repeats: int.repeats ?? 1, // Use saved repeats or default to 1
        bellSound: int.sound || "bell.mp3",
        customDuration: "",
      }));
    }
  }

  // Collapse preset selector after selection, expand settings for customization
  showPresetSelector.value = false;
}

function openSavePresetDialog() {
  if (!presetPickerRef.value) return;

  // Check if any interval is "Forever" (repeats=0) - this means unlimited mode
  const hasForeverInterval = intervals.value.some((int) => int.repeats === 0);

  // Calculate total duration from intervals (only if no "Forever" interval)
  let durationSeconds: number | null = null;
  if (!hasForeverInterval && timerMode.value === "fixed") {
    durationSeconds = intervals.value.reduce(
      (sum, int) => sum + int.durationMinutes * 60 * int.repeats,
      0,
    );
  }

  // Gather current settings - matching schema structure
  const presetData = {
    category: selectedCategory.value,
    subcategory: selectedSubcategory.value,
    durationSeconds,
    bellConfig: {
      startBell: startBell.value + ".mp3",
      endBell: startBell.value + ".mp3",
      intervalBells: intervals.value
        .filter((int) => int.durationMinutes > 0)
        .map((int) => ({
          minutes: int.durationMinutes,
          sound: int.bellSound,
          repeats: int.repeats, // Include repeats for preset restoration
        })),
    },
    backgroundAudio: null,
    isDefault: false,
  };

  presetPickerRef.value.openSaveDialog(presetData);
}

// Cleanup on unmount
onUnmounted(() => {
  if (timerInterval.value) {
    clearInterval(timerInterval.value);
  }
  stopPeriodicUpdates();
  teardownVisibilityHandler();
  cancelScheduledBells();
  releaseWakeLock();
});
</script>

<template>
  <div class="flex flex-col items-center justify-center min-h-[70vh]">
    <!-- Large emoji display during timer -->
    <div v-if="isRunning" class="text-6xl mb-4 animate-pulse">
      {{ currentEmoji }}
    </div>

    <!-- HEADLINE: Current Timer Name & Description (only when not running) -->
    <div v-if="!isRunning" class="w-full max-w-md px-4 mb-6 text-center">
      <div class="flex items-center justify-center gap-3 mb-2">
        <span class="text-3xl">{{ currentEmoji }}</span>
        <h1 class="text-2xl font-semibold text-stone-800 dark:text-stone-100">
          {{ currentPresetName }}
        </h1>
      </div>
      <p class="text-sm text-stone-500 dark:text-stone-400 mb-1">
        {{ currentPresetDescription }}
      </p>
      <HelpLink search="timer" label="Need help?" />
    </div>

    <!-- SECTION 1: Preset Selector Accordion (only when not running) -->
    <div v-if="!isRunning" class="w-full max-w-md px-4 mb-4">
      <button
        class="w-full flex items-center justify-between px-4 py-3 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors"
        @click="showPresetSelector = !showPresetSelector"
      >
        <div class="flex items-center gap-2">
          <span class="text-lg">⏱️</span>
          <span class="text-sm font-medium text-stone-700 dark:text-stone-300">
            Choose Timer Preset
          </span>
        </div>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-5 w-5 text-stone-500 dark:text-stone-400 transition-transform"
          :class="{ 'rotate-180': showPresetSelector }"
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

      <!-- Preset Selector Panel -->
      <div
        v-show="showPresetSelector"
        class="mt-2 p-4 rounded-lg bg-stone-50 dark:bg-stone-800/50"
      >
        <TimerPresetPicker
          ref="presetPickerRef"
          v-model="selectedPresetId"
          @select="handlePresetSelect"
        />
      </div>
    </div>

    <!-- SECTION 2: Timer Settings Accordion (only when not running) -->
    <div v-if="!isRunning" class="w-full max-w-md px-4 mb-6">
      <button
        class="w-full flex items-center justify-between px-4 py-3 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors"
        @click="showSettings = !showSettings"
      >
        <div class="flex items-center gap-2">
          <span class="text-lg">⚙️</span>
          <span class="text-sm font-medium text-stone-700 dark:text-stone-300">
            Timer Settings
          </span>
        </div>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-5 w-5 text-stone-500 dark:text-stone-400 transition-transform"
          :class="{ 'rotate-180': showSettings }"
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

      <!-- Settings Panel -->
      <div
        v-show="showSettings"
        class="mt-2 p-4 rounded-lg bg-stone-50 dark:bg-stone-800/50 space-y-5"
      >
        <!-- Category selector -->
        <div>
          <label
            class="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-2"
          >
            Category
          </label>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="cat in categoryOptions"
              :key="cat.value"
              class="px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5"
              :class="
                selectedCategory === cat.value
                  ? 'ring-2 ring-offset-2 dark:ring-offset-stone-900'
                  : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600'
              "
              :style="
                selectedCategory === cat.value
                  ? {
                      backgroundColor: cat.color + '20',
                      color: cat.color,
                      borderColor: cat.color,
                    }
                  : {}
              "
              @click="selectedCategory = cat.value"
            >
              <span>{{ cat.icon }}</span>
              <span>{{ cat.label }}</span>
            </button>
          </div>
        </div>

        <!-- Subcategory selector -->
        <div>
          <label
            class="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-2"
          >
            Activity Type
          </label>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="cat in subcategoryOptions"
              :key="cat.value"
              class="px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5"
              :class="
                selectedSubcategory === cat.value
                  ? 'bg-tada-100/30 dark:bg-tada-600/20 text-tada-700 dark:text-tada-300 ring-2 ring-tada-500 dark:ring-tada-500'
                  : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600'
              "
              @click="selectedSubcategory = cat.value"
            >
              <span>{{ cat.icon }}</span>
              <span>{{ cat.label }}</span>
            </button>
          </div>
        </div>

        <!-- Practice URL (optional) -->
        <div>
          <label
            class="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-2"
          >
            Practice Link
            <span class="text-stone-400 font-normal">(optional)</span>
          </label>
          <div class="flex gap-2">
            <input
              v-model="practiceUrl"
              type="url"
              placeholder="YouTube, Insight Timer, Spotify..."
              class="flex-1 px-3 py-2 rounded-lg text-sm border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-700 text-stone-800 dark:text-stone-100 placeholder-stone-400"
            />
            <button
              v-if="practiceUrl"
              type="button"
              class="px-3 py-2 rounded-lg text-sm bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600"
              title="Clear"
              @click="
                practiceUrl = '';
                practiceTitle = '';
                practiceMetadata = null;
              "
            >
              ✕
            </button>
          </div>

          <!-- Link Preview -->
          <div
            v-if="isFetchingLinkPreview"
            class="mt-2 flex items-center gap-2 text-sm text-stone-500"
          >
            <div
              class="animate-spin h-4 w-4 border-2 border-stone-300 border-t-transparent rounded-full"
            ></div>
            <span>Fetching preview...</span>
          </div>
          <div v-else-if="practiceMetadata" class="mt-2">
            <PracticeLinkPreview
              :url="practiceUrl"
              :metadata="practiceMetadata"
              compact
            />
          </div>

          <!-- Title override (only show if no auto-title or user wants to edit) -->
          <input
            v-if="
              practiceUrl &&
              (!practiceMetadata?.title ||
                practiceTitle !== practiceMetadata?.title)
            "
            v-model="practiceTitle"
            type="text"
            placeholder="Title (optional - auto-detected if available)"
            class="mt-2 w-full px-3 py-2 rounded-lg text-sm border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-700 text-stone-800 dark:text-stone-100 placeholder-stone-400"
          />
        </div>

        <hr class="border-stone-200 dark:border-stone-700" />

        <!-- Warm-up selector -->
        <div>
          <label
            class="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-2"
            >Warm-up</label
          >
          <div class="flex flex-wrap gap-2">
            <button
              v-for="sec in [0, 5, 10, 20]"
              :key="sec"
              class="px-2 py-1 rounded text-xs font-medium transition-colors"
              :class="
                warmUpSeconds === sec && !customWarmUpSeconds
                  ? 'bg-tada-100/30 dark:bg-tada-600/20 text-tada-700 dark:text-tada-300'
                  : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600'
              "
              @click="
                warmUpSeconds = sec;
                customWarmUpSeconds = '';
              "
            >
              {{ sec === 0 ? "None" : sec + "s" }}
            </button>
            <input
              v-model="customWarmUpSeconds"
              type="number"
              placeholder="Custom"
              min="0"
              class="w-16 px-2 py-1 rounded text-xs border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-700 text-stone-800 dark:text-stone-100"
              @input="warmUpSeconds = parseInt(customWarmUpSeconds) || 0"
            />
          </div>
        </div>

        <!-- Start Bell -->
        <div>
          <label
            class="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-2"
            >Start Bell</label
          >
          <div class="flex flex-wrap gap-2">
            <button
              v-for="sound in bellSounds"
              :key="sound.value"
              class="px-2 py-1 rounded text-xs font-medium transition-colors"
              :class="
                startBell === sound.value
                  ? 'bg-tada-100/30 dark:bg-tada-600/20 text-tada-700 dark:text-tada-300'
                  : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600'
              "
              @click="
                startBell = sound.value;
                previewBellSound(sound.value);
              "
            >
              {{ sound.label }}
            </button>
          </div>
        </div>

        <!-- Intervals section -->
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <label
              class="block text-xs font-medium text-stone-600 dark:text-stone-300"
              >Intervals</label
            >
            <!-- No bells toggle -->
            <button
              class="text-xs transition-colors"
              :class="
                noIntervalBells
                  ? 'text-tada-600 dark:text-tada-400'
                  : 'text-stone-400 dark:text-stone-500 hover:text-stone-600 dark:hover:text-stone-300'
              "
              @click="noIntervalBells = !noIntervalBells"
            >
              {{ noIntervalBells ? "🔕 No bells" : "🔔 With bells" }}
            </button>
          </div>

          <!-- Interval accordion rows -->
          <div
            class="space-y-2"
            :class="{ 'opacity-40 pointer-events-none': noIntervalBells }"
          >
            <div
              v-for="(int, idx) in intervals"
              :key="idx"
              class="rounded-lg bg-stone-100 dark:bg-stone-700/50 overflow-hidden transition-opacity"
              :class="{
                'opacity-40 pointer-events-none': isIntervalDisabled(idx),
              }"
            >
              <!-- Accordion header (always visible) -->
              <button
                class="w-full px-3 py-2 flex items-center justify-between text-left"
                @click="
                  expandedIntervalIndex =
                    expandedIntervalIndex === idx ? -1 : idx
                "
              >
                <div class="flex items-center gap-2">
                  <span
                    class="text-xs font-medium text-stone-500 dark:text-stone-400"
                    >{{ idx + 1 }}.</span
                  >
                  <span class="text-xs text-stone-700 dark:text-stone-200">{{
                    getIntervalSummary(int)
                  }}</span>
                </div>
                <div class="flex items-center gap-2">
                  <span
                    v-if="intervals.length > 1"
                    class="text-xs text-stone-400 hover:text-red-500"
                    @click.stop="intervals.splice(idx, 1)"
                    >×</span
                  >
                  <svg
                    class="w-4 h-4 text-stone-400 transition-transform"
                    :class="{ 'rotate-180': expandedIntervalIndex === idx }"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>
                </div>
              </button>

              <!-- Accordion content (expanded) -->
              <div
                v-show="expandedIntervalIndex === idx"
                class="px-3 pb-3 space-y-3 border-t border-stone-200 dark:border-stone-600"
              >
                <!-- Duration selector -->
                <div class="pt-2">
                  <label
                    class="block text-xs text-stone-500 dark:text-stone-400 mb-1"
                    >Duration</label
                  >
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      v-for="mins in [3, 5, 6, 10, 15, 20, 30]"
                      :key="mins"
                      class="px-2 py-1 rounded text-xs font-medium transition-colors"
                      :class="
                        int.durationMinutes === mins && !int.customDuration
                          ? 'bg-tada-100/30 dark:bg-tada-600/20 text-tada-700 dark:text-tada-300'
                          : 'bg-white dark:bg-stone-600 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-500'
                      "
                      @click="
                        int.durationMinutes = mins;
                        int.customDuration = '';
                      "
                    >
                      {{ mins }}m
                    </button>
                    <input
                      v-model="int.customDuration"
                      type="number"
                      placeholder="Custom"
                      min="1"
                      class="w-16 px-2 py-1 rounded text-xs border border-stone-300 dark:border-stone-500 bg-white dark:bg-stone-600 text-stone-800 dark:text-stone-100"
                      @input="
                        int.durationMinutes =
                          parseInt(int.customDuration) || int.durationMinutes
                      "
                    />
                  </div>
                </div>

                <!-- Repeats selector -->
                <div>
                  <label
                    class="block text-xs text-stone-500 dark:text-stone-400 mb-1"
                    >Repeats</label
                  >
                  <div class="flex items-center gap-2">
                    <button
                      class="px-2 py-1 rounded text-xs font-medium transition-colors"
                      :class="
                        int.repeats === 0
                          ? 'bg-tada-100/30 dark:bg-tada-600/20 text-tada-700 dark:text-tada-300'
                          : 'bg-white dark:bg-stone-600 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-500'
                      "
                      @click="int.repeats = 0"
                    >
                      Forever
                    </button>
                    <div class="flex items-center gap-1">
                      <input
                        :value="int.repeats || ''"
                        type="number"
                        min="1"
                        placeholder="×"
                        class="w-12 px-2 py-1 rounded text-xs border border-stone-300 dark:border-stone-500 bg-white dark:bg-stone-600 text-stone-800 dark:text-stone-100 text-center"
                        @input="
                          int.repeats =
                            parseInt(
                              ($event.target as HTMLInputElement).value,
                            ) || 0
                        "
                      />
                      <span class="text-xs text-stone-500 dark:text-stone-400"
                        >times</span
                      >
                    </div>
                  </div>
                </div>

                <!-- End Bell -->
                <div>
                  <label
                    class="block text-xs text-stone-500 dark:text-stone-400 mb-1"
                    >End Bell</label
                  >
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      v-for="sound in bellSounds"
                      :key="sound.value"
                      class="px-2 py-1 rounded text-xs font-medium transition-colors"
                      :class="
                        int.bellSound === sound.value
                          ? 'bg-tada-100/30 dark:bg-tada-600/20 text-tada-700 dark:text-tada-300'
                          : 'bg-white dark:bg-stone-600 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-500'
                      "
                      @click="
                        int.bellSound = sound.value;
                        previewBellSound(sound.value);
                      "
                    >
                      {{ sound.label }}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Add interval button -->
            <button
              v-if="!intervals.some((i) => i.repeats === 0)"
              class="w-full px-3 py-2 rounded-lg border-2 border-dashed border-stone-300 dark:border-stone-600 text-xs font-medium text-stone-500 dark:text-stone-400 hover:border-tada-500 hover:text-tada-600 dark:hover:border-tada-400 dark:hover:text-tada-400 transition-colors"
              @click="
                intervals.push({
                  durationMinutes: 10,
                  repeats: 1,
                  bellSound: 'bell',
                  customDuration: '',
                });
                expandedIntervalIndex = intervals.length - 1;
              "
            >
              + Add Interval
            </button>
          </div>
        </div>

        <!-- End of session options (styled as toggles) -->
        <div
          class="pt-2 border-t border-stone-200 dark:border-stone-700 space-y-3"
        >
          <div class="flex items-center justify-between">
            <span class="text-xs text-stone-600 dark:text-stone-300"
              >Ending Reflection</span
            >
            <button
              class="relative w-10 h-5 rounded-full transition-colors"
              :class="
                captureReflection
                  ? 'bg-tada-600'
                  : 'bg-stone-300 dark:bg-stone-600'
              "
              @click="captureReflection = !captureReflection"
            >
              <span
                class="absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform"
                :class="{ 'translate-x-5': captureReflection }"
              />
            </button>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-xs text-stone-600 dark:text-stone-300"
              >Ending Mood</span
            >
            <button
              class="relative w-10 h-5 rounded-full transition-colors"
              :class="
                captureMood ? 'bg-tada-600' : 'bg-stone-300 dark:bg-stone-600'
              "
              @click="captureMood = !captureMood"
            >
              <span
                class="absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform"
                :class="{ 'translate-x-5': captureMood }"
              />
            </button>
          </div>
        </div>

        <!-- Save as Preset button -->
        <button
          class="w-full py-2.5 rounded-lg border-2 border-dashed border-stone-300 dark:border-stone-600 text-sm font-medium text-stone-500 dark:text-stone-400 hover:border-tada-500 hover:text-tada-600 dark:hover:border-tada-400 dark:hover:text-tada-400 transition-colors"
          @click="openSavePresetDialog"
        >
          💾 Save as Preset
        </button>
      </div>
    </div>

    <!-- Timer display -->
    <div class="relative mb-8 flex flex-col items-center justify-center">
      <!-- Progress ring (fills per interval, resets) -->
      <svg class="w-64 h-64 transform -rotate-90" viewBox="0 0 100 100">
        <!-- Background circle (empty state) -->
        <circle
          class="text-stone-200 dark:text-stone-700"
          stroke="currentColor"
          stroke-width="4"
          fill="none"
          r="45"
          cx="50"
          cy="50"
        />
        <!-- Progress circle (fills clockwise as time elapses) -->
        <circle
          :key="`interval-${nextIntervalIndex}`"
          class="text-tada-500 dark:text-tada-400 transition-all duration-300"
          stroke="currentColor"
          stroke-width="4"
          stroke-linecap="round"
          fill="none"
          r="45"
          cx="50"
          cy="50"
          :stroke-dasharray="283"
          :stroke-dashoffset="
            283 - (Math.min(100, intervalProgress) / 100) * 283
          "
        />
      </svg>

      <!-- Time display (centered on ring) -->
      <div class="absolute inset-0 flex flex-col items-center justify-center">
        <span
          v-if="isWarmingUp"
          class="font-mono font-light tracking-tight text-5xl text-stone-500 dark:text-stone-400"
        >
          -{{ warmUpCountdown }}
        </span>
        <span
          v-else
          class="font-mono font-light tracking-tight text-5xl text-stone-800 dark:text-stone-100"
        >
          {{ displayTime }}
        </span>
        <div v-if="!isWarmingUp" class="flex items-center gap-3 mt-1">
          <span class="text-xs text-stone-500 dark:text-stone-400"
            >elapsed</span
          >
          <span
            v-if="ringsCount > 0"
            class="text-xs text-stone-500 dark:text-stone-400"
            >🔔 {{ ringsCount }}</span
          >
        </div>
        <div
          v-if="isWarmingUp"
          class="mt-1 text-xs text-stone-500 dark:text-stone-400"
        >
          settling in…
        </div>
        <div
          v-if="isOvertime"
          class="mt-1 text-xs text-stone-500 dark:text-stone-400"
        >
          +{{ overtimeDisplay }} overtime
        </div>
      </div>
    </div>

    <!-- Controls -->
    <div class="flex gap-4">
      <!-- Not running state -->
      <template v-if="!isRunning">
        <button
          aria-label="Start timer"
          class="w-20 h-20 rounded-full bg-tada-600 hover:opacity-90 text-stone-900 dark:bg-tada-600 dark:text-stone-900 dark:hover:opacity-90 flex items-center justify-center shadow-lg transition-colors"
          @click="startTimer"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-10 w-10"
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
          :aria-label="isPaused ? 'Resume timer' : 'Pause timer'"
          class="w-16 h-16 rounded-full bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 dark:hover:bg-stone-600 text-stone-700 dark:text-stone-200 flex items-center justify-center shadow transition-colors"
          @click="isPaused ? resumeTimer() : pauseTimer()"
        >
          <svg
            v-if="!isPaused"
            xmlns="http://www.w3.org/2000/svg"
            class="h-8 w-8"
            fill="currentColor"
            viewBox="0 0 24 24"
          >
            <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
          </svg>
          <svg
            v-else
            xmlns="http://www.w3.org/2000/svg"
            class="h-8 w-8"
            fill="currentColor"
            viewBox="0 0 24 24"
          >
            <path d="M8 5v14l11-7z" />
          </svg>
        </button>

        <!-- Stop / Save -->
        <button
          aria-label="Stop and save"
          :disabled="isSaving"
          class="w-20 h-20 rounded-full bg-tada-600 hover:opacity-90 text-stone-900 dark:bg-tada-600 dark:text-stone-900 dark:hover:opacity-90 disabled:bg-stone-300 disabled:cursor-not-allowed flex items-center justify-center shadow-lg transition-colors"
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
              stroke-width="2"
              d="M5 13l4 4L19 7"
            />
          </svg>
          <div
            v-else
            class="animate-spin rounded-full h-8 w-8 border-2 border-white border-t-transparent"
          />
        </button>

        <!-- Reset -->
        <button
          class="w-16 h-16 rounded-full bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 dark:hover:bg-stone-600 text-stone-700 dark:text-stone-200 flex items-center justify-center shadow transition-colors"
          @click="resetTimer"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-8 w-8"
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

    <!-- Session recovery modal -->
    <div
      v-if="showRecoveryModal"
      class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
    >
      <div
        class="bg-white dark:bg-stone-800 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-6"
      >
        <h2
          class="text-xl font-semibold text-stone-800 dark:text-stone-100 text-center"
        >
          Session interrupted
        </h2>

        <p class="text-sm text-stone-600 dark:text-stone-400 text-center">
          You had a
          <strong class="text-stone-800 dark:text-stone-100">{{
            recoveredDescription
          }}</strong>
          session in progress.
        </p>

        <div class="text-center">
          <span class="font-mono text-3xl text-stone-800 dark:text-stone-100">
            {{ recoveredDisplayTime }}
          </span>
          <p class="text-xs text-stone-500 dark:text-stone-400 mt-1">
            elapsed
          </p>
        </div>

        <div class="space-y-3">
          <button
            class="w-full px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-medium transition-all shadow-md"
            @click="handleRecoveryResume"
          >
            Resume session
          </button>

          <button
            class="w-full px-6 py-3 rounded-xl bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 dark:hover:bg-stone-600 text-stone-700 dark:text-stone-200 font-medium transition-all"
            @click="handleRecoverySave"
          >
            Save {{ recoveredDisplayTime }} and complete
          </button>

          <button
            class="w-full px-4 py-2 text-sm text-stone-500 dark:text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition-colors"
            @click="handleRecoveryDiscard"
          >
            Discard session
          </button>
        </div>
      </div>
    </div>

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
