<script setup lang="ts">
import type { TimerPreset } from "~/server/db/schema";
import { resolveEmojiForNewEntry } from "~/utils/categoryDefaults";
import { describeSession, sessionActivities } from "~/utils/presetSummary";

interface Props {
  presets: TimerPreset[];
  selectedPresetId: string | null;
  isLoading?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  isLoading: false,
});

const emit = defineEmits<{
  select: [preset: TimerPreset];
  delete: [preset: TimerPreset];
  "save-new": [];
}>();

const PINNED_STORAGE_KEY = "tada:pinned-presets";

const showAllSheet = ref(false);
const pinnedIds = ref<string[]>([]);
const { preferences } = usePreferences();

function loadPinned() {
  if (typeof localStorage === "undefined") return;
  try {
    const raw = localStorage.getItem(PINNED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        pinnedIds.value = parsed.filter((x): x is string => typeof x === "string");
      }
    }
  } catch {
    // Ignore storage errors
  }
}

function savePinned() {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(pinnedIds.value));
  } catch {
    // Ignore storage errors
  }
}

function togglePin(presetId: string) {
  if (pinnedIds.value.includes(presetId)) {
    pinnedIds.value = pinnedIds.value.filter((id) => id !== presetId);
  } else {
    pinnedIds.value = [...pinnedIds.value, presetId];
  }
  savePinned();
}

function isPinned(presetId: string): boolean {
  return pinnedIds.value.includes(presetId);
}

// Order presets: explicitly pinned first, then remaining in original order
const orderedPresets = computed<TimerPreset[]>(() => {
  if (pinnedIds.value.length === 0) return props.presets;
  const pinSet = new Set(pinnedIds.value);
  const pinned = props.presets.filter((p) => pinSet.has(p.id));
  const rest = props.presets.filter((p) => !pinSet.has(p.id));
  return [...pinned, ...rest];
});

// Sequences like 🧘🚶🧘 need smaller emoji to fit a dock tile
function isSequence(preset: TimerPreset): boolean {
  return (
    sessionActivities(preset.bellConfig?.intervalBells ?? [], preset.subcategory)
      .length > 1
  );
}

// Phone shows up to 5 top presets + More tile (6 slots total)
const mobilePresets = computed(() => orderedPresets.value.slice(0, 5));

function getPresetEmoji(preset: TimerPreset): string {
  const customEmojis = preferences.value?.customEmojis ?? {};
  return sessionActivities(
    preset.bellConfig?.intervalBells ?? [],
    preset.subcategory || "sitting",
  )
    .map((activity) =>
      resolveEmojiForNewEntry(preset.category || "mindfulness", activity, customEmojis),
    )
    .join("");
}

function getPresetSummary(preset: TimerPreset): string {
  return describeSession(
    preset.bellConfig?.intervalBells ?? [],
    preset.durationSeconds,
  );
}

function handlePickFromSheet(preset: TimerPreset) {
  emit("select", preset);
  showAllSheet.value = false;
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && showAllSheet.value) {
    showAllSheet.value = false;
  }
}

onMounted(() => {
  loadPinned();
  document.addEventListener("keydown", handleKeydown);
});

