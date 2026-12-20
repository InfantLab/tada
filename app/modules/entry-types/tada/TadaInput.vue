<script setup lang="ts">
/**
 * TadaInput — Core input component for the ta-da entry type module.
 *
 * Features:
 * - Single and multi ta-da entry
 * - Voice input with LLM extraction
 * - Celebration animation on save
 * - Category/subcategory selection
 * - Emoji customization
 * - Recent ta-das list
 */
import { CATEGORY_DEFAULTS } from "~/utils/categoryDefaults";
import type { Attachment, Entry } from "~/server/db/schema";
import type { TranscriptionResult, VoiceRecordingStatus } from "~/types/voice";
import type { ExtractedTada } from "~/types/extraction";
import type { EntryInput } from "~/utils/entrySchemas";
import type { PendingPhoto } from "~/components/PhotoPickerStrip.vue";
import { logError } from "~/utils/errorHandling";
import {
  formatEntryTimestamp,
  groupEntriesByTimeBucket,
} from "~/utils/timePassage";

// Use unified entry engine for main entry creation
const { createEntry, isLoading: isSubmitting } = useEntryEngine();
// Keep useEntrySave for voice-specific methods until migration
const { createBatchTadas } = useEntrySave();
const {
  uploadPhotosForEntry,
  fetchAttachmentsByEntryIds,
  isUploading: isUploadingPhotos,
} = useAttachments();
const { success: showSuccess, error: showError } = useToast();

// Voice composables
const transcription = useTranscription();
const llmStructure = useLLMStructure();

// Voice state
const showVoicePanel = ref(false);
const isRecording = ref(false);
const showTadaChecklist = ref(false);
const currentTranscription = ref<TranscriptionResult | null>(null);
const extractedTadas = ref<ExtractedTada[]>([]);
const recordingDuration = ref(0);
const voiceStatus = ref<VoiceRecordingStatus>("idle");
const liveTranscriptionText = ref("");

// User preferences for custom emojis & merged subcategories
const { loadPreferences, getMergedSubcategories, addCustomSubcategory } =
  usePreferences();

// Ta-Da! history (always visible below the capture card, with cursor pagination)
const recentTadas = ref<Entry[]>([]);
const totalTadaCount = ref<number | null>(null);
const nextCursor = ref<string | null>(null);
const hasMoreHistory = ref(false);
const isLoadingHistory = ref(true);
const isLoadingMoreHistory = ref(false);
const pendingPhotos = ref<PendingPhoto[]>([]);
const attachmentsByEntry = ref<Record<string, Attachment[]>>({});

// Load preferences and last used defaults on mount
onMounted(async () => {
  loadPreferences();
  loadLastUsedDefaults();
  await fetchRecentTadas();
});

// Fetch Ta-Da! entries from API (initial load)
async function fetchRecentTadas() {
  try {
    isLoadingHistory.value = true;
    const data = await $fetch<{
      entries: Entry[];
      nextCursor: string | null;
      hasMore: boolean;
      totalCount?: number;
    }>("/api/entries", {
      query: { type: "tada", limit: 25, includeTotal: "1" },
    });
    recentTadas.value = data.entries;
    totalTadaCount.value =
      typeof data.totalCount === "number" ? data.totalCount : null;
    nextCursor.value = data.nextCursor;
    hasMoreHistory.value = data.hasMore;
    attachmentsByEntry.value = await fetchAttachmentsByEntryIds(
      recentTadas.value.map((e) => e.id),
    );
  } catch (err: unknown) {
    logError("tada.fetchRecentTadas", err);
    recentTadas.value = [];
    totalTadaCount.value = null;
    nextCursor.value = null;
    hasMoreHistory.value = false;
  } finally {
    isLoadingHistory.value = false;
  }
}

// Load older Ta-Da! entries inline
async function loadMoreTadas() {
  if (isLoadingMoreHistory.value || !hasMoreHistory.value || !nextCursor.value) {
    return;
  }
  try {
    isLoadingMoreHistory.value = true;
    const data = await $fetch<{
      entries: Entry[];
      nextCursor: string | null;
      hasMore: boolean;
    }>("/api/entries", {
      query: { type: "tada", limit: 25, cursor: nextCursor.value },
    });
    recentTadas.value = [...recentTadas.value, ...data.entries];
    nextCursor.value = data.nextCursor;
    hasMoreHistory.value = data.hasMore;
    const moreAttachments = await fetchAttachmentsByEntryIds(
      data.entries.map((e) => e.id),
    );
    if (Object.keys(moreAttachments).length > 0) {
      attachmentsByEntry.value = {
        ...attachmentsByEntry.value,
        ...moreAttachments,
      };
    }
  } catch (err: unknown) {
    logError("tada.loadMoreTadas", err);
  } finally {
    isLoadingMoreHistory.value = false;
  }
}

// Auto-grow textarea as user types
function autoGrow() {
  const textarea = notesTextarea.value;
  if (textarea) {
    textarea.style.height = "auto";
    textarea.style.height =
      Math.min(textarea.scrollHeight, window.innerHeight * 0.5) + "px";
  }
}

// Form state - support multiple ta-das
const title = ref("");
const notes = ref("");
const notesTextarea = ref<HTMLTextAreaElement | null>(null);

// Multi-ta-da mode: when user enters multiple lines or uses voice
const multiTadaMode = ref(false);
const multiTadaList = ref<
  Array<{ title: string; notes: string; emoji: string; category?: string; subcategory: string }>
>([]);

// Celebration state
const showCelebration = ref(false);

// Emoji picker state — explicit override takes priority, else Type emoji, else ⚡
const customEmojiOverride = ref<string>("");
const showEmojiPicker = ref(false);
const emojiPickerMode = ref<"tada" | "new-type">("tada");

// Collapsible panels to keep Ta-Da! single-screen on mobile
const showCategoryDrawer = ref(false);
const showDetailsInput = ref(false);
const showAddTypeRow = ref(false);
const newTypeName = ref("");
const newTypeEmoji = ref("✨");
const isSavingNewType = ref(false);

