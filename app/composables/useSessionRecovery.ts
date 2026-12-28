/**
 * Session Recovery Composable
 *
 * Persists timed session state to localStorage so interrupted sessions
 * (navigation, phone calls, background suspension) can be recovered on next visit.
 *
 * v0.8 upgrade: distinguishes recent backgrounding (silently resume with a
 * slim banner) from genuinely ambiguous drafts (show calm recovery sheet with
 * the exact wall-clock start window).
 */

import {
  CATEGORY_DEFAULTS,
  SUBCATEGORY_DEFAULTS,
} from "~/utils/categoryDefaults";

const STORAGE_KEY = "tada:session-draft";
const MAX_DRAFT_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
const SILENT_RESUME_MAX_AWAY_MS = 2 * 60 * 60 * 1000; // 2 hours
const SILENT_RESUME_MAX_UNLIMITED_SEC = 3 * 60 * 60; // 3 hours
const PERSIST_INTERVAL_MS = 5_000; // 5 seconds

export type RecoveryKind = "none" | "silent" | "ambiguous";

export interface SessionDraft {
  version: 1;
  sessionId: string;
  sessionStartTime: number;
  elapsedSeconds: number;
  wasPaused: boolean;
  pausedElapsed: number;
  timerMode: "fixed" | "unlimited";
  selectedCategory: string;
  selectedSubcategory: string;
  warmUpSeconds: number;
  practiceUrl: string;
  practiceTitle: string;
  intervals: Array<{
    durationMinutes: number;
    repeats: number;
    bellSound: string;
    activity?: string;
  }>;
  lastSeenAt: number;
  presetId: string | null;
  presetName: string | null;
}