onUnmounted(() => {
  document.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <div class="w-full">
    <!-- Loading placeholder -->
    <div v-if="isLoading" class="grid grid-cols-6 gap-1.5">
      <div
        v-for="n in 6"
        :key="n"
        class="h-[58px] rounded-2xl bg-white/50 dark:bg-cosmic-indigo/50 animate-pulse"
      />
    </div>

    <!-- Empty state -->
    <div
      v-else-if="presets.length === 0"
      class="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-white/75 dark:bg-cosmic-indigo/75 border border-dashed border-text-light-muted/25 dark:border-text-dark-muted/25"
    >
      <span class="text-xs text-text-light-muted dark:text-text-dark-muted">
        No saved presets yet — tune the settings below and save one for one-tap launch.
      </span>
      <button
        type="button"
        class="text-xs font-bold text-gold-light dark:text-gold-dark shrink-0 hover:underline"
        @click="emit('save-new')"
      >
        + Save preset
      </button>
    </div>

    <!-- Responsive Preset Dock -->
    <div v-else>
      <!-- Mobile (< md): Fixed 6-slot dock (5 favourites + More) -->
      <div
        class="grid md:hidden grid-cols-6 gap-1.5"
        role="tablist"
        aria-label="Favourite timer presets"
      >
        <button
          v-for="preset in mobilePresets"
          :key="preset.id"
          type="button"
          role="tab"
          :aria-selected="selectedPresetId === preset.id"
          class="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-2xl border transition-all"
          :class="
            selectedPresetId === preset.id
              ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark shadow-sm'
              : 'bg-white/80 dark:bg-cosmic-indigo/85 border-text-light-muted/15 dark:border-text-dark-muted/20 hover:border-gold-light/50 dark:hover:border-gold-dark/50'
          "
          :title="preset.name"
          @click="emit('select', preset)"
        >
          <span
            class="h-5 flex items-center leading-none whitespace-nowrap"
            :class="isSequence(preset) ? 'text-[13px] -mx-1' : 'text-xl'"
          >{{ getPresetEmoji(preset) }}</span>
          <span
            class="text-[10px] font-semibold truncate max-w-full"
            :class="
              selectedPresetId === preset.id
                ? 'text-gold-light dark:text-gold-dark font-bold'
                : 'text-text-light-secondary dark:text-text-dark-secondary'
            "
          >
            {{ preset.name }}
          </span>
        </button>

        <!-- 6th slot: More / Manage -->
        <button
          type="button"
          class="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-2xl border bg-white/60 dark:bg-cosmic-indigo/60 border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-muted dark:text-text-dark-muted hover:border-gold-light/50 dark:hover:border-gold-dark/50 transition-all"
          aria-label="All presets"
          @click="showAllSheet = true"
        >
          <span class="text-xl leading-none">⋯</span>
          <span class="text-[10px] font-semibold">More</span>
        </button>
      </div>

      <!-- Tablet & Desktop (md+): Show all presets across + Manage tile -->
      <div
        class="hidden md:grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2"
        role="tablist"
        aria-label="Timer presets"
      >
        <button
          v-for="preset in orderedPresets"
          :key="preset.id"
          type="button"
          role="tab"
          :aria-selected="selectedPresetId === preset.id"
          class="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl border transition-all"
          :class="
            selectedPresetId === preset.id
              ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark shadow-sm'
              : 'bg-white/80 dark:bg-cosmic-indigo/85 border-text-light-muted/15 dark:border-text-dark-muted/20 hover:border-gold-light/50 dark:hover:border-gold-dark/50'
          "
          :title="`${preset.name} (${getPresetSummary(preset)})`"
          @click="emit('select', preset)"
        >
          <span
            class="h-6 flex items-center leading-none whitespace-nowrap"
            :class="isSequence(preset) ? 'text-lg' : 'text-2xl'"
          >{{ getPresetEmoji(preset) }}</span>
          <span
            class="text-xs font-semibold truncate max-w-full"
            :class="
              selectedPresetId === preset.id
                ? 'text-gold-light dark:text-gold-dark font-bold'
                : 'text-text-light-secondary dark:text-text-dark-secondary'
            "
          >
            {{ preset.name }}
          </span>
        </button>

        <button
          type="button"
          class="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl border border-dashed border-text-light-muted/25 dark:border-text-dark-muted/25 bg-white/40 dark:bg-cosmic-indigo/40 text-text-light-muted dark:text-text-dark-muted hover:border-gold-light dark:hover:border-gold-dark hover:text-text-light-primary dark:hover:text-text-dark-primary transition-all"
          aria-label="Manage presets"
          @click="showAllSheet = true"
        >
          <span class="text-xl leading-none">⚙️</span>
          <span class="text-xs font-semibold">Manage</span>
        </button>
      </div>
    </div>

    <!-- All Presets / Manage Bottom Sheet -->
    <Teleport to="body">
      <Transition name="sheet-fade">
        <div
          v-if="showAllSheet"
          class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px]"
          @click.self="showAllSheet = false"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="All timer presets"
            class="w-full sm:max-w-md bg-pearl-base dark:bg-cosmic-indigo border-t sm:border border-text-light-muted/20 dark:border-text-dark-muted/25 rounded-t-3xl sm:rounded-2xl p-5 pb-7 sm:pb-5 shadow-2xl max-h-[85vh] overflow-y-auto"
          >
            <div
              class="sm:hidden w-10 h-1 rounded-full bg-text-light-muted/30 dark:bg-text-dark-muted/30 mx-auto mb-4"
              aria-hidden="true"
            />

            <div class="flex items-center justify-between mb-1">
              <h2 class="text-base font-bold text-text-light-primary dark:text-text-dark-primary">
                All presets
              </h2>
              <button
                type="button"
                class="p-1.5 rounded-lg text-text-light-muted dark:text-text-dark-muted hover:bg-pearl-mist dark:hover:bg-cosmic-void/60"
                aria-label="Close"
                @click="showAllSheet = false"
              >
                ✕
              </button>
            </div>
            <p class="text-xs text-text-light-muted dark:text-text-dark-muted mb-3">
              Tap a preset to load it. Star ★ your top 5 to pin them to the mobile dock.
            </p>

            <div class="space-y-2">
              <div
                v-for="preset in orderedPresets"
                :key="preset.id"
                class="flex items-center justify-between gap-2 p-2.5 rounded-2xl border transition-colors"
                :class="
                  selectedPresetId === preset.id
                    ? 'bg-gold-highlight/30 dark:bg-gold-dark/15 border-gold-light dark:border-gold-dark'
                    : 'bg-white/80 dark:bg-cosmic-void/60 border-text-light-muted/15 dark:border-text-dark-muted/20'
                "
              >
                <button
                  type="button"
                  class="flex items-center gap-3 flex-1 min-w-0 text-left"
                  @click="handlePickFromSheet(preset)"
                >
                  <span class="text-2xl leading-none shrink-0">
                    {{ getPresetEmoji(preset) }}
                  </span>
                  <div class="min-w-0">
                    <div class="text-sm font-bold text-text-light-primary dark:text-text-dark-primary truncate">
                      {{ preset.name }}
                    </div>
                    <div class="text-xs text-text-light-muted dark:text-text-dark-muted truncate">
                      {{ getPresetSummary(preset) }}
                    </div>
                  </div>
                </button>

                <div class="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    class="w-8 h-8 rounded-lg flex items-center justify-center text-base transition-colors hover:bg-pearl-mist dark:hover:bg-cosmic-indigo"
                    :class="
                      isPinned(preset.id)
                        ? 'text-gold-light dark:text-gold-dark'
                        : 'text-text-light-muted dark:text-text-dark-muted'
                    "
                    :title="isPinned(preset.id) ? 'Unpin from dock' : 'Pin to dock'"
                    :aria-label="isPinned(preset.id) ? 'Unpin from dock' : 'Pin to dock'"
                    @click="togglePin(preset.id)"
                  >
                    {{ isPinned(preset.id) ? "★" : "☆" }}
                  </button>
                  <button
                    type="button"
                    class="w-8 h-8 rounded-lg flex items-center justify-center text-text-light-muted dark:text-text-dark-muted hover:text-red-500 hover:bg-pearl-mist dark:hover:bg-cosmic-indigo transition-colors"
                    title="Delete preset"
                    aria-label="Delete preset"
                    @click="emit('delete', preset)"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              class="mt-4 w-full py-2.5 rounded-xl border border-dashed border-gold-light/60 dark:border-gold-dark/60 text-xs font-bold text-gold-light dark:text-gold-dark hover:bg-gold-highlight/20 dark:hover:bg-gold-dark/10 transition-colors"
              @click="
                showAllSheet = false;
                emit('save-new');
              "
            >
              + Save current settings as a new preset
            </button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.sheet-fade-enter-active,
.sheet-fade-leave-active {
  transition: opacity 0.2s ease;
}
.sheet-fade-enter-from,
.sheet-fade-leave-to {
  opacity: 0;
}
</style>