// Category for tadas - load from localStorage or default to "work"
const tadaCategory = ref("work");

// Subcategory within the selected category
const tadaSubcategory = ref("");
let isRestoringDefaults = false;

// Load last used category/subcategory from localStorage on mount
function loadLastUsedDefaults() {
  try {
    isRestoringDefaults = true;
    const lastCategory = localStorage.getItem("tada-last-category");
    const lastSubcategory = localStorage.getItem("tada-last-subcategory");
    if (lastCategory && lastCategory in CATEGORY_DEFAULTS) {
      tadaCategory.value = lastCategory;
    }
    if (lastSubcategory) {
      tadaSubcategory.value = lastSubcategory;
    }
  } catch {
    // Ignore localStorage errors
  } finally {
    nextTick(() => {
      isRestoringDefaults = false;
    });
  }
}

// Save category/subcategory to localStorage when they change
function saveLastUsedDefaults() {
  try {
    if (tadaCategory.value) {
      localStorage.setItem("tada-last-category", tadaCategory.value);
    }
    localStorage.setItem("tada-last-subcategory", tadaSubcategory.value || "");
  } catch {
    // Ignore localStorage errors
  }
}

// Get category options for tadas (all 10 categories)
const tadaCategoryOptions = computed(() => {
  return Object.entries(CATEGORY_DEFAULTS).map(([slug, cat]) => ({
    value: slug,
    label: cat.label,
    emoji: cat.emoji,
  }));
});

// Get subcategory options based on selected category (built-ins + user-added)
const tadaSubcategoryOptions = computed(() => {
  return getMergedSubcategories(tadaCategory.value).map((s) => ({
    value: s.slug,
    label: s.label,
    emoji: s.emoji,
  }));
});

const activeCategoryDef = computed(() => CATEGORY_DEFAULTS[tadaCategory.value]);
const activeSubcategoryDef = computed(() =>
  tadaSubcategoryOptions.value.find((s) => s.value === tadaSubcategory.value),
);

// Ta-Da! always defaults to ⚡ so wins stay unmistakable on the timeline;
// customisation via the emoji picker is optional, never forced by Category/Type.
const displayEmoji = computed(() => customEmojiOverride.value || "⚡");

// Reset subcategory when category changes, save to localStorage
watch(tadaCategory, () => {
  if (!isRestoringDefaults) {
    tadaSubcategory.value = "";
    showAddTypeRow.value = false;
  }
  saveLastUsedDefaults();
});

// Save subcategory to localStorage when it changes
watch(tadaSubcategory, () => {
  saveLastUsedDefaults();
});

// Open emoji picker for the Ta-Da! or for a new inline Type
function openEmojiPicker(mode: "tada" | "new-type" = "tada") {
  emojiPickerMode.value = mode;
  showEmojiPicker.value = true;
}

// Handle emoji selection
function handleEmojiSelect(emoji: string) {
  if (emojiPickerMode.value === "new-type") {
    newTypeEmoji.value = emoji;
  } else {
    customEmojiOverride.value = emoji;
  }
}

function selectCategory(slug: string) {
  tadaCategory.value = slug;
}

function selectSubcategory(slug: string) {
  tadaSubcategory.value = tadaSubcategory.value === slug ? "" : slug;
}

async function handleCreateNewType() {
  const label = newTypeName.value.trim();
  if (!label || isSavingNewType.value) return;

  isSavingNewType.value = true;
  try {
    const created = await addCustomSubcategory(
      tadaCategory.value,
      label,
      newTypeEmoji.value || "✨",
    );
    if (created) {
      tadaSubcategory.value = created.slug;
      newTypeName.value = "";
      newTypeEmoji.value = "✨";
      showAddTypeRow.value = false;
      showSuccess(`Added ${created.emoji} ${created.label}`);
    } else {
      showError("Couldn't save new type");
    }
  } finally {
    isSavingNewType.value = false;
  }
}

// Get the user's preferred ta-da sound
function getTadaSoundFile(): string {
  try {
    const saved = localStorage.getItem("tada-settings");
    if (saved) {
      const settings = JSON.parse(saved);
      const soundMap: Record<string, string> = {
        "tada-short": "/sounds/tada-f-versionD.mp3",
        "tada-long": "/sounds/tada-f-versionA.mp3",
        twinkle: "/sounds/twinkle.mp3",
      };
      return soundMap[settings.tadaSound] || "/sounds/tada-f-versionD.mp3";
    }
  } catch {
    // Ignore errors
  }
  return "/sounds/tada-f-versionD.mp3";
}

// Trigger celebration animation and sound
function celebrate() {
  showCelebration.value = true;
  showSuccess("Ta-Da! ⚡ Great job!");
}

// Handle celebration completion - navigate to timeline
function onCelebrationComplete() {
  showCelebration.value = false;
  navigateTo("/");
}

// Handle clicking on a recent entry
function handleRecentEntryClick(entry: Entry, event: MouseEvent) {
  const selection = window.getSelection();
  if (selection && selection.toString().trim().length > 0) {
    return;
  }
  if ((event.target as HTMLElement).closest("a, button")) {
    return;
  }
  navigateTo(`/entry/${entry.id}`);
}

/**
 * Parse text for multiple ta-das
 * Detects lines that look like separate accomplishments
 */
function parseMultipleTadas(
  text: string,
): Array<{ title: string; notes: string; emoji: string }> {
  // Split by newlines, filter empty lines
  const lines = text
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // If just one line or all lines together are short, not multi-mode
  if (lines.length <= 1) return [];

  // Each line becomes a tada
  return lines
    .map((line) => {
      // Remove common list markers
      const cleaned = line
        .replace(/^[-*•]\s*/, "")
        .replace(/^\d+[.)]\s*/, "")
        .trim();
      return {
        title: cleaned.slice(0, 100),
        notes: cleaned.length > 100 ? cleaned : "",
        emoji: "⚡",
        category: undefined, // Will inherit from main selection
        subcategory: "", // Will be filled by guessSubcategory later
      };
    })
    .filter((t) => t.title.length > 0);
}