function formatHHMM(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function formatDurationClock(total: number): string {
  const safe = Math.max(0, Math.floor(total));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(hours > 0 ? 2 : 1, "0");
  const ss = String(secs).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function useSessionRecovery() {
  const recoveredDraft = ref<SessionDraft | null>(null);
  const showRecoveryModal = ref(false);
  const recoveryKind = ref<RecoveryKind>("none");

  let periodicInterval: ReturnType<typeof setInterval> | null = null;
  let visibilityHandler: (() => void) | null = null;

  // --- localStorage helpers ---

  function readDraft(): SessionDraft | null {
    if (typeof window === "undefined") return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.version !== 1) return null;
      return parsed as SessionDraft;
    } catch {
      return null;
    }
  }

  function writeDraft(draft: SessionDraft): void {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Quota exceeded or private browsing — degrade gracefully
    }
  }

  // --- Public API ---

  function persistDraft(draft: SessionDraft): void {
    writeDraft(draft);
  }

  function updateDraft(elapsedSeconds: number, isPaused: boolean): void {
    const draft = readDraft();
    if (!draft) return;
    draft.elapsedSeconds = elapsedSeconds;
    draft.wasPaused = isPaused;
    draft.lastSeenAt = Date.now();
    writeDraft(draft);
  }

  function clearDraft(): void {
    if (typeof window === "undefined") return;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    recoveredDraft.value = null;
    showRecoveryModal.value = false;
    recoveryKind.value = "none";
  }

  /**
   * Estimate current elapsed seconds assuming a running draft kept ticking
   * while the app was backgrounded/suspended.
   */
  function estimateLiveElapsed(draft: SessionDraft): number {
    if (draft.wasPaused) return draft.elapsedSeconds;
    const awaySec = Math.max(0, Math.floor((Date.now() - draft.lastSeenAt) / 1000));
    return draft.elapsedSeconds + awaySec;
  }

  /**
   * Inspect any persisted draft and decide whether to resume silently
   * (recent backgrounding while running) or prompt (genuinely ambiguous).
   */
  function checkForRecovery(): RecoveryKind {
    const draft = readDraft();
    if (!draft) {
      recoveryKind.value = "none";
      return "none";
    }

    const now = Date.now();
    const awayMs = Math.max(0, now - draft.lastSeenAt);

    // Auto-discard stale drafts (>24h)
    if (awayMs > MAX_DRAFT_AGE_MS) {
      clearDraft();
      return "none";
    }

    recoveredDraft.value = draft;

    const liveElapsed = estimateLiveElapsed(draft);
    const totalFixedSec = draft.intervals.reduce((sum, int) => {
      const reps = int.repeats === 0 ? 1 : int.repeats;
      return sum + int.durationMinutes * 60 * reps;
    }, 0);

    const plausiblyStillRunning =
      !draft.wasPaused &&
      awayMs < SILENT_RESUME_MAX_AWAY_MS &&
      (draft.timerMode === "fixed"
        ? liveElapsed < totalFixedSec * 2 + 1800
        : liveElapsed < SILENT_RESUME_MAX_UNLIMITED_SEC);

    if (plausiblyStillRunning) {
      recoveryKind.value = "silent";
      showRecoveryModal.value = false;
      return "silent";
    }

    recoveryKind.value = "ambiguous";
    showRecoveryModal.value = true;
    return "ambiguous";
  }

  function startPeriodicUpdates(
    getElapsed: () => number,
    getIsPaused: () => boolean,
  ): void {
    stopPeriodicUpdates();
    periodicInterval = setInterval(() => {
      updateDraft(getElapsed(), getIsPaused());
    }, PERSIST_INTERVAL_MS);
  }

  function stopPeriodicUpdates(): void {
    if (periodicInterval !== null) {
      clearInterval(periodicInterval);
      periodicInterval = null;
    }
  }

  function setupVisibilityHandler(
    getElapsed: () => number,
    getIsPaused: () => boolean,
    onResume?: () => void,
  ): void {
    teardownVisibilityHandler();
    visibilityHandler = () => {
      if (document.visibilityState === "hidden") {
        updateDraft(getElapsed(), getIsPaused());
      } else if (document.visibilityState === "visible" && onResume) {
        onResume();
      }
    };
    document.addEventListener("visibilitychange", visibilityHandler);
  }

  function teardownVisibilityHandler(): void {
    if (visibilityHandler) {
      document.removeEventListener("visibilitychange", visibilityHandler);
      visibilityHandler = null;
    }
  }

  // --- Computed display helpers ---

  const recoveredDisplayTime = computed(() => {
    if (!recoveredDraft.value) return "0:00";
    return formatDurationClock(recoveredDraft.value.elapsedSeconds);
  });

  const recoveredLiveDisplayTime = computed(() => {
    if (!recoveredDraft.value) return "0:00";
    return formatDurationClock(estimateLiveElapsed(recoveredDraft.value));
  });

  const recoveredStartTimeLabel = computed(() => {
    if (!recoveredDraft.value) return "";
    return formatHHMM(recoveredDraft.value.sessionStartTime);
  });

  const recoveredEndTimeLabel = computed(() => {
    if (!recoveredDraft.value) return "";
    const endMs =
      recoveredDraft.value.sessionStartTime +
      recoveredDraft.value.elapsedSeconds * 1000;
    return formatHHMM(endMs);
  });

  const recoveredDescription = computed(() => {
    if (!recoveredDraft.value) return "";
    if (recoveredDraft.value.presetName) return recoveredDraft.value.presetName;
    const { selectedCategory, selectedSubcategory } = recoveredDraft.value;

    const subcatLabel =
      SUBCATEGORY_DEFAULTS[selectedSubcategory]?.label || selectedSubcategory;
    const catLabel =
      CATEGORY_DEFAULTS[selectedCategory]?.label || selectedCategory;

    return subcatLabel !== catLabel
      ? `${subcatLabel} (${catLabel})`
      : catLabel;
  });

  return {
    recoveredDraft: readonly(recoveredDraft),
    showRecoveryModal,
    recoveryKind: readonly(recoveryKind),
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
  };
}
