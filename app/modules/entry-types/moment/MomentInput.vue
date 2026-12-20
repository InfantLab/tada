<script setup lang="ts">
/**
 * MomentInput — Core input component for the moment entry type module.
 *
 * Features:
 * - Subcategory types: magic, dream, gratitude, journal
 * - Voice input with LLM extraction
 * - Dream-specific fields (vividness, lucid)
 * - Ta-da extraction from voice input
 * - Recent moments list with type filtering
 */
import type { Attachment, Entry } from "~/server/db/schema";
import type { ExtractedTada } from "~/types/extraction";
import type { PendingPhoto } from "~/components/PhotoPickerStrip.vue";
import {
  formatEntryTimestamp,
  groupEntriesByTimeBucket,
} from "~/utils/timePassage";

const router = useRouter();
const toast = useToast();
const { createEntry, isLoading: isSaving } = useEntryEngine();
const {
  uploadPhotosForEntry,
  fetchAttachmentsByEntryIds,
  isUploading: isUploadingPhotos,
} = useAttachments();
const llmStructure = useLLMStructure();

// Voice UI state
const showVoicePanel = ref(false);
const isRecording = ref(false);

type MomentFlavour = "journal" | "magic" | "dream" | "gratitude";
type MomentFilter = "all" | MomentFlavour;

interface MomentFlavourDef {
  value: MomentFlavour;
  label: string;
  emoji: string;
  placeholder: string;
  activeClass: string;
}

const MOMENT_FLAVOURS: MomentFlavourDef[] = [
  {
    value: "journal",
    label: "Journal",
    emoji: "🪶",
    placeholder: "What's on your mind?",
    activeClass:
      "bg-lotus-teal/15 border-lotus-teal text-text-light-primary dark:text-text-dark-primary shadow-xs",
  },
  {
    value: "magic",
    label: "Magic",
    emoji: "🪄",
    placeholder: "What sparked that magic?",
    activeClass:
      "bg-gold-highlight/30 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-gold-dark shadow-xs",
  },
  {
    value: "dream",
    label: "Dream",
    emoji: "🌙",
    placeholder: "What happened in the dream?",
    activeClass:
      "bg-indigo-500/15 dark:bg-indigo-400/20 border-indigo-400 dark:border-indigo-400 text-indigo-800 dark:text-indigo-200 shadow-xs",
  },
  {
    value: "gratitude",
    label: "Gratitude",
    emoji: "🙏",
    placeholder: "What are you grateful for?",
    activeClass:
      "bg-amber-400/20 dark:bg-amber-400/20 border-amber-500 dark:border-amber-400 text-amber-900 dark:text-amber-200 shadow-xs",
  },
];

// Voice input subcategory
const voiceSubcategory = ref<MomentFlavour>("journal");

// Optional custom emoji override (clears when switching flavour unless picked)
const customEmojiOverride = ref<string>("");
const showEmojiPicker = ref(false);

const activeFlavour = computed<MomentFlavourDef>(() => {
  return (
    MOMENT_FLAVOURS.find((f) => f.value === voiceSubcategory.value) ??
    MOMENT_FLAVOURS[0]!
  );
});

const displayMomentEmoji = computed(
  () => customEmojiOverride.value || activeFlavour.value.emoji,
);

function selectFlavour(flavour: MomentFlavour) {
  voiceSubcategory.value = flavour;
  customEmojiOverride.value = "";
}

function handleMomentEmojiSelect(emoji: string) {
  customEmojiOverride.value = emoji;
}

// Text input form state
const title = ref("");
const notes = ref("");
const notesTextarea = ref<HTMLTextAreaElement | null>(null);
const pendingPhotos = ref<PendingPhoto[]>([]);
const attachmentsByEntry = ref<Record<string, Attachment[]>>({});

// Dream-specific fields
const dreamVividness = ref<number>(0);
const dreamLucid = ref(false);

// Extracted ta-das from voice
const extractedTadas = ref<ExtractedTada[]>([]);

// Celebration state
const showCelebration = ref(false);