/**
 * Check if text contains multiple ta-das and switch to multi mode
 */
function checkForMultipleTadas() {
  const tadas = parseMultipleTadas(title.value);
  if (tadas.length > 1) {
    // Guess subcategory for each, keep category undefined to use main selection
    multiTadaList.value = tadas.map((t) => ({
      ...t,
      category: undefined, // Use main category selection
      subcategory: guessSubcategory(t.title) || "personal",
    }));
    multiTadaMode.value = true;
    title.value = "";
  }
}

/**
 * Exit multi-tada mode
 */
function exitMultiMode() {
  multiTadaMode.value = false;
  multiTadaList.value = [];
}

/**
 * Remove a ta-da from the list
 */
function removeFromList(index: number) {
  multiTadaList.value.splice(index, 1);
  if (multiTadaList.value.length === 0) {
    exitMultiMode();
  }
}

/**
 * Update a ta-da in the list
 */
function updateListItem(index: number, value: string) {
  if (multiTadaList.value[index]) {
    multiTadaList.value[index].title = value;
  }
}

async function submitEntry() {
  // Handle multi-tada mode
  if (multiTadaMode.value && multiTadaList.value.length > 0) {
    const tadas = multiTadaList.value
      .filter((t) => t.title.trim())
      .map((t) => ({
        title: t.title.trim(),
        category: t.category || tadaCategory.value, // Use per-item category or global selection
        subcategory: t.subcategory || tadaSubcategory.value || null,
        significance: "normal" as const,
        notes: t.notes || undefined,
        confidence: 1.0,
      }));

    if (tadas.length === 0) return;

    const extractionId = crypto.randomUUID();
    const result = await createBatchTadas(tadas, extractionId);

    if (result && result.length > 0) {
      exitMultiMode();
      celebrate();
    }
    return;
  }

  // Single ta-da mode
  if (
    !title.value.trim() &&
    !notes.value.trim() &&
    pendingPhotos.value.length === 0
  ) {
    return;
  }

  const fallbackTitle =
    pendingPhotos.value.length > 0 ? "Photo Ta-Da!" : "Ta-Da! entry";

  const result = await createEntry(
    {
      type: "tada",
      name: title.value.trim() || fallbackTitle,
      category: tadaCategory.value,
      subcategory: tadaSubcategory.value || null,
      emoji: displayEmoji.value,
      notes: notes.value.trim() || undefined,
      data: {},
      tags: [tadaCategory.value, tadaSubcategory.value].filter(
        Boolean,
      ) as string[],
    } as EntryInput,
    { skipEmojiResolution: true },
  );

  // Only celebrate if save succeeded
  if (result) {
    if (pendingPhotos.value.length > 0) {
      const filesToUpload = pendingPhotos.value.map((p) => p.file);
      const { failed } = await uploadPhotosForEntry(result.id, filesToUpload);
      if (failed > 0) {
        showError(
          `${failed} ${failed === 1 ? "photo" : "photos"} failed to upload`,
        );
      }
      for (const p of pendingPhotos.value) {
        URL.revokeObjectURL(p.previewUrl);
      }
      pendingPhotos.value = [];
    }

    title.value = "";
    notes.value = "";
    customEmojiOverride.value = "";
    showDetailsInput.value = false;
    showCategoryDrawer.value = false;
    celebrate();
  }
}

// Voice recording handlers
function handleVoiceLiveTranscription(text: string) {
  liveTranscriptionText.value = text;
}

async function handleVoiceComplete(
  _blob: Blob,
  duration: number,
  transcriptionText: string,
) {
  recordingDuration.value = duration;

  // Use the transcription text passed directly from VoiceRecorder (most reliable)
  const transcriptText =
    transcriptionText ||
    liveTranscriptionText.value ||
    transcription.result.value?.text ||
    "";

  if (!transcriptText.trim()) {
    voiceStatus.value = "idle";
    showError("No speech detected. Please speak clearly and try again.");
    liveTranscriptionText.value = "";
    return;
  }

  const result: TranscriptionResult = {
    text: transcriptText,
    provider: "web-speech",
    processingMethod: "web-speech",
    confidence: 0.8,
    duration: duration,
  };

  currentTranscription.value = result;
  liveTranscriptionText.value = "";

  // Extract tadas from speech
  voiceStatus.value = "processing";
  console.log("[tada/index.vue] Extracting tadas from:", result.text);

  try {
    const extraction = await llmStructure.extractTadas(result.text);
    console.log("[tada/index.vue] Extraction result:", extraction);

    if (extraction && extraction.tadas.length > 0) {
      // Populate the multi-tada list UI directly (same as text entry)
      populateMultiTadaMode(extraction.tadas);
      showSuccess(
        `Found ${extraction.tadas.length} ta-da${extraction.tadas.length > 1 ? "s" : ""}! Review and save below.`,
      );
    } else {
      // No tadas found - split text between title and notes for manual entry
      splitTextForManualEntry(result.text);
      showSuccess("Ready to edit - add your ta-da details below");
    }
    voiceStatus.value = "idle";
    showVoicePanel.value = false;
    isRecording.value = false;
  } catch (err) {
    logError("tada.handleVoiceTranscript", err, {
      transcriptLength: transcriptText.length,
    });
    // On error, split text between title and notes for manual entry
    splitTextForManualEntry(transcriptText);
    voiceStatus.value = "idle";
    showVoicePanel.value = false;
    isRecording.value = false;
  }
}

/**
 * Populate the multi-tada mode from extracted tadas
 */
