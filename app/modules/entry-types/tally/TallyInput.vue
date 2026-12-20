<script setup lang="ts">
/**
 * TallyInput — v0.8 visual-first tally capture.
 *
 * Leads with big emoji tap-targets for your regular actions (ActionDock),
 * pairs them with a playful tactile counter (tap/hold/swipe/type),
 * keeps typing + emoji picker as a clean custom fallback, and retains
 * voice tally capture ("10 push-ups, 12 kettlebells, 30 squats").
 */
import type { Attachment, Entry } from "~/server/db/schema";
import type { ExtractedTally } from "~/utils/tallyExtractor";
import type { TallyActionItem } from "~/components/tally/ActionDock.vue";
import type { PendingPhoto } from "~/components/PhotoPickerStrip.vue";
import {
  CATEGORY_DEFAULTS,
  getSubcategoriesForCategory,
} from "~/utils/categoryDefaults";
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
const {
  loadPreferences,
  getTallyPresets,
  addTallyPreset,
  removeTallyPreset,
  getMergedSubcategories,
  addCustomSubcategory,
} = usePreferences();

/** Canonical key so "Press-ups", "Press ups", and "pressups" stay one item. */
function normalizeActivityKey(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

// Voice input state
const showVoiceInput = ref(false);
const isRecording = ref(false);
const pendingTallies = ref<ExtractedTally[]>([]);

function handleMicClick() {
  showVoiceInput.value = true;
  isRecording.value = true;
}

// Active tally state
const activityName = ref("");
const count = ref(10);
const category = ref("movement");
const subcategory = ref("strength");
const customEmoji = ref<string>(""); // Explicit override from preset or EmojiPicker
const notes = ref("");
const pendingPhotos = ref<PendingPhoto[]>([]);
const attachmentsByEntry = ref<Record<string, Attachment[]>>({});
const showCustomPanel = ref(false);
const showNotesInput = ref(false);
const showEmojiPicker = ref(false);
const emojiPickerMode = ref<"activity" | "new-type">("activity");
const isSavingPreset = ref(false);
const customInputRef = ref<HTMLInputElement | null>(null);

// Inline "Add new type (subcategory)" state
const showAddTypeRow = ref(false);
const newTypeName = ref("");
const newTypeEmoji = ref("🏷️");
const isAddingType = ref(false);
const newTypeInputRef = ref<HTMLInputElement | null>(null);

const tallyCategoryOptions = [
  { value: "movement", label: "Movement", emoji: "🏃" },
  { value: "health", label: "Health", emoji: "💚" },
  { value: "learning", label: "Learning", emoji: "📚" },
  { value: "creative", label: "Creative", emoji: "🎨" },
  { value: "life_admin", label: "Life Admin", emoji: "🏠" },
  { value: "mindfulness", label: "Mindfulness", emoji: "🧘" },
];

const activeCategoryName = computed(() => {
  return (
    tallyCategoryOptions.find((c) => c.value === category.value)?.label ??
    CATEGORY_DEFAULTS[category.value]?.label ??
    category.value
  );
});

const tallySubcategoryOptions = computed(() => {
  return getMergedSubcategories(category.value);
});

const activeSubcategoryDef = computed(() => {
  return (
    tallySubcategoryOptions.value.find((s) => s.slug === subcategory.value) ??
    null
  );
});

const activeCategoryBreadcrumb = computed(() => {
  return [activeCategoryName.value, activeSubcategoryDef.value?.label]
    .filter(Boolean)
    .join(" › ");
});

function selectNewCategory(catSlug: string) {
  category.value = catSlug;
  const subs = getMergedSubcategories(catSlug);
  subcategory.value = subs[0]?.slug ?? "";
  showAddTypeRow.value = false;
}

function selectNewSubcategory(subSlug: string) {
  subcategory.value = subSlug;
  customEmoji.value = ""; // Follow the chosen type's icon unless customised after
  const subDef = tallySubcategoryOptions.value.find((s) => s.slug === subSlug);
  if (subDef && !activityName.value.trim()) {
    activityName.value = subDef.label;
  }
}

async function openAddTypeRow() {
  showAddTypeRow.value = !showAddTypeRow.value;
  if (showAddTypeRow.value) {
    newTypeName.value = "";
    newTypeEmoji.value = activeSubcategoryDef.value?.emoji || "🏷️";
    await nextTick();
    newTypeInputRef.value?.focus();
  }
}

async function handleCreateType() {
  const name = newTypeName.value.trim();
  if (!name || isAddingType.value) return;
  isAddingType.value = true;
  try {
    const created = await addCustomSubcategory(
      category.value,
      name,
      newTypeEmoji.value,
    );
    if (!created) {
      toast.error("Couldn't add type — please try again");
      return;
    }
    subcategory.value = created.slug;
    customEmoji.value = created.emoji;
    if (!activityName.value.trim()) {
      activityName.value = created.label;
    }
    showAddTypeRow.value = false;
    newTypeName.value = "";
    toast.success(`Added ${created.emoji} “${created.label}” under ${activeCategoryName.value}`);
  } finally {
    isAddingType.value = false;
  }
}

function openEmojiPickerFor(mode: "activity" | "new-type") {
  emojiPickerMode.value = mode;
  showEmojiPicker.value = true;
}

function handleEmojiPicked(picked: string) {
  if (emojiPickerMode.value === "new-type") {
    newTypeEmoji.value = picked;
  } else {
    customEmoji.value = picked;
  }
}

// Data lists
const entries = ref<Entry[]>([]);
const isLoading = ref(true);
const error = ref<string | null>(null);
const activityPresets = computed(() => getTallyPresets());
const suggestions = ref<
  Array<{ name: string; category?: string; count: number }>
>([]);
const showSuggestions = ref(false);
const recentCountsForActivity = ref<number[]>([]);

const DEFAULT_QUICK_COUNTS = [5, 10, 15, 20, 25, 30, 50];

/** Specific keyword emoji (returns null instead of falling back to category!). */
function inferSpecificKeywordEmoji(name: string): string | null {
  const lower = name.toLowerCase();
  if (/kettlebell|lift|gym|weight|deadlift|bench/.test(lower)) return "🏋️";
  if (/push|press|pull|chin|dip|curl|rep|arm/.test(lower)) return "💪";
  if (/squat|lunge|leg|calf/.test(lower)) return "🦵";
  if (/water|glass|hydrat|drink|cup/.test(lower)) return "💧";
  if (/page|read|book|chapter/.test(lower)) return "📖";
  if (/walk|step/.test(lower)) return "🚶";
  if (/run|sprint|lap/.test(lower)) return "🏃";
  if (/swim/.test(lower)) return "🏊";
  if (/breath|meditat|sit/.test(lower)) return "🧘";
  if (/plank|core|abs|sit-?up|crunch/.test(lower)) return "🔥";
  if (/stretch|yoga/.test(lower)) return "🧘‍♀️";
  if (/fruit|veg|salad/.test(lower)) return "🥗";
  return null;
}

function inferTallyEmoji(
  name: string,
  cat?: string | null,
  sub?: string | null,
): string {
  // 1. Subcategory (type) emoji first
  if (cat && sub) {
    const subDef = getMergedSubcategories(cat).find((s) => s.slug === sub);
    if (subDef?.emoji) return subDef.emoji;
  }
  // 2. Specific activity keyword
  const kw = inferSpecificKeywordEmoji(name);
  if (kw) return kw;
  // 3. Category emoji only as last resort
  if (cat && CATEGORY_DEFAULTS[cat]) return CATEGORY_DEFAULTS[cat]!.emoji;
  return "✨";
}

function getEntryCount(entry: Entry): number {
  if (entry.data && typeof entry.data === "object" && "count" in entry.data) {
    return Number(entry.data["count"]) || 0;
  }
  return 0;
}

function getEntryEmoji(entry: Entry): string {
  if (entry.emoji) return entry.emoji;
  return inferTallyEmoji(entry.name, entry.category, entry.subcategory);
}

// Merge saved presets + recent history, deduplicated by normalized canonical key
// so "Press-ups" and "Press ups" never duplicate on the dock.
const dockActions = computed<TallyActionItem[]>(() => {
  const seen = new Map<string, TallyActionItem>();

  const lastMeta = new Map<
    string,
    { count: number; emoji?: string; cat?: string; sub?: string }
  >();
  for (const e of entries.value) {
    const key = normalizeActivityKey(e.name);
    if (key && !lastMeta.has(key)) {
      lastMeta.set(key, {
        count: getEntryCount(e) || 10,
        emoji: e.emoji || undefined,
        cat: e.category || undefined,
        sub: e.subcategory || undefined,
      });
    }
  }

  for (const p of activityPresets.value) {
    const key = normalizeActivityKey(p.name);
    if (!key || seen.has(key)) continue;
    const meta = lastMeta.get(key);
    const cat = p.category || meta?.cat || "movement";
    const sub = p.subcategory || meta?.sub;
    seen.set(key, {
      name: p.name,
      category: cat,
      subcategory: sub,
      emoji: p.emoji || meta?.emoji || inferTallyEmoji(p.name, cat, sub),
      isPreset: true,
      lastCount: meta?.count,
    });
  }

  for (const s of suggestions.value) {
    const key = normalizeActivityKey(s.name);
    if (!key || seen.has(key)) continue;
    const meta = lastMeta.get(key);
    const cat = s.category || meta?.cat || "movement";
    const sub = meta?.sub;
    seen.set(key, {
      name: s.name,
      category: cat,
      subcategory: sub,
      emoji: meta?.emoji || inferTallyEmoji(s.name, cat, sub),
      isPreset: false,
      lastCount: meta?.count,
    });
  }

  return [...seen.values()];
});

// Only show matching predictive suggestions once the user has typed at least 1 char
const filteredSuggestions = computed(() => {
  const raw = activityName.value.trim();
  if (!raw) return [];
  const norm = normalizeActivityKey(raw);
  const seen = new Set<string>();
  return suggestions.value.filter((s) => {
    const sNorm = normalizeActivityKey(s.name);
    if (!sNorm || sNorm === norm || seen.has(sNorm)) return false;
    seen.add(sNorm);
    return (
      s.name.toLowerCase().includes(raw.toLowerCase()) ||
      sNorm.includes(norm)
    );
  });
});

// Combine activity-specific recent counts with clean defaults (max 8 chips)
const quickCounts = computed<number[]>(() => {
  const merged = new Set<number>([
    ...recentCountsForActivity.value.slice(0, 4),
    ...DEFAULT_QUICK_COUNTS,
  ]);
  return [...merged].sort((a, b) => a - b).slice(0, 8);
});

const isActivityAPreset = computed(() => {
  const norm = normalizeActivityKey(activityName.value);
  if (!norm) return false;
  return activityPresets.value.some(
    (p) => normalizeActivityKey(p.name) === norm,
  );
});

// Icon priority: explicit custom pick -> selected TYPE (subcategory) -> keyword -> category fallback
const activeEmoji = computed(() => {
  if (customEmoji.value) return customEmoji.value;
  if (activeSubcategoryDef.value?.emoji) return activeSubcategoryDef.value.emoji;
  if (activityName.value.trim()) {
    const kw = inferSpecificKeywordEmoji(activityName.value);
    if (kw) return kw;
  }
  return CATEGORY_DEFAULTS[category.value]?.emoji ?? "✨";
});

onMounted(async () => {
  await loadPreferences();
  await Promise.all([fetchEntries(), fetchSuggestions()]);

  // Auto-select the first regular action so the counter is ready for 1-tap capture
  if (!activityName.value && dockActions.value[0]) {
    selectAction(dockActions.value[0]);
  }
});

async function fetchEntries() {
  try {
    isLoading.value = true;
    const data = await $fetch<{
      entries: Entry[];
      nextCursor: string | null;
      hasMore: boolean;
    }>("/api/entries", {
      query: { type: "tally", limit: 20 },
    });
    entries.value = data.entries;
    attachmentsByEntry.value = await fetchAttachmentsByEntryIds(
      entries.value.map((e) => e.id),
    );
  } catch (err: unknown) {
    logError("tally.fetchEntries", err);
    error.value = getErrorMessage(err, "Failed to load entries");
  } finally {
    isLoading.value = false;
  }
}

async function fetchSuggestions() {
  try {
    const response = await $fetch<{
      suggestions: Array<{ name: string; category?: string; count: number }>;
    }>("/api/activities/recent", {
      query: { type: "tally", limit: 8 },
    });
    suggestions.value = response.suggestions || [];
  } catch {
    suggestions.value = [];
  }
}

async function fetchRecentCounts(name: string) {
  if (!name.trim()) {
    recentCountsForActivity.value = [];
    return;
  }
  try {
    const res = await $fetch<{ counts: Array<{ count: number }> }>(
      "/api/counts/recent",
      { query: { activity: name.trim(), limit: 5 } },
    );
    recentCountsForActivity.value = (res.counts || []).map((c) => c.count);
  } catch {
    recentCountsForActivity.value = [];
  }
}

function selectAction(action: TallyActionItem) {
  activityName.value = action.name;
  category.value = action.category || "movement";
  subcategory.value =
    action.subcategory ||
    getSubcategoriesForCategory(category.value)[0]?.slug ||
    "";
  customEmoji.value = action.emoji;
  if (action.lastCount && action.lastCount > 0) {
    count.value = action.lastCount;
  }
  showCustomPanel.value = false;
  void fetchRecentCounts(action.name);
}

async function openNewActivityPanel() {
  if (showCustomPanel.value && !activityName.value.trim()) {
    showCustomPanel.value = false;
    return;
  }
  showCustomPanel.value = true;
  activityName.value = "";
  customEmoji.value = "";
  category.value = "movement";
  subcategory.value = "strength";
  await nextTick();
  customInputRef.value?.focus();
}

function selectSuggestion(suggestion: { name: string; category?: string }) {
  activityName.value = suggestion.name;
  if (suggestion.category) {
    category.value = suggestion.category;
  }
  customEmoji.value = "";
  showSuggestions.value = false;
  void fetchRecentCounts(suggestion.name);
}

async function checkAndFillCategory() {
  const name = activityName.value.trim();
  if (!name || name.length < 2) return;
  try {
    const response = await $fetch<{ category: string | null; count: number }>(
      "/api/activities/category",
      { query: { name, type: "tally" } },
    );
    if (response.category && response.count > 0) {
      category.value = response.category;
    }
  } catch {
    // Convenience lookup only
  }
}

function hideSuggestions() {
  setTimeout(() => {
    showSuggestions.value = false;
  }, 150);
}

function repeatEntry(entry: Entry) {
  activityName.value = entry.name;
  category.value = entry.category || "movement";
  customEmoji.value = getEntryEmoji(entry);
  const c = getEntryCount(entry);
  if (c > 0) count.value = c;
  showCustomPanel.value = false;
  void fetchRecentCounts(entry.name);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function saveAsPreset() {
  const name = activityName.value.trim();
  if (!name || isActivityAPreset.value || isSavingPreset.value) return;

  isSavingPreset.value = true;
  try {
    const chosenEmoji = activeEmoji.value;
    const ok = await addTallyPreset({
      name,
      category: category.value || "movement",
      subcategory: subcategory.value || undefined,
      emoji: chosenEmoji,
    });
    if (!ok) {
      toast.error("Couldn't save new tally type — please try again");
      return;
    }
    customEmoji.value = chosenEmoji;
    showCustomPanel.value = false;
    toast.success(`Saved ${chosenEmoji} “${name}” to your tally dock!`);
  } finally {
    isSavingPreset.value = false;
  }
}

async function handleRemovePreset(name: string) {
  const ok = await removeTallyPreset(name);
  if (ok) {
    toast.success(`Removed “${name}” from dock`);
  } else {
    toast.error("Couldn't remove shortcut");
  }
}

async function handleSave() {
  const name = activityName.value.trim();
  if (!name || count.value < 1 || isSaving.value || isUploadingPhotos.value) return;

  try {
    const result = await createEntry(
      {
        type: "tally",
        name,
        category: category.value.trim() || "movement",
        subcategory: subcategory.value || undefined,
        emoji: activeEmoji.value,
        count: count.value,
        notes: notes.value.trim() || undefined,
        timestamp: new Date().toISOString(),
        data: { count: count.value },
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
          photoSuffix = ` + ${uploaded.length} 📷`;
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
        `⚡ ${count.value} ${activeEmoji.value} ${name} captured${photoSuffix}!`,
      );
      notes.value = "";
      showNotesInput.value = false;
      await Promise.all([fetchEntries(), fetchSuggestions()]);
      void fetchRecentCounts(name);
    }
  } catch (err) {
    logError("tally.saveTally", err);
    toast.error(getErrorMessage(err, "Failed to save entry"));
  }
}

function handleEntryClick(entry: Entry, event: MouseEvent) {
  const selection = window.getSelection();
  if (selection && selection.toString().trim().length > 0) return;
  if ((event.target as HTMLElement).closest("a, button")) return;
  void router.push(`/entry/${entry.id}`);
}

const groupedTallies = computed(() =>
  groupEntriesByTimeBucket(entries.value),
);

function formatDate(dateStr: string): string {
  return formatEntryTimestamp(new Date(dateStr));
}

// Voice handlers
function handleVoiceTallies(tallies: ExtractedTally[]) {
  isRecording.value = false;
  showVoiceInput.value = false;
  pendingTallies.value = tallies;
  toast.info(
    `Found ${tallies.length} ${tallies.length === 1 ? "tally" : "tallies"} — review below`,
  );
}

function removePendingTally(index: number) {
  pendingTallies.value.splice(index, 1);
}

function clearPendingTallies() {
  pendingTallies.value = [];
}

async function savePendingTallies() {
  let successCount = 0;
  for (const tally of pendingTallies.value) {
    try {
      const result = await createEntry(
        {
          type: "tally",
          name: tally.activity,
          category: tally.category || "movement",
          emoji: tally.emoji || inferTallyEmoji(tally.activity, tally.category),
          count: tally.count,
          timestamp: new Date().toISOString(),
          data: {
            count: tally.count,
            source: "voice",
          },
        },
        { skipSuccessToast: true },
      );
      if (result) successCount++;
    } catch (err) {
      logError("tally.savePendingTallies.saveOne", err);
    }
  }

  if (successCount > 0) {
    toast.success(
      `⚡ Added ${successCount} ${successCount === 1 ? "tally" : "tallies"}!`,
    );
    pendingTallies.value = [];
    await Promise.all([fetchEntries(), fetchSuggestions()]);
  } else {
    toast.error("Failed to save tallies");
  }
}

function handleVoiceNoTallies(transcription: string) {
  isRecording.value = false;
  activityName.value = transcription;
  customEmoji.value = "";
  showVoiceInput.value = false;
  showCustomPanel.value = true;
  toast.info("Couldn't extract counts — set your count below");
}

function handleVoiceError(message: string) {
  isRecording.value = false;
  toast.error(message);
}
</script>

<template>
  <div class="w-full max-w-2xl mx-auto space-y-4">
    <!-- Lean header row: title + consistent green voice mic button -->
    <div class="flex items-center justify-between gap-2 px-0.5">
      <div>
        <h1 class="text-xl font-bold text-text-light-primary dark:text-text-dark-primary">
          Tally
        </h1>
        <p class="text-xs text-text-light-muted dark:text-text-dark-muted">
          Tap an action, spin the count, capture
        </p>
      </div>

      <button
        v-if="!showVoiceInput"
        type="button"
        class="w-10 h-10 rounded-full bg-green-600 hover:bg-green-700 text-white flex items-center justify-center shadow-md transition-transform hover:scale-105 shrink-0"
        title="Voice tally input"
        aria-label="Record voice tally"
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

    <!-- Voice Input Panel -->
    <Transition
      enter-active-class="transition-all duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition-all duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-2"
    >
      <div
        v-if="showVoiceInput"
        class="rounded-2xl border border-gold-light/40 dark:border-gold-dark/40 bg-white/85 dark:bg-cosmic-indigo/95 p-5 shadow-sm"
      >
        <div class="mb-3 text-center">
          <h2 class="text-base font-bold text-text-light-primary dark:text-text-dark-primary">
            Voice Tally
          </h2>
          <p class="text-xs text-text-light-muted dark:text-text-dark-muted">
            Say “10 push-ups, 20 kettlebells, 30 squats”
          </p>
        </div>

        <VoiceTallyRecorder
          :autostart="isRecording"
          @tallies="handleVoiceTallies"
          @no-tallies="handleVoiceNoTallies"
          @error="handleVoiceError"
        />
      </div>
    </Transition>

    <!-- Pending Voice Tallies Review Panel -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 scale-95"
      enter-to-class="opacity-100 scale-100"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-95"
    >
      <div
        v-if="pendingTallies.length > 0"
        class="rounded-2xl border border-gold-light dark:border-gold-dark bg-gold-highlight/20 dark:bg-gold-dark/10 p-4 space-y-3"
      >
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-bold text-text-light-primary dark:text-text-dark-primary">
            🎯 Review tallies ({{ pendingTallies.length }})
          </h2>
          <button
            type="button"
            class="text-xs font-semibold text-gold-light dark:text-gold-dark hover:underline"
            @click="clearPendingTallies"
          >
            Clear all
          </button>
        </div>

        <ul class="space-y-2">
          <li
            v-for="(tally, idx) in pendingTallies"
            :key="idx"
            class="bg-white/90 dark:bg-cosmic-indigo rounded-xl px-3.5 py-2.5 border border-text-light-muted/15 dark:border-text-dark-muted/20 space-y-2"
          >
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2.5">
                <span class="text-xl">
                  {{ tally.emoji || inferTallyEmoji(tally.activity, tally.category) }}
                </span>
                <span class="font-bold text-sm text-text-light-primary dark:text-text-dark-primary">
                  {{ tally.count }}× {{ tally.activity }}
                </span>
              </div>
              <button
                type="button"
                class="p-1 text-text-light-muted hover:text-red-500 rounded-lg"
                title="Remove"
                @click="removePendingTally(idx)"
              >
                ✕
              </button>
            </div>
            <div class="flex flex-wrap gap-1">
              <button
                v-for="cat in tallyCategoryOptions"
                :key="cat.value"
                type="button"
                class="px-2 py-0.5 rounded-full text-[11px] font-semibold transition-colors"
                :class="
                  tally.category === cat.value
                    ? 'bg-gold-highlight/50 dark:bg-gold-dark/25 text-text-light-primary dark:text-text-dark-primary'
                    : 'bg-pearl-base dark:bg-cosmic-void/60 text-text-light-muted dark:text-text-dark-muted'
                "
                @click="pendingTallies[idx]!.category = cat.value"
              >
                {{ cat.emoji }} {{ cat.label }}
              </button>
            </div>
          </li>
        </ul>

        <button
          type="button"
          :disabled="isSaving"
          class="w-full py-2.5 rounded-xl bg-gold-light dark:bg-gold-dark text-text-light-primary dark:text-cosmic-void font-bold text-sm hover:opacity-95 disabled:opacity-50"
          @click="savePendingTallies"
        >
          {{ isSaving ? "Saving…" : `Save all (${pendingTallies.length})` }}
        </button>
      </div>
    </Transition>

    <!-- 1. PRIMARY: Visual Regular Actions Dock -->
    <TallyActionDock
      :actions="dockActions"
      :selected-name="activityName"
      :is-custom-open="showCustomPanel"
      @select="selectAction"
      @open-new="openNewActivityPanel"
      @remove="handleRemovePreset"
    />

    <!-- New / Custom Tally Type Panel -->
    <Transition
      enter-active-class="transition-all duration-150 ease-out"
      enter-from-class="opacity-0 -translate-y-1"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition-all duration-100 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-1"
    >
      <div
        v-if="showCustomPanel || dockActions.length === 0"
        class="rounded-2xl bg-white/90 dark:bg-cosmic-indigo/95 border border-lotus-teal/50 p-4 space-y-3 shadow-sm"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold uppercase tracking-wider text-lotus-teal">
            New tally type
          </span>
          <button
            v-if="dockActions.length > 0"
            type="button"
            class="text-xs text-text-light-muted dark:text-text-dark-muted hover:text-text-light-primary dark:hover:text-text-dark-primary"
            @click="showCustomPanel = false"
          >
            ✕ Close
          </button>
        </div>

        <!-- Name + unmistakably customisable Emoji picker button -->
        <div class="flex items-stretch gap-2.5">
          <button
            type="button"
            class="relative flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-2xl bg-pearl-base dark:bg-cosmic-void/80 border-2 border-dashed border-gold-light/65 dark:border-gold-dark/65 hover:border-gold-light dark:hover:border-gold-dark hover:bg-gold-highlight/20 dark:hover:bg-gold-dark/10 transition-colors shrink-0 min-w-[74px]"
            title="Tap to pick any emoji"
            aria-label="Choose custom emoji"
            @click="openEmojiPickerFor('activity')"
          >
            <span class="text-4xl leading-none">{{ activeEmoji }}</span>
            <span class="text-[10px] font-bold text-gold-light dark:text-gold-dark leading-tight">
              ✎ Change
            </span>
          </button>

          <!-- Activity name input with history autocomplete (only shows once typing) -->
          <div class="relative flex-1 min-w-0 flex flex-col justify-center">
            <label
              for="new-tally-name"
              class="text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted mb-1"
            >
              Name
            </label>
            <input
              id="new-tally-name"
              ref="customInputRef"
              v-model="activityName"
              type="text"
              placeholder="e.g. Glasses of water, Pages read, Chin-ups…"
              class="w-full px-3.5 py-2.5 rounded-xl text-sm bg-pearl-base dark:bg-cosmic-void border border-text-light-muted/25 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary placeholder:text-text-light-muted focus:outline-none focus:ring-2 focus:ring-gold-light dark:focus:ring-gold-dark"
              autocomplete="off"
              @focus="showSuggestions = true"
              @blur="
                hideSuggestions();
                checkAndFillCategory();
              "
              @keyup.enter="saveAsPreset"
            />

            <div
              v-if="showSuggestions && filteredSuggestions.length > 0"
              class="absolute top-full left-0 right-0 mt-1 bg-pearl-base dark:bg-cosmic-indigo rounded-xl shadow-lg border border-text-light-muted/20 dark:border-text-dark-muted/25 overflow-hidden z-20"
            >
              <button
                v-for="s in filteredSuggestions"
                :key="s.name"
                type="button"
                class="w-full px-3.5 py-2 text-left text-xs font-medium text-text-light-primary dark:text-text-dark-primary hover:bg-pearl-mist dark:hover:bg-cosmic-void/60 flex items-center gap-2"
                @click="selectSuggestion(s)"
              >
                <span>{{ inferTallyEmoji(s.name, s.category) }}</span>
                <span>{{ s.name }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Category & Type (matching Sessions' two-level visual hierarchy) -->
        <div class="space-y-2.5">
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted">
                Category
              </span>
              <span class="text-xs font-medium text-text-light-secondary dark:text-text-dark-secondary">
                {{ activeCategoryBreadcrumb }}
              </span>
            </div>

            <div class="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              <button
                v-for="cat in tallyCategoryOptions"
                :key="cat.value"
                type="button"
                class="flex flex-col items-center justify-center gap-0.5 py-2 px-1.5 rounded-xl text-xs font-bold border transition-all"
                :class="
                  category === cat.value
                    ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-text-dark-primary shadow-sm'
                    : 'bg-pearl-base dark:bg-cosmic-void/60 border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light/50'
                "
                @click="selectNewCategory(cat.value)"
              >
                <span class="text-lg leading-none">{{ cat.emoji }}</span>
                <span class="text-[11px] truncate max-w-full">{{ cat.label }}</span>
              </button>
            </div>
          </div>

          <!-- Nested Type tray scoped to selected Category + inline "+ Add type" -->
          <div
            class="rounded-xl p-2.5 bg-pearl-base/80 dark:bg-cosmic-void/55 border border-text-light-muted/15 dark:border-text-dark-muted/20 space-y-2"
          >
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted">
                {{ activeCategoryName }} type
              </span>
              <button
                type="button"
                class="text-[11px] font-bold text-lotus-teal hover:underline"
                @click="openAddTypeRow"
              >
                {{ showAddTypeRow ? "Cancel" : "＋ Add type" }}
              </button>
            </div>

            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="sub in tallySubcategoryOptions"
                :key="sub.slug"
                type="button"
                class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors"
                :class="
                  subcategory === sub.slug
                    ? 'bg-lotus-teal/20 border-lotus-teal text-text-light-primary dark:text-text-dark-primary font-bold'
                    : 'bg-white/80 dark:bg-cosmic-indigo/80 border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-lotus-teal/60'
                "
                @click="selectNewSubcategory(sub.slug)"
              >
                <span>{{ sub.emoji }}</span>
                <span>{{ sub.label }}</span>
              </button>

              <button
                v-if="!showAddTypeRow"
                type="button"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border border-dashed border-lotus-teal/50 text-lotus-teal hover:bg-lotus-teal/10 transition-colors"
                @click="openAddTypeRow"
              >
                <span>＋</span>
                <span>Add type</span>
              </button>
            </div>

            <!-- Inline Add Type mini-form -->
            <div
              v-if="showAddTypeRow"
              class="flex items-center gap-1.5 pt-2 border-t border-text-light-muted/15 dark:border-text-dark-muted/15"
            >
              <button
                type="button"
                class="px-2 py-1.5 rounded-xl bg-white dark:bg-cosmic-indigo border border-dashed border-gold-light/60 dark:border-gold-dark/60 text-lg leading-none shrink-0"
                title="Pick icon for new type"
                @click="openEmojiPickerFor('new-type')"
              >
                {{ newTypeEmoji }}
              </button>
              <input
                ref="newTypeInputRef"
                v-model="newTypeName"
                type="text"
                placeholder="New type (e.g. Cold shower, Tea…)"
                class="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl text-xs bg-white dark:bg-cosmic-indigo border border-text-light-muted/20 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary focus:outline-none focus:ring-2 focus:ring-lotus-teal"
                @keyup.enter="handleCreateType"
              />
              <button
                type="button"
                :disabled="!newTypeName.trim() || isAddingType"
                class="px-3 py-1.5 rounded-xl text-xs font-bold bg-lotus-teal text-cosmic-void disabled:opacity-40 shrink-0"
                @click="handleCreateType"
              >
                {{ isAddingType ? "…" : "Add" }}
              </button>
            </div>
          </div>
        </div>

        <!-- Direct Add-to-Dock action -->
        <div class="flex items-center justify-end gap-2 pt-2 border-t border-text-light-muted/15 dark:border-text-dark-muted/15">
          <button
            type="button"
            :disabled="!activityName.trim() || isActivityAPreset || isSavingPreset"
            class="px-4 py-2 rounded-xl text-xs font-bold transition-colors disabled:opacity-40"
            :class="
              activityName.trim() && !isActivityAPreset
                ? 'bg-lotus-teal text-cosmic-void hover:opacity-90'
                : 'bg-pearl-mist dark:bg-cosmic-void/50 text-text-light-muted dark:text-text-dark-muted'
            "
            @click="saveAsPreset"
          >
            <template v-if="isSavingPreset">Saving…</template>
            <template v-else-if="isActivityAPreset">Already on dock</template>
            <template v-else>＋ Add to dock</template>
          </button>
        </div>
      </div>
    </Transition>

    <!-- 2. PLAYFUL COUNTER CARD -->
    <div
      class="rounded-2xl bg-white/85 dark:bg-cosmic-indigo/90 border border-text-light-muted/15 dark:border-text-dark-muted/20 p-5 shadow-sm space-y-4"
    >
      <TallyPlayfulCounter
        v-model="count"
        :activity-name="activityName"
        :emoji="activeEmoji"
        :quick-counts="quickCounts"
      />

      <!-- Optional note + photo strip -->
      <div class="flex flex-col items-center gap-2.5">
        <div class="flex flex-wrap items-center justify-center gap-3">
          <button
            v-if="!showNotesInput"
            type="button"
            class="text-xs font-medium text-text-light-muted dark:text-text-dark-muted hover:text-text-light-primary dark:hover:text-text-dark-primary transition-colors"
            @click="showNotesInput = true"
          >
            📝 Add note
          </button>
          <PhotoPickerStrip
            v-model="pendingPhotos"
            compact
            :disabled="isSaving || isUploadingPhotos"
          />
        </div>
        <input
          v-if="showNotesInput"
          v-model="notes"
          type="text"
          placeholder="Optional note (e.g. 16kg bell, felt strong)…"
          class="w-full px-3.5 py-2 rounded-xl text-xs bg-pearl-base dark:bg-cosmic-void border border-text-light-muted/20 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary placeholder:text-text-light-muted focus:outline-none focus:ring-2 focus:ring-gold-light dark:focus:ring-gold-dark"
        />
      </div>

      <!-- Primary Solar-Gold Capture Button -->
      <button
        type="button"
        :disabled="!activityName.trim() || count < 1 || isSaving || isUploadingPhotos"
        class="w-full py-3.5 rounded-2xl font-bold text-base transition-all shadow-md flex items-center justify-center gap-2"
        :class="
          activityName.trim() && count >= 1 && !isSaving && !isUploadingPhotos
            ? 'bg-gold-light dark:bg-gold-dark text-text-light-primary dark:text-cosmic-void hover:opacity-95 active:scale-[0.99]'
            : 'bg-pearl-mist dark:bg-cosmic-void/50 text-text-light-muted dark:text-text-dark-muted cursor-not-allowed shadow-none'
        "
        @click="handleSave"
      >
        <span v-if="isUploadingPhotos">Uploading photo…</span>
        <span v-else-if="isSaving">Saving…</span>
        <template v-else-if="activityName.trim()">
          <span>⚡</span>
          <span>Add {{ count }} {{ activityName }}</span>
        </template>
        <span v-else>Pick an action above</span>
      </button>
    </div>

    <!-- 3. RECENT TALLIES (consistent with Home cards) -->
    <div>
      <div class="flex items-center justify-between px-1 mb-2">
        <h2 class="text-xs font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted">
          Recent tallies
        </h2>
      </div>

      <div v-if="isLoading" class="flex items-center justify-center py-8">
        <div
          class="animate-spin rounded-full h-7 w-7 border-2 border-gold-dark border-t-transparent"
        />
      </div>

      <div
        v-else-if="entries.length === 0"
        class="text-center py-10 rounded-2xl bg-white/60 dark:bg-cosmic-indigo/60 border border-text-light-muted/15 dark:border-text-dark-muted/20"
      >
        <div class="text-4xl mb-2">💪</div>
        <p class="text-sm font-medium text-text-light-secondary dark:text-text-dark-secondary">
          No tallies yet — tap an action above to capture your first set.
        </p>
      </div>

      <div v-else class="space-y-4">
        <div
          v-for="group in groupedTallies"
          :key="group.key"
          class="space-y-2"
        >
          <!-- Explicit time-gap divider when jumping across weeks/months -->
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

          <!-- Clear time chapter heading -->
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
                : 'bg-white/90 dark:bg-cosmic-indigo/90 border-text-light-muted/15 dark:border-text-dark-muted/20 hover:border-gold-light/50 dark:hover:border-gold-dark/50'
            "
            @click="handleEntryClick(entry, $event)"
          >
            <div class="flex items-center gap-3">
              <!-- Generous Emoji Tile -->
              <div
                class="w-12 h-12 rounded-2xl bg-pearl-base dark:bg-cosmic-void/70 border border-text-light-muted/15 dark:border-text-dark-muted/20 flex items-center justify-center shrink-0"
              >
                <span class="text-3xl leading-none">{{ getEntryEmoji(entry) }}</span>
              </div>

              <!-- Activity name & clear date/time -->
              <div class="flex-1 min-w-0">
                <div class="font-semibold text-sm text-text-light-primary dark:text-text-dark-primary truncate">
                  {{ entry.name }}
                </div>
                <div class="text-xs text-text-light-muted dark:text-text-dark-muted">
                  {{ formatDate(entry.timestamp) }}
                  <template v-if="entry.notes"> · {{ entry.notes }}</template>
                </div>
              </div>

              <!-- Crisp count readout -->
              <span
                class="font-mono text-base font-bold text-gold-light dark:text-gold-dark shrink-0 pr-1"
              >
                ×{{ getEntryCount(entry) }}
              </span>

              <!-- One-tap repeat into counter -->
              <button
                type="button"
                class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-pearl-base dark:bg-cosmic-void/70 border border-text-light-muted/20 dark:border-text-dark-muted/25 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light dark:hover:border-gold-dark hover:text-gold-light dark:hover:text-gold-dark transition-colors shrink-0"
                title="Load into counter"
                @click.stop="repeatEntry(entry)"
              >
                ↺ Again
              </button>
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
      </div>
    </div>

    <!-- Reusable Emoji Picker Modal -->
    <EmojiPicker
      v-model="showEmojiPicker"
      :entry-name="
        emojiPickerMode === 'new-type'
          ? newTypeName || 'New type'
          : activityName || 'Tally'
      "
      @select="handleEmojiPicked"
    />
  </div>
</template>