const groupedMoments = computed(() =>
  groupEntriesByTimeBucket(filteredEntries.value),
);

function formatMomentTimestamp(ts: string): string {
  return formatEntryTimestamp(new Date(ts));
}

// Fetch journal entries from API
const MOMENT_TYPES = [
  "moment",
  "dream",
  "journal",
  "note",
  "gratitude",
  "magic",
  "reflection",
  "memory",
];
const entries = ref<Entry[]>([]);
const isLoading = ref(true);
const error = ref<string | null>(null);
const selectedType = ref<MomentFilter>("all");

// Navigate to entry only if no text was selected
function handleEntryClick(entry: Entry, event: MouseEvent) {
  const selection = window.getSelection();
  if (selection && selection.toString().trim().length > 0) {
    return;
  }
  if ((event.target as HTMLElement).closest("a, button")) {
    return;
  }
  router.push(`/entry/${entry.id}`);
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

onMounted(async () => {
  try {
    // Fetch moment-type entries (journal subcategories)
    const data = await $fetch<{
      entries: Entry[];
      nextCursor: string | null;
      hasMore: boolean;
    }>("/api/entries", { params: { limit: 100 } });
    entries.value = data.entries.filter(
      (e) =>
        MOMENT_TYPES.includes(e.type) ||
        e.category === "moments" ||
        e.subcategory === "journal",
    );
    attachmentsByEntry.value = await fetchAttachmentsByEntryIds(
      entries.value.map((e) => e.id),
    );
  } catch (err: unknown) {
    logError("moments.fetchEntries", err);
    error.value = getErrorMessage(err, "Failed to load entries");
  } finally {
    isLoading.value = false;
  }
});

const filteredEntries = computed(() => {
  if (selectedType.value === "all") return entries.value;
  return entries.value.filter(
    (e) =>
      e.type === selectedType.value || e.subcategory === selectedType.value,
  );
});

function getTypeIcon(type: string, subcategory?: string | null): string {
  const sub = subcategory || type;
  switch (sub) {
    case "dream":
      return "🌙";
    case "magic":
      return "🪄";
    case "gratitude":
      return "🙏";
    case "journal":
    case "note": // backward compat
      return "🪶";
    default:
      return "✨";
  }
}

/**
 * Smart split of transcribed text into title and notes
 */
function splitTitleAndNotes(text: string): { title: string; notes: string } {
  const trimmed = text.trim();

  if (trimmed.length <= 60) {
    return { title: trimmed, notes: "" };
  }

  const sentenceMatch = trimmed.match(/^(.+?[.!?])\s+/);
  if (sentenceMatch && sentenceMatch[1].length <= 80) {
    return {
      title: sentenceMatch[1].trim(),
      notes: trimmed.slice(sentenceMatch[0].length).trim(),
    };
  }

  const breakMatch = trimmed.slice(0, 80).match(/^(.+?[,\-:—])\s+/);
  if (breakMatch && breakMatch[1].length >= 15) {
    return {
      title: breakMatch[1].trim(),
      notes: trimmed.slice(breakMatch[0].length).trim(),
    };
  }

  const first60 = trimmed.slice(0, 60);
  const lastSpace = first60.lastIndexOf(" ");

  if (lastSpace > 20) {
    return {
      title: trimmed.slice(0, lastSpace).trim(),
      notes: trimmed.slice(lastSpace + 1).trim(),
    };
  }

  return {
    title: trimmed.slice(0, 60).trim(),
    notes: trimmed.slice(60).trim(),
  };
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

// Text form submission handler
async function handleTextSubmit() {
  if (
    !title.value.trim() &&
    !notes.value.trim() &&
    pendingPhotos.value.length === 0
  ) {
    toast.error("Please enter a title, notes, or add a photo");
    return;
  }

  try {
    // Build entry data, including dream-specific fields
    const entryData: Record<string, unknown> = {
      source: showVoicePanel.value ? "voice" : "text",
    };
    if (voiceSubcategory.value === "dream") {
      if (dreamVividness.value > 0) entryData["vivid"] = dreamVividness.value;
      if (dreamLucid.value) entryData["lucid"] = true;
    }

    const fallbackTitle =
      pendingPhotos.value.length > 0 ? "Photo moment" : "Untitled moment";

    const result = await createEntry(
      {
        type: "moment",
        subcategory: voiceSubcategory.value,
        name: title.value.trim() || fallbackTitle,
        notes: notes.value.trim() || undefined,
        emoji: displayMomentEmoji.value,
        timestamp: new Date().toISOString(),
        data: entryData,
      },
      { skipSuccessToast: true },
    );

    if (result) {
      let photoSuffix = "";
      if (pendingPhotos.value.length > 0) {
        const filesToUpload = pendingPhotos.value.map((p) => p.file);
        const { uploaded, failed } = await uploadPhotosForEntry(
          result.id,
          filesToUpload,
        );
        if (uploaded.length > 0) {
          photoSuffix = ` with ${uploaded.length} ${uploaded.length === 1 ? "photo" : "photos"}`;
        }
        if (failed > 0) {
          toast.error(
            `${failed} ${failed === 1 ? "photo" : "photos"} failed to upload`,
          );
        }
        for (const p of pendingPhotos.value) {
          URL.revokeObjectURL(p.previewUrl);
        }
        pendingPhotos.value = [];
      }

      toast.success(
        `${voiceSubcategory.value === "magic" ? "🪄 Magic moment" : "📝 Moment"} saved${photoSuffix}!`,
      );

      // Save extracted ta-das if any
      if (extractedTadas.value.length > 0) {
        await saveTadas();
      }

      // Clear form
      title.value = "";
      notes.value = "";
      customEmojiOverride.value = "";
      dreamVividness.value = 0;
      dreamLucid.value = false;
      showVoicePanel.value = false;
      extractedTadas.value = [];

      // Refresh entries
      await refreshEntries();
    }
  } catch (err) {
    logError("moments.saveTextEntry", err);
    toast.error(getErrorMessage(err, "Failed to save moment"));
  }
}

// Handle microphone button click
function handleMicClick() {
  showVoicePanel.value = true;
  isRecording.value = true;
}

// Voice input handlers
async function handleVoiceComplete(
  _blob: Blob,
  _duration: number,
  transcription: string,
) {
  isRecording.value = false;

  if (!transcription?.trim()) {
    toast.error("No speech detected. Please try again.");
    showVoicePanel.value = false;
    return;
  }

  try {
    // Process with LLM to extract ta-das and detect type
    const extraction = await llmStructure.extractTadas(transcription);

    // Store extracted ta-das
    if (extraction.tadas && extraction.tadas.length > 0) {
      extractedTadas.value = extraction.tadas;
    }

    // Detect type/subcategory from journal type if available
    if (extraction.journalType) {
      const typeMap: Record<string, typeof voiceSubcategory.value> = {
        magic: "magic",
        dream: "dream",
        gratitude: "gratitude",
        journal: "journal",
        reflection: "journal",
      };
      const detected = typeMap[extraction.journalType.toLowerCase()];
      if (detected) {
        voiceSubcategory.value = detected;
      }
    }

    // Split text into title and notes smartly
    const text = transcription.trim();
    const { title: extractedTitle, notes: extractedNotes } =
      splitTitleAndNotes(text);

    // Use LLM-extracted title if available and reasonable, otherwise use our split
    if (extraction.title && extraction.title.length <= 80) {
      title.value = extraction.title;
      notes.value = text; // Keep full text as notes for context
    } else {
      title.value = extractedTitle;
      notes.value = extractedNotes;
    }

    // Only keep ta-das that look like actual accomplishments
    if (extraction.tadas && extraction.tadas.length > 0) {
      const meaningfulTadas = extraction.tadas.filter(
        (t) => t.title && t.title.length > 3 && t.title.length < 100,
      );
      extractedTadas.value = meaningfulTadas;
    }
  } catch (err) {
    logError("moments.handleVoiceTranscript", err);
    toast.error(getErrorMessage(err, "Failed to process transcription"));
    showVoicePanel.value = false;
  }
}

async function saveTadas() {
  const { createBatchTadas } = useEntrySave();

  try {
    const result = await createBatchTadas(
      extractedTadas.value.map((tada) => ({
        title: tada.title,
        category: tada.subcategory || "personal",
        significance: tada.significance,
        confidence: tada.confidence || 0.8,
      })),
      `moment-${Date.now()}`, // extractionId
    );

    if (result && result.length > 0) {
      showCelebration.value = true;
      toast.success(
        `${extractedTadas.value.length} ta-da${extractedTadas.value.length > 1 ? "s" : ""}!`,
      );
    }
  } catch (err) {
    logError("moments.saveTadas", err, {
      tadasCount: extractedTadas.value.length,
    });
    toast.error(getErrorMessage(err, "Failed to save accomplishments"));
  }
}

// Handle celebration completion
function onCelebrationComplete() {
  showCelebration.value = false;
  extractedTadas.value = [];
}

async function refreshEntries() {
  try {
    const data = await $fetch<{
      entries: Entry[];
      nextCursor: string | null;
      hasMore: boolean;
    }>("/api/entries", { params: { limit: 100 } });
    entries.value = data.entries.filter(
      (e) =>
        MOMENT_TYPES.includes(e.type) ||
        e.category === "moments" ||
        e.subcategory === "journal",
    );
    attachmentsByEntry.value = await fetchAttachmentsByEntryIds(
      entries.value.map((e) => e.id),
    );
  } catch {
    // Silent refresh failure
  }
}

function handleVoiceError(message: string) {
  toast.error(message);
  isRecording.value = false;
}

function handleVoiceCancel() {
  showVoicePanel.value = false;
  isRecording.value = false;
  extractedTadas.value = [];
}
</script>

<template>
  <div class="max-w-lg mx-auto space-y-6">
    <!-- Lean v0.8 Page Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-text-light-primary dark:text-text-dark-primary">
          Moments
        </h1>
        <p class="text-xs text-text-light-muted dark:text-text-dark-muted">
          Dreams, magic, gratitude & reflections
        </p>
      </div>
      <!-- Green mic button (hidden when voice panel is shown) -->
      <button
        v-if="!showVoicePanel"
        type="button"
        class="w-10 h-10 rounded-full bg-green-500 hover:bg-green-600 text-white flex items-center justify-center shadow-md transition-all hover:scale-105"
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

    <!-- Calm Single-Screen Moment Capture Card -->
    <div
      class="rounded-2xl border border-text-light-muted/15 dark:border-text-dark-muted/20 bg-white/90 dark:bg-cosmic-indigo/90 p-5 shadow-md space-y-4"
    >
      <!-- 4 Emoji-First Flavour Tiles -->
      <div class="grid grid-cols-4 gap-2">
        <button
          v-for="flavour in MOMENT_FLAVOURS"
          :key="flavour.value"
          type="button"
          class="flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border transition-all"
          :class="
            voiceSubcategory === flavour.value
              ? flavour.activeClass
              : 'bg-pearl-base/75 dark:bg-cosmic-void/60 border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light/50'
          "
          @click="selectFlavour(flavour.value)"
        >
          <span class="text-3xl leading-none">{{ flavour.emoji }}</span>
          <span class="text-[11px] font-semibold">{{ flavour.label }}</span>
        </button>
      </div>

      <!-- Voice Panel (shown when recording) -->
      <div
        v-if="showVoicePanel"
        class="rounded-2xl border border-indigo-300/40 dark:border-indigo-500/30 bg-pearl-base/80 dark:bg-cosmic-void/70 p-4"
      >
        <div class="flex justify-center">
          <VoiceRecorder
            mode="journal"
            :autostart="isRecording"
            @complete="handleVoiceComplete"
            @error="handleVoiceError"
            @cancel="handleVoiceCancel"
          />
        </div>
      </div>

      <!-- Text + Photo Input Form -->
      <form class="space-y-3" @submit.prevent="handleTextSubmit">
        <!-- Customisable Emoji + Title Row -->
        <div class="flex items-center gap-2.5">
          <button
            type="button"
            class="group relative w-14 h-14 rounded-2xl bg-pearl-base dark:bg-cosmic-void/75 border border-text-light-muted/20 dark:border-text-dark-muted/25 hover:border-gold-light dark:hover:border-gold-dark flex items-center justify-center shrink-0 transition-all"
            title="Tap to customise emoji"
            @click="showEmojiPicker = true"
          >
            <span class="text-4xl leading-none group-hover:scale-110 transition-transform">
              {{ displayMomentEmoji }}
            </span>
            <span
              class="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white dark:bg-cosmic-indigo border border-text-light-muted/25 dark:border-text-dark-muted/30 text-[10px] flex items-center justify-center text-text-light-muted dark:text-text-dark-muted shadow-xs"
            >
              ✎
            </span>
          </button>

          <input
            id="title"
            v-model="title"
            type="text"
            :placeholder="activeFlavour.placeholder"
            class="flex-1 min-w-0 px-4 py-3.5 text-base font-semibold rounded-2xl border border-text-light-muted/20 dark:border-text-dark-muted/25 bg-pearl-base/80 dark:bg-cosmic-void/70 text-text-light-primary dark:text-text-dark-primary placeholder:text-text-light-muted/75 dark:placeholder:text-text-dark-muted/70 focus:outline-none focus:ring-2 focus:ring-gold-light dark:focus:ring-gold-dark focus:border-transparent"
          />
        </div>

        <!-- Notes textarea -->
        <textarea
          id="notes"
          ref="notesTextarea"
          v-model="notes"
          rows="3"
          placeholder="Add details, sensory memories, or reflections (optional)…"
          class="w-full px-4 py-3 text-sm leading-relaxed rounded-2xl border border-text-light-muted/20 dark:border-text-dark-muted/25 bg-pearl-base/65 dark:bg-cosmic-void/55 text-text-light-primary dark:text-text-dark-primary placeholder:text-text-light-muted/70 dark:placeholder:text-text-dark-muted/65 focus:outline-none focus:ring-2 focus:ring-gold-light dark:focus:ring-gold-dark focus:border-transparent resize-none"
          @input="autoGrow"
        />

        <!-- Dream-specific fields (only when Dream is active) -->
        <div
          v-if="voiceSubcategory === 'dream'"
          class="flex flex-wrap items-end gap-5 rounded-2xl border border-indigo-400/30 bg-indigo-500/10 dark:bg-indigo-950/40 p-3.5"
        >
          <!-- Vividness -->
          <div class="flex-1 min-w-[160px]">
            <label class="block text-xs font-semibold text-indigo-700 dark:text-indigo-300 mb-1.5">
              ✨ How vivid?
            </label>
            <div class="flex gap-1">
              <button
                v-for="level in 5"
                :key="level"
                type="button"
                class="w-9 h-9 rounded-xl text-lg transition-all"
                :class="
                  dreamVividness >= level
                    ? 'scale-110 bg-indigo-500/15'
                    : 'grayscale opacity-40 hover:opacity-75 hover:grayscale-0'
                "
                :title="`Vividness ${level}/5`"
                @click="dreamVividness = dreamVividness === level ? 0 : level"
              >
                ⭐
              </button>
            </div>
          </div>

          <!-- Lucid -->
          <div>
            <label class="block text-xs font-semibold text-indigo-700 dark:text-indigo-300 mb-1.5">
              🔮 Lucid?
            </label>
            <button
              type="button"
              class="px-4 py-1.5 rounded-xl text-xs font-bold transition-all border"
              :class="
                dreamLucid
                  ? 'bg-indigo-500 border-indigo-400 text-white shadow-sm'
                  : 'bg-white/80 dark:bg-cosmic-void/70 border-text-light-muted/20 dark:border-text-dark-muted/25 text-text-light-muted dark:text-text-dark-muted hover:border-indigo-400'
              "
              @click="dreamLucid = !dreamLucid"
            >
              {{ dreamLucid ? "🌟 Lucid" : "No" }}
            </button>
          </div>
        </div>

        <!-- Extracted Ta-das Panel (if any) -->
        <div
          v-if="extractedTadas.length > 0"
          class="rounded-2xl border border-gold-light/35 dark:border-gold-dark/35 bg-gold-highlight/20 dark:bg-gold-dark/10 p-3.5"
        >
          <div class="flex items-center justify-between mb-2">
            <h4 class="text-xs font-bold text-text-light-primary dark:text-gold-dark">
              ⚡ Ta-das detected ({{ extractedTadas.length }})
            </h4>
            <button
              type="button"
              class="text-xs text-text-light-muted hover:text-text-light-primary dark:text-text-dark-muted dark:hover:text-text-dark-primary"
              @click="extractedTadas = []"
            >
              Clear all
            </button>
          </div>
          <ul class="space-y-1">
            <li
              v-for="(tada, idx) in extractedTadas"
              :key="idx"
              class="flex items-center justify-between text-xs text-text-light-primary dark:text-text-dark-primary bg-white/80 dark:bg-cosmic-void/70 rounded-lg px-2.5 py-1.5"
            >
              <span>• {{ tada.title }}</span>
              <button
                type="button"
                class="ml-2 p-0.5 text-text-light-muted hover:text-red-500 rounded transition-colors"
                title="Remove"
                @click="extractedTadas.splice(idx, 1)"
              >
                ✕
              </button>
            </li>
          </ul>
          <p class="text-[11px] text-text-light-muted dark:text-text-dark-muted mt-2">
            Saved alongside this moment · remove any you don't want
          </p>
        </div>

        <!-- Photos + Solar-Gold Save row -->
        <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
          <PhotoPickerStrip
            v-model="pendingPhotos"
            compact
            :disabled="isSaving || isUploadingPhotos"
          />

          <button
            type="submit"
            :disabled="
              isSaving ||
              isUploadingPhotos ||
              (!title.trim() && !notes.trim() && pendingPhotos.length === 0)
            "
            class="px-6 py-2.5 rounded-2xl font-bold text-sm transition-all shadow-md ml-auto flex items-center gap-2"
            :class="
              !isSaving &&
              !isUploadingPhotos &&
              (title.trim() || notes.trim() || pendingPhotos.length > 0)
                ? 'bg-gold-light dark:bg-gold-dark text-text-light-primary dark:text-cosmic-void hover:opacity-95 active:scale-[0.99]'
                : 'bg-pearl-mist dark:bg-cosmic-void/50 text-text-light-muted dark:text-text-dark-muted cursor-not-allowed shadow-none'
            "
          >
            <span v-if="isUploadingPhotos">Uploading photo…</span>
            <span v-else-if="isSaving">Saving…</span>
            <template v-else>
              <span>{{ displayMomentEmoji }}</span>
              <span>Save Moment</span>
            </template>
          </button>
        </div>
      </form>
    </div>

    <!-- Type filter pills -->
    <div class="flex gap-1.5 overflow-x-auto pb-1">
      <button
        v-for="tab in [
          { value: 'all' as MomentFilter, label: 'All' },
          { value: 'magic' as MomentFilter, label: '🪄 Magic' },
          { value: 'dream' as MomentFilter, label: '🌙 Dreams' },
          { value: 'gratitude' as MomentFilter, label: '🙏 Gratitude' },
          { value: 'journal' as MomentFilter, label: '🪶 Journal' },
        ]"
        :key="tab.value"
        type="button"
        class="px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-all"
        :class="
          selectedType === tab.value
            ? 'bg-gold-light dark:bg-gold-dark border-gold-light dark:border-gold-dark text-text-light-primary dark:text-cosmic-void shadow-xs'
            : 'bg-white/80 dark:bg-cosmic-indigo/75 border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light/50'
        "
        @click="selectedType = tab.value"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- Loading state -->
    <div v-if="isLoading" class="flex items-center justify-center py-12">
      <div
        class="animate-spin rounded-full h-7 w-7 border-2 border-gold-dark border-t-transparent"
      />
    </div>

    <!-- Empty state -->
    <div
      v-else-if="filteredEntries.length === 0"
      class="text-center py-10 rounded-2xl bg-white/60 dark:bg-cosmic-indigo/60 border border-text-light-muted/15 dark:border-text-dark-muted/20"
    >
      <div class="text-5xl mb-3">{{ activeFlavour.emoji }}</div>
      <h2 class="text-base font-semibold text-text-light-primary dark:text-text-dark-primary mb-1">
        No moments yet
      </h2>
      <p class="text-xs text-text-light-muted dark:text-text-dark-muted max-w-xs mx-auto">
        Capture magic moments, dreams, gratitude, or a quick photo above.
      </p>
    </div>

    <!-- Entries list (grouped with clear time-passage chapters & gap dividers) -->
    <div v-else class="space-y-4">
      <div
        v-for="group in groupedMoments"
        :key="group.key"
        class="space-y-2.5"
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
          class="rounded-xl p-4 shadow-sm border transition-all cursor-pointer"
          :class="
            group.tier === 'archive'
              ? 'bg-white/65 dark:bg-cosmic-indigo/55 border-text-light-muted/10 dark:border-text-dark-muted/15 opacity-85 hover:opacity-100 hover:border-gold-light/40'
              : 'bg-white/90 dark:bg-cosmic-indigo/85 border-text-light-muted/15 dark:border-text-dark-muted/20 hover:border-tada-300 dark:hover:border-tada-600'
          "
          @click="handleEntryClick(entry, $event)"
        >
          <div class="flex items-start gap-3">
            <!-- Generous Emoji Tile -->
            <div
              class="flex-shrink-0 w-12 h-12 rounded-2xl bg-pearl-base dark:bg-cosmic-void/70 border border-text-light-muted/15 dark:border-text-dark-muted/20 flex items-center justify-center text-3xl"
            >
              {{ entry.emoji || getTypeIcon(entry.type, entry.subcategory) }}
            </div>

            <!-- Content -->
            <div class="flex-1 min-w-0">
              <div class="flex items-center justify-between gap-2 mb-1">
                <h3
                  class="font-semibold text-text-light-primary dark:text-text-dark-primary truncate"
                >
                  {{ entry.name }}
                </h3>
                <span
                  class="text-xs text-text-light-muted dark:text-text-dark-muted whitespace-nowrap"
                >
                  {{ formatMomentTimestamp(entry.timestamp) }}
                </span>
              </div>
              <p
                v-if="entry.notes"
                class="text-sm text-text-light-secondary dark:text-text-dark-secondary line-clamp-2"
              >
                {{ entry.notes }}
              </p>

              <!-- Photo strip -->
              <AttachmentGallery
                v-if="attachmentsByEntry[entry.id]?.length"
                :attachments="attachmentsByEntry[entry.id]"
                strip
                class="mt-2.5"
              />

              <!-- Dream-specific metadata -->
              <div
                v-if="
                  (entry.type === 'dream' || entry.subcategory === 'dream') &&
                  entry.data &&
                  typeof entry.data === 'object'
                "
                class="flex gap-2 mt-2"
              >
                <span
                  v-if="'lucid' in entry.data && entry.data['lucid']"
                  class="text-xs px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300"
                >
                  Lucid
                </span>
                <span
                  v-if="'vivid' in entry.data && entry.data['vivid']"
                  class="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300"
                >
                  Vivid: {{ entry.data["vivid"] }}/5
                </span>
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

    <!-- Emoji picker for optional custom moment emoji -->
    <EmojiPicker
      v-model="showEmojiPicker"
      :entry-name="title || activeFlavour.label"
      @select="handleMomentEmojiSelect"
    />

    <!-- Celebration overlay -->
    <CelebrationOverlay
      :show="showCelebration"
      :sound-file="getTadaSoundFile()"
      @complete="onCelebrationComplete"
    />
  </div>
</template>

<style scoped>
/* Page-specific styles */
</style>