function populateMultiTadaMode(tadas: ExtractedTada[]) {
  multiTadaList.value = tadas.map((t) => ({
    title: t.title,
    notes: t.notes || "",
    emoji: "⚡",
    category: t.category || tadaCategory.value,
    subcategory: t.subcategory || guessSubcategory(t.title) || "personal",
  }));
  multiTadaMode.value = true;
  title.value = "";
  notes.value = "";
}

/**
 * Guess subcategory from tada title using keyword matching
 */
function guessSubcategory(title: string): string | null {
  const lower = title.toLowerCase();

  if (
    /\b(work|job|office|meeting|client|project|deadline|report|email|boss|colleague|presentation|code|deploy|release|sprint|ticket|pr|review)\b/.test(lower)
  ) return "work";

  if (
    /\b(home|house|clean|cook|laundry|dishes|garden|yard|repair|fix|organize|declutter|groceries|kitchen|bedroom|bathroom)\b/.test(lower)
  ) return "home";

  if (
    /\b(exercise|workout|gym|run|walk|yoga|meditat|health|doctor|appointment|medicine|sleep|water|diet|weight|stretch|physio|therapy)\b/.test(lower)
  ) return "health";

  if (
    /\b(friend|family|call|visit|party|dinner|lunch|coffee|catch up|meet|hangout|birthday|anniversary|gift)\b/.test(lower)
  ) return "social";

  if (
    /\b(read|book|paint|draw|music|play|game|craft|hobby|learn|course|class|practice|piano|guitar|photo|write|blog)\b/.test(lower)
  ) return "hobby";

  return null;
}

/**
 * Split transcription text between title (short) and notes (full context)
 */
function splitTextForManualEntry(text: string) {
  const trimmedText = text.trim();
  const sentenceMatch = trimmedText.match(/^[^.!?]+[.!?]?/);
  const firstSentence = sentenceMatch ? sentenceMatch[0].trim() : trimmedText;

  if (firstSentence.length <= 60) {
    title.value = firstSentence;
    const remaining = trimmedText.slice(firstSentence.length).trim();
    if (remaining) {
      notes.value = remaining;
    } else if (firstSentence !== trimmedText) {
      notes.value = trimmedText;
    }
  } else {
    const truncated = trimmedText.slice(0, 57) + "...";
    title.value = truncated;
    notes.value = trimmedText;
  }
}

function handleVoiceCancel() {
  voiceStatus.value = "idle";
  showVoicePanel.value = false;
  isRecording.value = false;
}

function handleMicClick() {
  showVoicePanel.value = true;
  isRecording.value = true;
}

function handleVoiceError(message: string) {
  voiceStatus.value = "error";
  showError(message);
}

async function handleTadaSave(tadas: ExtractedTada[]) {
  if (!currentTranscription.value) return;

  const extractionId = currentTranscription.value.text.slice(0, 100);
  const result = await createBatchTadas(tadas, extractionId);

  if (result && result.length > 0) {
    showTadaChecklist.value = false;
    extractedTadas.value = [];
    currentTranscription.value = null;
    celebrate();
  }
}

function handleTadaCancel() {
  showTadaChecklist.value = false;
  extractedTadas.value = [];
}

function handleTadaUpdate(updated: ExtractedTada[]) {
  extractedTadas.value = updated;
}

function handleReRecord() {
  showTadaChecklist.value = false;
  extractedTadas.value = [];
  currentTranscription.value = null;
}
</script>

