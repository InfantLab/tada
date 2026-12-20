<script setup lang="ts">
import { CATEGORY_DEFAULTS } from "~/utils/categoryDefaults";

export type TimelineZoomLevel = "day" | "week" | "month" | "year";

interface Props {
  open: boolean;
  search: string;
  zoomLevel: TimelineZoomLevel;
  category: string;
  hasActiveFilters: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  "update:search": [value: string];
  "update:zoomLevel": [value: TimelineZoomLevel];
  "update:category": [value: string];
  clear: [];
}>();

const searchInputRef = ref<HTMLInputElement | null>(null);

const zoomOptions: { value: TimelineZoomLevel; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
];

const categories = computed(() => [
  { value: "", label: "All", emoji: "✨" },
  ...Object.entries(CATEGORY_DEFAULTS).map(([slug, cat]) => ({
    value: slug,
    label: cat.label,
    emoji: cat.emoji,
  })),
]);

function close() {
  emit("update:open", false);
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && props.open) {
    close();
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      await nextTick();
      searchInputRef.value?.focus();
    }
  },
);

onMounted(() => {
  document.addEventListener("keydown", handleKeydown);
});

onUnmounted(() => {
  document.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet-fade">
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px]"
        @click.self="close"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search and filter timeline"
          class="w-full sm:max-w-md bg-pearl-base dark:bg-cosmic-indigo border-t sm:border border-text-light-muted/20 dark:border-text-dark-muted/25 rounded-t-3xl sm:rounded-2xl p-5 pb-7 sm:pb-5 shadow-2xl max-h-[85vh] overflow-y-auto"
        >
          <!-- Grab handle (mobile) -->
          <div
            class="sm:hidden w-10 h-1 rounded-full bg-text-light-muted/30 dark:bg-text-dark-muted/30 mx-auto mb-4"
            aria-hidden="true"
          />

          <!-- Title + Clear -->
          <div class="flex items-center justify-between mb-4">
            <h2
              class="text-base font-bold text-text-light-primary dark:text-text-dark-primary"
            >
              Search &amp; filter
            </h2>
            <div class="flex items-center gap-2">
              <button
                v-if="hasActiveFilters"
                type="button"
                class="text-xs font-semibold text-gold-light dark:text-gold-dark hover:underline"
                @click="emit('clear')"
              >
                Reset all
              </button>
              <button
                type="button"
                class="p-1.5 rounded-lg text-text-light-muted dark:text-text-dark-muted hover:bg-pearl-mist dark:hover:bg-cosmic-void/60"
                aria-label="Close"
                @click="close"
              >
                ✕
              </button>
            </div>
          </div>

          <!-- Search input (supports natural dates like "last March") -->
          <div class="mb-4">
            <label
              for="timeline-sheet-search"
              class="block text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted mb-1.5"
            >
              Search
            </label>
            <div class="relative">
              <input
                id="timeline-sheet-search"
                ref="searchInputRef"
                :value="search"
                type="search"
                placeholder="Entries or dates (“last March”, “March 4”)…"
                class="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white dark:bg-cosmic-void border border-text-light-muted/25 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary placeholder:text-text-light-muted dark:placeholder:text-text-dark-muted focus:outline-none focus:ring-2 focus:ring-gold-light dark:focus:ring-gold-dark"
                @input="
                  emit('update:search', ($event.target as HTMLInputElement).value)
                "
              />
            </div>
          </div>

          <!-- Zoom segmented control -->
          <div class="mb-4">
            <span
              class="block text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted mb-1.5"
            >
              Zoom
            </span>
            <div
              class="grid grid-cols-4 gap-1 p-1 rounded-xl bg-pearl-mist dark:bg-cosmic-void/80 border border-text-light-muted/15 dark:border-text-dark-muted/20"
            >
              <button
                v-for="opt in zoomOptions"
                :key="opt.value"
                type="button"
                class="py-2 rounded-lg text-xs font-semibold transition-all"
                :aria-pressed="zoomLevel === opt.value"
                :class="
                  zoomLevel === opt.value
                    ? 'bg-white dark:bg-cosmic-indigo-light text-gold-light dark:text-gold-dark shadow-sm'
                    : 'text-text-light-secondary dark:text-text-dark-secondary hover:text-text-light-primary dark:hover:text-text-dark-primary'
                "
                @click="emit('update:zoomLevel', opt.value)"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <!-- Emoji-led Category chips -->
          <div>
            <span
              class="block text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted mb-1.5"
            >
              Categories
            </span>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="cat in categories"
                :key="cat.value"
                type="button"
                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors"
                :aria-pressed="category === cat.value"
                :class="
                  category === cat.value
                    ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-text-dark-primary'
                    : 'bg-white dark:bg-cosmic-void/60 border-text-light-muted/20 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light/50 dark:hover:border-gold-dark/50'
                "
                @click="emit('update:category', cat.value)"
              >
                <span>{{ cat.emoji }}</span>
                <span>{{ cat.label }}</span>
              </button>
            </div>
          </div>

          <!-- Done button on mobile -->
          <button
            type="button"
            class="mt-5 w-full py-2.5 rounded-xl bg-gold-light dark:bg-gold-dark text-text-light-primary dark:text-cosmic-void font-bold text-sm hover:opacity-95 transition-opacity"
            @click="close"
          >
            Done
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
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
