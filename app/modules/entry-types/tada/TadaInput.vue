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
import {
  getSubcategoriesForCategory,
  CATEGORY_DEFAULTS,
} from "~/utils/categoryDefaults";
import type { Entry } from "~/server/db/schema";
import type { TranscriptionResult, VoiceRecordingStatus } from "~/types/voice";
import type { ExtractedTada } from "~/types/extraction";
import type { EntryInput } from "~/utils/entrySchemas";
import { logError } from "~/utils/errorHandling";
import {
  formatEntryTimestamp,
  groupEntriesByTimeBucket,
} from "~/utils/timePassage";

// Use unified entry engine for main entry creation
const { createEntry, isLoading: isSubmitting } = useEntryEngine();
// Keep useEntrySave for voice-specific methods until migration
const { createBatchTadas } = useEntrySave();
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

// User preferences for custom emojis (for emoji resolution in composable)
const { loadPreferences } = usePreferences();

// Recent ta-das
const recentTadas = ref<Entry[]>([]);
const isLoadingHistory = ref(true);

// Load preferences and last used defaults on mount
onMounted(async () => {
  loadPreferences();
  loadLastUsedDefaults();
  await fetchRecentTadas();
});

// Fetch recent ta-das from API
async function fetchRecentTadas() {
  try {
    isLoadingHistory.value = true;
    const data = await $fetch<{
      entries: Entry[];
      nextCursor: string | null;
      hasMore: boolean;
    }>("/api/entries", {
      query: { type: "tada", limit: 10 },
    });
    recentTadas.value = data.entries;
  } catch (err: unknown) {
    logError("tada.fetchRecentTadas", err);
    recentTadas.value = [];
  } finally {
    isLoadingHistory.value = false;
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

// Emoji picker state - default to ⚡
const customEmoji = ref<string>("⚡");
const showEmojiPicker = ref(false);

// Category for tadas - load from localStorage or default to "work"
const tadaCategory = ref("work");

// Subcategory within the selected category
const tadaSubcategory = ref("");

// Load last used category/subcategory from localStorage on mount
function loadLastUsedDefaults() {
  try {
    const lastCategory = localStorage.getItem("tada-last-category");
    const lastSubcategory = localStorage.getItem("tada-last-subcategory");
    if (lastCategory) {
      tadaCategory.value = lastCategory;
    }
    if (lastSubcategory) {
      tadaSubcategory.value = lastSubcategory;
    }
  } catch {
    // Ignore localStorage errors
  }
}

// Save category/subcategory to localStorage when they change
function saveLastUsedDefaults() {
  try {
    if (tadaCategory.value) {
      localStorage.setItem("tada-last-category", tadaCategory.value);
    }
    if (tadaSubcategory.value) {
      localStorage.setItem("tada-last-subcategory", tadaSubcategory.value);
    }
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

// Get subcategory options based on selected category
const tadaSubcategoryOptions = computed(() => {
  return getSubcategoriesForCategory(tadaCategory.value).map((s) => ({
    value: s.slug,
    label: s.label,
    emoji: s.emoji,
  }));
});

// Reset subcategory when category changes, save to localStorage
watch(tadaCategory, () => {
  tadaSubcategory.value = "";
  saveLastUsedDefaults();
});

// Save subcategory to localStorage when it changes
watch(tadaSubcategory, () => {
  saveLastUsedDefaults();
});

// Function to open emoji picker
function openEmojiPicker() {
  showEmojiPicker.value = true;
}

// Function to handle emoji selection
function handleEmojiSelect(emoji: string) {
  customEmoji.value = emoji;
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
  if (!title.value.trim() && !notes.value.trim()) return;

  const result = await createEntry(
    {
      type: "tada",
      name: title.value.trim() || "Ta-Da! entry",
      category: tadaCategory.value,
      subcategory: tadaSubcategory.value || null,
      emoji: customEmoji.value || "⚡",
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
    title.value = "";
    notes.value = "";
    customEmoji.value = "⚡";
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
  <div class="max-w-lg mx-auto">
    <!-- Page header with Ta-Da! branding and mic button -->
    <div class="flex items-center justify-between mb-6">
      <div class="flex items-center gap-4">
        <NuxtLink
          to="/"
          aria-label="Go back"
          class="p-2 -ml-2 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-700"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-6 w-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M15 19l-7-7 7-7"
            />
          </svg>
        </NuxtLink>
        <img src="/icons/tada-logotype.png" alt="TA-DA" class="h-12 w-auto" />
      </div>

      <!-- Green mic button (hidden when voice panel is shown) -->
      <button
        v-if="!showVoicePanel"
        type="button"
        class="w-10 h-10 rounded-full bg-green-500 hover:bg-green-600 text-white flex items-center justify-center shadow-lg transition-all hover:scale-105"
        title="Voice input"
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
    </div>

    <!-- Voice Panel (shown when recording) -->
    <div
      v-if="showVoicePanel"
      class="mb-6 rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-yellow-50 dark:border-amber-700 dark:from-amber-900/20 dark:to-yellow-900/20 p-4"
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

    <!-- Main Ta-Da Entry Area -->
    <form
      class="bg-gradient-to-br from-amber-50 via-yellow-50 to-orange-50 dark:from-amber-900/30 dark:via-yellow-900/20 dark:to-orange-900/20 rounded-2xl p-6 border-2 border-amber-200 dark:border-amber-700 shadow-lg space-y-6"
      @submit.prevent="submitEntry"
    >
      <!-- Large Emoji + Title Input - The Hero Section -->
      <div v-if="!multiTadaMode">
        <!-- Clickable Emoji -->
        <div class="flex justify-center mb-4">
          <button
            type="button"
            class="text-7xl hover:scale-110 transition-transform cursor-pointer p-2 rounded-2xl hover:bg-amber-100/50 dark:hover:bg-amber-800/30"
            title="Click to change emoji"
            @click="openEmojiPicker"
          >
            {{ customEmoji }}
          </button>
        </div>

        <!-- Textarea for multiple ta-das (each line = one ta-da) -->
        <textarea
          id="title"
          v-model="title"
          placeholder="What did you accomplish?&#10;&#10;Tip: Enter one per line for multiple!"
          rows="3"
          class="w-full px-4 py-4 text-xl font-bold text-center rounded-xl border-2 border-amber-300 dark:border-amber-600 bg-white/80 dark:bg-stone-800/80 text-stone-800 dark:text-stone-100 placeholder-stone-400 dark:placeholder-stone-500 focus:outline-none focus:ring-4 focus:ring-amber-400/50 dark:focus:ring-amber-500/50 focus:border-amber-400 dark:focus:border-amber-500 resize-none"
          autofocus
          @blur="checkForMultipleTadas"
        />

        <p class="text-center text-sm text-amber-600 dark:text-amber-400 mt-3">
          Tap the emoji to customize it ☝️
        </p>
      </div>

      <!-- Multi Ta-Da Mode: List of items to save -->
      <div v-else class="space-y-3">
        <div class="flex items-center justify-between mb-2">
          <span class="text-lg font-bold text-amber-700 dark:text-amber-300">
            ⚡ {{ multiTadaList.length }} Ta-Das Ready!
          </span>
          <button
            type="button"
            class="text-sm text-stone-500 hover:text-stone-700 dark:hover:text-stone-300"
            @click="exitMultiMode"
          >
            ← Back to single
          </button>
        </div>

        <div
          v-for="(tada, index) in multiTadaList"
          :key="index"
          class="bg-white/60 dark:bg-stone-800/60 rounded-lg p-3 space-y-2"
        >
          <div class="flex items-center gap-2">
            <span class="text-2xl">{{ tada.emoji }}</span>
            <input
              :value="tada.title"
              type="text"
              class="flex-1 px-3 py-2 text-sm rounded-lg border border-amber-200 dark:border-amber-700 bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-400/50"
              @input="
                (e) =>
                  updateListItem(index, (e.target as HTMLInputElement).value)
              "
            />
            <button
              type="button"
              class="p-1.5 text-stone-400 hover:text-red-500 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20"
              title="Remove"
              @click="removeFromList(index)"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
          <!-- Per-item category selector -->
          <div class="ml-10 space-y-2">
            <!-- Category buttons for this item -->
            <div class="flex flex-wrap gap-1">
              <button
                v-for="cat in tadaCategoryOptions.slice(0, 5)"
                :key="cat.value"
                type="button"
                class="px-2 py-0.5 rounded text-xs font-medium transition-colors"
                :class="
                  tada.category === cat.value
                    ? 'bg-amber-200 dark:bg-amber-800/50 text-amber-800 dark:text-amber-200'
                    : 'bg-stone-100 dark:bg-stone-700 text-stone-500 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-600'
                "
                @click="multiTadaList[index]!.category = cat.value"
              >
                {{ cat.emoji }} {{ cat.label }}
              </button>
            </div>
            <!-- Subcategory buttons based on selected category -->
            <div
              v-if="tada.category"
              class="flex flex-wrap gap-1"
            >
              <button
                v-for="subcat in getSubcategoriesForCategory(tada.category || tadaCategory)"
                :key="subcat.slug"
                type="button"
                class="px-2 py-0.5 rounded text-xs font-medium transition-colors"
                :class="
                  tada.subcategory === subcat.slug
                    ? 'bg-amber-200 dark:bg-amber-800/50 text-amber-800 dark:text-amber-200'
                    : 'bg-stone-100 dark:bg-stone-700 text-stone-500 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-600'
                "
                @click="multiTadaList[index]!.subcategory = subcat.slug"
              >
                {{ subcat.emoji }} {{ subcat.label }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Category Selection (single mode only - multi mode has per-item selectors) -->
      <div v-if="!multiTadaMode" class="space-y-4">
        <!-- Category buttons -->
        <div>
          <label
            class="block text-sm font-medium text-amber-700 dark:text-amber-300 mb-2"
          >
            Category
          </label>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              v-for="cat in tadaCategoryOptions"
              :key="cat.value"
              type="button"
              class="px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 justify-center"
              :class="
                tadaCategory === cat.value
                  ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 ring-2 ring-amber-500'
                  : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600'
              "
              @click="tadaCategory = cat.value"
            >
              <span>{{ cat.emoji }}</span>
              <span>{{ cat.label }}</span>
            </button>
          </div>
        </div>

        <!-- Subcategory buttons (shown only when category has subcategories) -->
        <div v-if="tadaSubcategoryOptions.length > 0">
          <label
            class="block text-sm font-medium text-amber-700 dark:text-amber-300 mb-2"
          >
            Subcategory
          </label>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="subcat in tadaSubcategoryOptions"
              :key="subcat.value"
              type="button"
              class="px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5"
              :class="
                tadaSubcategory === subcat.value
                  ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 ring-2 ring-amber-500'
                  : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600'
              "
              @click="tadaSubcategory = subcat.value"
            >
              <span>{{ subcat.emoji }}</span>
              <span>{{ subcat.label }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Notes (only in single mode) -->
      <div v-if="!multiTadaMode">
        <label
          for="notes"
          class="block text-sm font-medium text-amber-700 dark:text-amber-300 mb-2"
        >
          Details (optional)
        </label>
        <textarea
          id="notes"
          ref="notesTextarea"
          v-model="notes"
          rows="4"
          placeholder="Add any details you want to remember..."
          class="journal-textarea w-full px-5 py-4 rounded-xl border border-amber-200 dark:border-amber-700 bg-white/80 dark:bg-stone-800/80 text-stone-800 dark:text-stone-100 placeholder-amber-400/60 dark:placeholder-amber-500/60 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-300 dark:focus:border-amber-600 focus:bg-white dark:focus:bg-stone-800 transition-all duration-200"
          @input="autoGrow"
        />
      </div>

      <!-- Submit button with celebration styling -->
      <button
        type="submit"
        :disabled="
          isSubmitting ||
          (multiTadaMode
            ? multiTadaList.length === 0
            : !title.trim() && !notes.trim())
        "
        class="w-full py-4 px-4 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 disabled:from-stone-300 disabled:to-stone-300 dark:disabled:from-stone-600 dark:disabled:to-stone-600 text-white font-bold text-xl rounded-xl transition-all transform hover:scale-105 disabled:hover:scale-100 shadow-lg disabled:shadow-none flex items-center justify-center gap-3"
      >
        <span v-if="isSubmitting">Saving...</span>
        <template v-else-if="multiTadaMode">
          <span class="text-3xl">⚡</span>
          <span>Save {{ multiTadaList.length }} Ta-Das!</span>
        </template>
        <template v-else>
          <span class="text-3xl">⚡</span>
          <span>Ta-Da!</span>
        </template>
      </button>
    </form>

    <!-- Recent Ta-das Section -->
    <div class="mt-8">
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-lg font-semibold text-stone-700 dark:text-stone-200">
          Recent Ta-Das
        </h2>
        <NuxtLink
          to="/tada/history"
          class="text-sm text-amber-600 dark:text-amber-400 hover:underline"
        >
          View all →
        </NuxtLink>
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
            class="flex items-center gap-3 rounded-xl p-3 border transition-all cursor-pointer"
            :class="
              group.tier === 'archive'
                ? 'bg-white/60 dark:bg-cosmic-indigo/55 border-text-light-muted/10 dark:border-text-dark-muted/15 opacity-85 hover:opacity-100 hover:border-gold-light/40'
                : 'bg-white/90 dark:bg-cosmic-indigo/85 border-text-light-muted/15 dark:border-text-dark-muted/20 hover:border-gold-light/50 dark:hover:border-gold-dark/50'
            "
            @click="handleRecentEntryClick(entry, $event)"
          >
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
              <div
                class="flex items-center gap-2 text-xs text-text-light-muted dark:text-text-dark-muted"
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
      entry-name="this Ta-Da!"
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