<template>
  <div class="max-w-lg mx-auto space-y-6">
    <!-- Voice Panel (shown when recording) -->
    <div
      v-if="showVoicePanel"
      class="rounded-2xl border border-gold-light/30 dark:border-gold-dark/30 bg-white/85 dark:bg-cosmic-indigo/90 p-4 shadow-sm"
    >
      <div class="flex justify-center">
        <VoiceRecorder
          mode="tada"
          :autostart="isRecording"
          @complete="handleVoiceComplete"
          @cancel="handleVoiceCancel"
          @error="handleVoiceError"
          @transcription="handleVoiceLiveTranscription"
        />
      </div>
    </div>

    <!-- Single-Screen Ta-Da Capture Card -->
    <form
      class="relative rounded-2xl bg-white/90 dark:bg-cosmic-indigo/90 border border-gold-light/35 dark:border-gold-dark/35 p-5 shadow-md space-y-4"
      @submit.prevent="submitEntry"
    >
      <!-- Green mic button tucked neatly into the top-right corner of the card -->
      <button
        v-if="!showVoicePanel"
        type="button"
        class="absolute top-4 right-4 w-10 h-10 rounded-full bg-green-500 hover:bg-green-600 text-white flex items-center justify-center shadow-md transition-all hover:scale-105"
        title="Voice input"
        aria-label="Voice input"
        @click="handleMicClick"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="2"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
          />
        </svg>
      </button>
      <!-- Single Ta-Da Hero -->
      <div v-if="!multiTadaMode" class="space-y-4">
        <!-- Generous Hero Emoji (defaults to ⚡; customisation optional) -->
        <div class="flex flex-col items-center gap-1">
          <button
            type="button"
            class="group relative flex flex-col items-center gap-1 p-2 rounded-2xl hover:bg-pearl-base dark:hover:bg-cosmic-void/60 transition-all"
            title="Tap to customise emoji (optional)"
            @click="openEmojiPicker('tada')"
          >
            <span
              class="text-7xl leading-none select-none group-hover:scale-110 transition-transform duration-150"
            >
              {{ displayEmoji }}
            </span>
            <span
              class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-pearl-mist dark:bg-cosmic-void/80 text-text-light-muted dark:text-text-dark-muted group-hover:text-gold-light dark:group-hover:text-gold-dark border border-text-light-muted/15 dark:border-text-dark-muted/20 transition-colors"
            >
              ✎ Change
            </span>
          </button>
          <button
            v-if="customEmojiOverride"
            type="button"
            class="text-[11px] font-medium text-text-light-muted dark:text-text-dark-muted hover:text-gold-light dark:hover:text-gold-dark transition-colors"
            @click="customEmojiOverride = ''"
          >
            ↺ Reset to ⚡
          </button>
        </div>

        <!-- Headline Input (each line becomes a Ta-Da if multi-line) -->
        <textarea
          id="title"
          v-model="title"
          placeholder="What did you accomplish? (one per line for multiple)"
          rows="2"
          class="w-full px-4 py-3.5 text-lg font-bold text-center rounded-2xl border border-gold-light/40 dark:border-gold-dark/35 bg-pearl-base/80 dark:bg-cosmic-void/70 text-text-light-primary dark:text-text-dark-primary placeholder:text-text-light-muted/75 dark:placeholder:text-text-dark-muted/70 focus:outline-none focus:ring-2 focus:ring-gold-light dark:focus:ring-gold-dark focus:border-transparent resize-none"
          autofocus
          @blur="checkForMultipleTadas"
        />

        <!-- Compact Single-Row Controls: Category · Type pill, Details toggle, Photo picker -->
        <div class="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all"
            :class="
              showCategoryDrawer
                ? 'bg-gold-highlight/30 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-gold-dark'
                : 'bg-pearl-base dark:bg-cosmic-void/70 border-text-light-muted/20 dark:border-text-dark-muted/25 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light/60 dark:hover:border-gold-dark/60'
            "
            @click="showCategoryDrawer = !showCategoryDrawer"
          >
            <span>{{ activeSubcategoryDef?.emoji || activeCategoryDef?.emoji || "✨" }}</span>
            <span>{{ activeCategoryDef?.label || tadaCategory }}</span>
            <span
              v-if="activeSubcategoryDef"
              class="text-text-light-muted dark:text-text-dark-muted"
            >
              · {{ activeSubcategoryDef.label }}
            </span>
            <span class="text-[10px] opacity-70">
              {{ showCategoryDrawer ? "▲" : "▾" }}
            </span>
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all"
            :class="
              showDetailsInput || notes.trim()
                ? 'bg-lotus-teal/15 border-lotus-teal/50 text-lotus-teal'
                : 'bg-pearl-base dark:bg-cosmic-void/70 border-text-light-muted/20 dark:border-text-dark-muted/25 text-text-light-secondary dark:text-text-dark-secondary hover:border-lotus-teal/50'
            "
            @click="showDetailsInput = !showDetailsInput"
          >
            <span>📝</span>
            <span>{{ notes.trim() ? "Details ✓" : "Details" }}</span>
          </button>

          <PhotoPickerStrip
            v-model="pendingPhotos"
            compact
            :disabled="isSubmitting || isUploadingPhotos"
          />
        </div>

        <!-- Collapsible Category -> Type Drawer (matches v0.8 Sessions & Tally hierarchy) -->
        <Transition
          enter-active-class="transition duration-150 ease-out"
          enter-from-class="opacity-0 -translate-y-1"
          enter-to-class="opacity-100 translate-y-0"
          leave-active-class="transition duration-100 ease-in"
          leave-from-class="opacity-100 translate-y-0"
          leave-to-class="opacity-0 -translate-y-1"
        >
          <div
            v-if="showCategoryDrawer"
            class="rounded-2xl bg-pearl-base/90 dark:bg-cosmic-void/75 border border-text-light-muted/15 dark:border-text-dark-muted/20 p-3.5 space-y-3"
          >
            <!-- Level 1: Category tiles -->
            <div>
              <div class="flex items-center justify-between mb-2">
                <span class="text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted">
                  Category
                </span>
                <button
                  type="button"
                  class="text-[11px] font-semibold text-gold-light dark:text-gold-dark hover:underline"
                  @click="showCategoryDrawer = false"
                >
                  Done
                </button>
              </div>
              <div class="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                <button
                  v-for="cat in tadaCategoryOptions"
                  :key="cat.value"
                  type="button"
                  class="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl text-[11px] font-semibold border transition-all"
                  :class="
                    tadaCategory === cat.value
                      ? 'bg-gold-highlight/30 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-gold-dark shadow-xs'
                      : 'bg-white/75 dark:bg-cosmic-indigo/60 border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light/50'
                  "
                  @click="selectCategory(cat.value)"
                >
                  <span class="text-xl leading-none">{{ cat.emoji }}</span>
                  <span class="truncate max-w-full">{{ cat.label }}</span>
                </button>
              </div>
            </div>

            <!-- Level 2: Nested <Category> type tray + inline Add type -->
            <div
              class="rounded-xl bg-white/75 dark:bg-cosmic-indigo/65 border border-text-light-muted/15 dark:border-text-dark-muted/20 p-3 space-y-2"
            >
              <div class="flex items-center justify-between">
                <span class="text-[11px] font-bold uppercase tracking-wider text-lotus-teal">
                  {{ activeCategoryDef?.label || tadaCategory }} type
                </span>
                <button
                  v-if="tadaSubcategory"
                  type="button"
                  class="text-[11px] text-text-light-muted dark:text-text-dark-muted hover:text-text-light-primary dark:hover:text-text-dark-primary"
                  @click="tadaSubcategory = ''"
                >
                  Clear
                </button>
              </div>

              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="subcat in tadaSubcategoryOptions"
                  :key="subcat.value"
                  type="button"
                  class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all"
                  :class="
                    tadaSubcategory === subcat.value
                      ? 'bg-lotus-teal/20 border-lotus-teal text-lotus-teal'
                      : 'bg-pearl-base/80 dark:bg-cosmic-void/70 border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-lotus-teal/50'
                  "
                  @click="selectSubcategory(subcat.value)"
                >
                  <span>{{ subcat.emoji }}</span>
                  <span>{{ subcat.label }}</span>
                </button>

                <button
                  type="button"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border border-dashed border-lotus-teal/50 text-lotus-teal hover:bg-lotus-teal/10 transition-colors"
                  @click="showAddTypeRow = !showAddTypeRow"
                >
                  ＋ Add type
                </button>
              </div>

              <!-- Inline add custom type -->
              <div
                v-if="showAddTypeRow"
                class="flex items-center gap-2 pt-1.5 border-t border-text-light-muted/15 dark:border-text-dark-muted/20"
              >
                <button
                  type="button"
                  class="w-9 h-9 rounded-xl bg-pearl-base dark:bg-cosmic-void border border-text-light-muted/25 dark:border-text-dark-muted/25 flex items-center justify-center text-lg hover:border-gold-light shrink-0"
                  title="Pick emoji for new type"
                  @click="openEmojiPicker('new-type')"
                >
                  {{ newTypeEmoji }}
                </button>
                <input
                  v-model="newTypeName"
                  type="text"
                  placeholder="New type name…"
                  class="flex-1 min-w-0 px-3 py-1.5 rounded-xl text-xs bg-pearl-base dark:bg-cosmic-void border border-text-light-muted/25 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary focus:outline-none focus:ring-2 focus:ring-lotus-teal"
                  @keydown.enter.prevent="handleCreateNewType"
                >
                <button
                  type="button"
                  :disabled="!newTypeName.trim() || isSavingNewType"
                  class="px-3 py-1.5 rounded-xl text-xs font-bold bg-lotus-teal text-cosmic-void disabled:opacity-40 shrink-0"
                  @click="handleCreateNewType"
                >
                  {{ isSavingNewType ? "…" : "Add" }}
                </button>
              </div>
            </div>
          </div>
        </Transition>

        <!-- Collapsible Details Textarea -->
        <div v-if="showDetailsInput || notes.trim()">
          <textarea
            id="notes"
            ref="notesTextarea"
            v-model="notes"
            rows="3"
            placeholder="Add any details you want to remember…"
            class="journal-textarea w-full px-4 py-3 rounded-xl border border-text-light-muted/20 dark:border-text-dark-muted/25 bg-pearl-base/70 dark:bg-cosmic-void/60 text-text-light-primary dark:text-text-dark-primary placeholder:text-text-light-muted/70 dark:placeholder:text-text-dark-muted/60 focus:outline-none focus:ring-2 focus:ring-gold-light dark:focus:ring-gold-dark transition-all"
            @input="autoGrow"
          />
        </div>
      </div>

      <!-- Multi Ta-Da Mode: List of items to save -->
      <div v-else class="space-y-3">
        <div class="flex items-center justify-between mb-1">
          <span class="text-base font-bold text-gold-light dark:text-gold-dark">
            ⚡ {{ multiTadaList.length }} Ta-Das Ready
          </span>
          <button
            type="button"
            class="text-xs font-semibold text-text-light-muted dark:text-text-dark-muted hover:text-text-light-primary dark:hover:text-text-dark-primary"
            @click="exitMultiMode"
          >
            ← Back to single
          </button>
        </div>

        <div
          v-for="(tada, index) in multiTadaList"
          :key="index"
          class="bg-pearl-base/80 dark:bg-cosmic-void/70 border border-text-light-muted/15 dark:border-text-dark-muted/20 rounded-xl p-3 space-y-2"
        >
          <div class="flex items-center gap-2">
            <span class="text-2xl">{{ tada.emoji }}</span>
            <input
              :value="tada.title"
              type="text"
              class="flex-1 px-3 py-2 text-sm rounded-lg border border-text-light-muted/20 dark:border-text-dark-muted/25 bg-white dark:bg-cosmic-indigo text-text-light-primary dark:text-text-dark-primary focus:outline-none focus:ring-2 focus:ring-gold-light dark:focus:ring-gold-dark"
              @input="
                (e) =>
                  updateListItem(index, (e.target as HTMLInputElement).value)
              "
            />
            <button
              type="button"
              class="p-1.5 text-text-light-muted hover:text-red-500 rounded-lg hover:bg-red-500/10"
              title="Remove"
              @click="removeFromList(index)"
            >
              ✕
            </button>
          </div>
          <!-- Per-item category selector -->
          <div class="ml-9 space-y-1.5">
            <div class="flex flex-wrap gap-1">
              <button
                v-for="cat in tadaCategoryOptions.slice(0, 5)"
                :key="cat.value"
                type="button"
                class="px-2 py-0.5 rounded-full text-xs font-medium transition-colors"
                :class="
                  tada.category === cat.value
                    ? 'bg-gold-highlight/40 dark:bg-gold-dark/25 text-text-light-primary dark:text-gold-dark'
                    : 'bg-white/70 dark:bg-cosmic-indigo/60 text-text-light-muted dark:text-text-dark-muted hover:text-text-light-primary'
                "
                @click="multiTadaList[index]!.category = cat.value"
              >
                {{ cat.emoji }} {{ cat.label }}
              </button>
            </div>
            <div v-if="tada.category" class="flex flex-wrap gap-1">
              <button
                v-for="subcat in getMergedSubcategories(tada.category || tadaCategory)"
                :key="subcat.slug"
                type="button"
                class="px-2 py-0.5 rounded-full text-xs font-medium transition-colors"
                :class="
                  tada.subcategory === subcat.slug
                    ? 'bg-lotus-teal/20 text-lotus-teal'
                    : 'bg-white/70 dark:bg-cosmic-indigo/60 text-text-light-muted dark:text-text-dark-muted'
                "
                @click="multiTadaList[index]!.subcategory = subcat.slug"
              >
                {{ subcat.emoji }} {{ subcat.label }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Primary Solar-Gold Capture Button -->
      <button
        type="submit"
        :disabled="
          isSubmitting ||
          isUploadingPhotos ||
          (multiTadaMode
            ? multiTadaList.length === 0
            : !title.trim() && !notes.trim() && pendingPhotos.length === 0)
        "
        class="w-full py-3.5 px-4 rounded-2xl font-bold text-lg transition-all shadow-md flex items-center justify-center gap-2.5"
        :class="
          !isSubmitting &&
          !isUploadingPhotos &&
          (multiTadaMode
            ? multiTadaList.length > 0
            : title.trim() || notes.trim() || pendingPhotos.length > 0)
            ? 'bg-gold-light dark:bg-gold-dark text-text-light-primary dark:text-cosmic-void hover:opacity-95 active:scale-[0.99]'
            : 'bg-pearl-mist dark:bg-cosmic-void/50 text-text-light-muted dark:text-text-dark-muted cursor-not-allowed shadow-none'
        "
      >
        <span v-if="isUploadingPhotos">Uploading photo…</span>
        <span v-else-if="isSubmitting">Saving…</span>
        <template v-else-if="multiTadaMode">
          <span class="text-2xl leading-none">⚡</span>
          <span>Save {{ multiTadaList.length }} Ta-Das!</span>
        </template>
        <template v-else>
          <span class="text-2xl leading-none">{{ displayEmoji }}</span>
          <span>Ta-Da!</span>
        </template>
      </button>
    </form>

    <!-- Ta-Das List (full history + Total Accomplishments splash always visible inline) -->
    <div class="space-y-4">
      <!-- Total Accomplishments Splash Card (preserved from /tada/history) -->
      <div
        v-if="!isLoadingHistory && recentTadas.length > 0"
        class="rounded-2xl bg-gradient-to-r from-gold-highlight/30 via-gold-light/15 to-amber-500/10 dark:from-gold-dark/20 dark:via-gold-amber/15 dark:to-cosmic-indigo/80 border border-gold-light/40 dark:border-gold-dark/35 px-5 py-4 flex items-center justify-between shadow-sm"
      >
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-gold-light dark:text-gold-dark">
            Total Accomplishments
          </p>
          <p class="text-3xl font-extrabold text-text-light-primary dark:text-gold-spark mt-0.5 tabular-nums">
            {{
              totalTadaCount !== null
                ? totalTadaCount.toLocaleString()
                : `${recentTadas.length}${hasMoreHistory ? "+" : ""}`
            }}
          </p>
        </div>
        <div class="text-5xl leading-none select-none">⚡</div>
      </div>

      <div class="flex items-center justify-between px-1">
        <h2 class="text-xs font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted">
          Your Ta-Das
        </h2>
      </div>

      <!-- Loading state -->
      <div v-if="isLoadingHistory" class="flex items-center justify-center py-8">
        <div
          class="animate-spin rounded-full h-8 w-8 border-2 border-amber-300 border-t-transparent dark:border-amber-600"
        />
      </div>

      <!-- Empty state -->
      <div
        v-else-if="recentTadas.length === 0"
        class="text-center py-12 bg-stone-50 dark:bg-stone-800/50 rounded-xl"
      >
        <div class="text-5xl mb-4">⚡</div>
        <h3 class="text-lg font-medium text-stone-700 dark:text-stone-200 mb-2">
          No ta-das yet
        </h3>
        <p class="text-sm text-stone-500 dark:text-stone-400 max-w-xs mx-auto">
          Add your first accomplishment above to start celebrating your wins!
        </p>
      </div>

      <!-- Recent entries list (grouped with time-passage chapters & gap dividers) -->
      <div v-else class="space-y-4">
        <div
          v-for="group in groupEntriesByTimeBucket(recentTadas)"
          :key="group.key"
          class="space-y-2"
        >
          <div
            v-if="group.gapBefore"
            class="flex items-center gap-3 py-2"
            aria-hidden="true"
          >
            <span class="flex-1 border-t border-dashed border-text-light-muted/30 dark:border-text-dark-muted/30" />
            <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-pearl-mist dark:bg-cosmic-void/80 text-text-light-muted dark:text-text-dark-muted border border-text-light-muted/20 dark:border-text-dark-muted/20">
              ⏳ {{ group.gapBefore }}
            </span>
            <span class="flex-1 border-t border-dashed border-text-light-muted/30 dark:border-text-dark-muted/30" />
          </div>

          <div class="flex items-center justify-between px-1">
            <span
              class="text-xs font-bold uppercase tracking-wider"
              :class="
                group.tier === 'today'
                  ? 'text-gold-light dark:text-gold-dark'
                  : group.tier === 'recent'
                    ? 'text-lotus-teal'
                    : 'text-text-light-muted dark:text-text-dark-muted'
              "
            >
              {{ group.label }}
            </span>
            <span
              v-if="group.subLabel"
              class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-pearl-mist/80 dark:bg-cosmic-void/70 text-text-light-muted dark:text-text-dark-muted"
            >
              {{ group.subLabel }}
            </span>
          </div>

          <div
            v-for="entry in group.entries"
            :key="entry.id"
            class="rounded-xl p-3 border transition-all cursor-pointer space-y-2.5"
            :class="
              group.tier === 'archive'
                ? 'bg-white/60 dark:bg-cosmic-indigo/55 border-text-light-muted/10 dark:border-text-dark-muted/15 opacity-85 hover:opacity-100 hover:border-gold-light/40'
                : 'bg-white/90 dark:bg-cosmic-indigo/85 border-text-light-muted/15 dark:border-text-dark-muted/20 hover:border-gold-light/50 dark:hover:border-gold-dark/50'
            "
            @click="handleRecentEntryClick(entry, $event)"
          >
            <div class="flex items-center gap-3">
              <!-- Generous Emoji Tile -->
              <div
                class="flex-shrink-0 w-12 h-12 rounded-2xl bg-gold-highlight/30 dark:bg-gold-dark/15 border border-gold-light/25 dark:border-gold-dark/25 flex items-center justify-center text-3xl"
              >
                {{ entry.emoji || "⚡" }}
              </div>

              <!-- Content -->
              <div class="flex-1 min-w-0">
                <h3 class="font-semibold text-sm text-text-light-primary dark:text-text-dark-primary truncate">
                  {{ entry.name }}
                </h3>
                <p
                  v-if="entry.notes"
                  class="text-xs text-text-light-secondary dark:text-text-dark-secondary line-clamp-2 mt-0.5"
                >
                  {{ entry.notes }}
                </p>
                <div
                  class="flex items-center gap-2 text-xs text-text-light-muted dark:text-text-dark-muted mt-0.5"
                >
                  <span>{{ formatEntryTimestamp(new Date(entry.timestamp)) }}</span>
                  <span v-if="entry.subcategory">· {{ entry.subcategory }}</span>
                </div>
              </div>

              <!-- Arrow -->
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-5 w-5 text-text-light-muted dark:text-text-dark-muted flex-shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </div>

            <!-- Photo thumbnails (if any) -->
            <AttachmentGallery
              v-if="attachmentsByEntry[entry.id]?.length"
              :attachments="attachmentsByEntry[entry.id]"
              strip
              class="pl-[60px]"
            />
          </div>
        </div>

        <!-- Inline Load More pagination -->
        <div v-if="hasMoreHistory" class="pt-2 text-center">
          <button
            type="button"
            :disabled="isLoadingMoreHistory"
            class="px-5 py-2 rounded-full text-xs font-semibold bg-white/80 dark:bg-cosmic-indigo/80 border border-text-light-muted/20 dark:border-text-dark-muted/25 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light dark:hover:border-gold-dark hover:text-gold-light dark:hover:text-gold-dark transition-colors disabled:opacity-50"
            @click="loadMoreTadas"
          >
            {{ isLoadingMoreHistory ? "Loading…" : "Load earlier Ta-Das" }}
          </button>
        </div>
      </div>
    </div>

    <!-- Voice Status Indicator (floats when recording/processing) -->
    <div
      v-if="voiceStatus !== 'idle'"
      class="fixed bottom-24 left-1/2 -translate-x-1/2 z-50"
    >
      <VoiceStatusIndicator
        :status="voiceStatus"
        :progress="transcription.progress.value"
        class="bg-white dark:bg-stone-800 rounded-full shadow-lg px-4 py-2"
      />
    </div>

    <!-- Tada Checklist Review (from voice input) -->
    <VoiceTadaChecklistReview
      v-if="showTadaChecklist"
      :tadas="extractedTadas"
      :transcription="currentTranscription?.text || ''"
      :loading="isSubmitting"
      @save="handleTadaSave"
      @cancel="handleTadaCancel"
      @re-record="handleReRecord"
      @update="handleTadaUpdate"
    />

    <!-- Emoji Picker Component -->
    <EmojiPicker
      v-model="showEmojiPicker"
      :entry-name="
        emojiPickerMode === 'new-type'
          ? newTypeName || 'New type'
          : title || 'this Ta-Da!'
      "
      @select="handleEmojiSelect"
    />

    <!-- Celebration Overlay -->
    <CelebrationOverlay
      :show="showCelebration"
      :sound-file="getTadaSoundFile()"
      @complete="onCelebrationComplete"
    />
  </div>
</template>

<style scoped>
/* Pretty textarea styling */
.journal-textarea {
  font-family: "Georgia", "Times New Roman", serif;
  font-size: 1.125rem;
  line-height: 1.75;
  letter-spacing: 0.01em;
  resize: none;
  min-height: 6rem;
  max-height: 50vh;
  overflow-y: auto;
  field-sizing: content;
}

.journal-textarea::placeholder {
  font-style: italic;
  opacity: 0.6;
}

.journal-textarea:focus {
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.04);
}

.journal-textarea::-webkit-scrollbar {
  width: 6px;
}

.journal-textarea::-webkit-scrollbar-track {
  background: transparent;
}

.journal-textarea::-webkit-scrollbar-thumb {
  background: rgba(245, 158, 11, 0.3);
  border-radius: 3px;
}

.journal-textarea::-webkit-scrollbar-thumb:hover {
  background: rgba(245, 158, 11, 0.5);
}

/* Celebration Overlay */
.celebration-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(
    135deg,
    rgba(251, 191, 36, 0.95) 0%,
    rgba(245, 158, 11, 0.95) 100%
  );
  pointer-events: none;
}

.celebration-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  animation: celebrate-bounce 0.6s ease-out;
}

.celebration-emoji {
  font-size: 6rem;
  animation: celebrate-pulse 0.3s ease-out infinite alternate;
}

.celebration-text {
  font-size: 4rem;
  font-weight: 900;
  color: white;
  text-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  letter-spacing: 0.15em;
}

/* Confetti Animation */
.confetti-container {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.confetti {
  position: absolute;
  top: -20px;
  left: var(--x);
  width: 12px;
  height: 12px;
  background: linear-gradient(
    45deg,
    #fbbf24,
    #f59e0b,
    #ef4444,
    #8b5cf6,
    #10b981,
    #3b82f6
  );
  border-radius: 2px;
  animation: confetti-fall 2s ease-out forwards;
  animation-delay: var(--delay);
  transform: rotate(var(--rotation));
}

.confetti:nth-child(odd) {
  background: #fbbf24;
}

.confetti:nth-child(3n) {
  background: #ef4444;
}

.confetti:nth-child(5n) {
  background: #10b981;
}

.confetti:nth-child(7n) {
  background: #3b82f6;
}

/* Animations */
@keyframes celebrate-bounce {
  0% {
    transform: scale(0.3);
    opacity: 0;
  }
  50% {
    transform: scale(1.1);
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}

@keyframes celebrate-pulse {
  0% {
    transform: scale(1);
  }
  100% {
    transform: scale(1.1);
  }
}

@keyframes confetti-fall {
  0% {
    transform: translateY(0) rotate(var(--rotation));
    opacity: 1;
  }
  100% {
    transform: translateY(100vh) rotate(calc(var(--rotation) + 720deg));
    opacity: 0;
  }
}

/* Transition */
.celebration-enter-active {
  animation: celebration-in 0.3s ease-out;
}

.celebration-leave-active {
  animation: celebration-out 0.5s ease-in;
}

@keyframes celebration-in {
  from {
    opacity: 0;
    transform: scale(1.2);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes celebration-out {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}
</style>
