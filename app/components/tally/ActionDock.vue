<script setup lang="ts">
export interface TallyActionItem {
  name: string;
  category?: string;
  subcategory?: string;
  emoji: string;
  isPreset: boolean;
  lastCount?: number;
}

interface Props {
  actions: TallyActionItem[];
  selectedName: string;
  isCustomOpen: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  select: [action: TallyActionItem];
  "open-new": [];
  remove: [name: string];
}>();

const showManageSheet = ref(false);

const hasOverflow = computed(() => props.actions.length > 5);
const mobileActions = computed(() =>
  hasOverflow.value ? props.actions.slice(0, 4) : props.actions.slice(0, 5),
);

function isSelected(name: string): boolean {
  return props.selectedName.trim().toLowerCase() === name.trim().toLowerCase();
}

function handlePickFromSheet(action: TallyActionItem) {
  emit("select", action);
  showManageSheet.value = false;
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && showManageSheet.value) {
    showManageSheet.value = false;
  }
}

onMounted(() => {
  document.addEventListener("keydown", handleKeydown);
});

onUnmounted(() => {
  document.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <div class="w-full">
    <!-- Mobile (< md): 6-slot visual action dock (top 5 + Custom/More) -->
    <div
      class="grid md:hidden grid-cols-3 sm:grid-cols-6 gap-2"
      role="tablist"
      aria-label="Regular tally actions"
    >
      <button
        v-for="action in mobileActions"
        :key="action.name"
        type="button"
        role="tab"
        :aria-selected="isSelected(action.name)"
        class="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl border transition-all active:scale-95"
        :class="
          isSelected(action.name)
            ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark shadow-sm'
            : 'bg-white/85 dark:bg-cosmic-indigo/90 border-text-light-muted/15 dark:border-text-dark-muted/20 hover:border-gold-light/50 dark:hover:border-gold-dark/50'
        "
        @click="emit('select', action)"
      >
        <span class="text-4xl leading-none">{{ action.emoji }}</span>
        <span
          class="text-[11px] font-semibold truncate max-w-full mt-0.5"
          :class="
            isSelected(action.name)
              ? 'text-gold-light dark:text-gold-dark font-bold'
              : 'text-text-light-secondary dark:text-text-dark-secondary'
          "
        >
          {{ action.name }}
        </span>
      </button>

      <!-- More tile (only when > 5 actions on mobile) -->
      <button
        v-if="hasOverflow"
        type="button"
        class="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl border bg-white/55 dark:bg-cosmic-indigo/55 border-text-light-muted/20 dark:border-text-dark-muted/20 text-text-light-muted dark:text-text-dark-muted hover:border-gold-light dark:hover:border-gold-dark transition-all active:scale-95"
        @click="showManageSheet = true"
      >
        <span class="text-2xl leading-none">⋯</span>
        <span class="text-[11px] font-semibold">More</span>
      </button>

      <!-- Always-visible New Type slot -->
      <button
        type="button"
        class="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl border border-dashed transition-all active:scale-95"
        :class="
          isCustomOpen
            ? 'bg-lotus-teal/20 border-lotus-teal text-text-light-primary dark:text-text-dark-primary'
            : 'bg-white/55 dark:bg-cosmic-indigo/55 border-text-light-muted/25 dark:border-text-dark-muted/25 text-text-light-muted dark:text-text-dark-muted hover:border-gold-light dark:hover:border-gold-dark'
        "
        @click="emit('open-new')"
      >
        <span class="text-2xl leading-none">＋</span>
        <span class="text-[11px] font-semibold">New</span>
      </button>
    </div>

    <!-- Tablet & Desktop (md+): Spacious auto-fill grid showing all regular actions -->
    <div
      class="hidden md:grid grid-cols-[repeat(auto-fill,minmax(94px,1fr))] gap-2"
      role="tablist"
      aria-label="Regular tally actions"
    >
      <button
        v-for="action in actions"
        :key="action.name"
        type="button"
        role="tab"
        :aria-selected="isSelected(action.name)"
        class="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl border transition-all active:scale-95"
        :class="
          isSelected(action.name)
            ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark shadow-sm'
            : 'bg-white/85 dark:bg-cosmic-indigo/90 border-text-light-muted/15 dark:border-text-dark-muted/20 hover:border-gold-light/50 dark:hover:border-gold-dark/50'
        "
        @click="emit('select', action)"
      >
        <span class="text-4xl leading-none">{{ action.emoji }}</span>
        <span
          class="text-xs font-semibold truncate max-w-full mt-0.5"
          :class="
            isSelected(action.name)
              ? 'text-gold-light dark:text-gold-dark font-bold'
              : 'text-text-light-secondary dark:text-text-dark-secondary'
          "
        >
          {{ action.name }}
        </span>
      </button>

      <!-- Add New tile -->
      <button
        type="button"
        class="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl border border-dashed transition-all"
        :class="
          isCustomOpen
            ? 'bg-lotus-teal/20 border-lotus-teal text-text-light-primary dark:text-text-dark-primary'
            : 'bg-white/45 dark:bg-cosmic-indigo/45 border-text-light-muted/25 dark:border-text-dark-muted/25 text-text-light-muted dark:text-text-dark-muted hover:border-gold-light dark:hover:border-gold-dark'
        "
        @click="emit('open-new')"
      >
        <span class="text-2xl leading-none">＋</span>
        <span class="text-xs font-semibold">New</span>
      </button>

      <!-- Manage tile (when presets exist) -->
      <button
        v-if="actions.some((a) => a.isPreset)"
        type="button"
        class="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl border border-dashed bg-white/35 dark:bg-cosmic-indigo/35 border-text-light-muted/20 dark:border-text-dark-muted/20 text-text-light-muted dark:text-text-dark-muted hover:border-gold-light dark:hover:border-gold-dark transition-all"
        @click="showManageSheet = true"
      >
        <span class="text-xl leading-none">⚙️</span>
        <span class="text-xs font-semibold">Manage</span>
      </button>
    </div>

    <!-- All Actions / Manage Sheet -->
    <Teleport to="body">
      <Transition name="sheet-fade">
        <div
          v-if="showManageSheet"
          class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px]"
          @click.self="showManageSheet = false"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="All tally actions"
            class="w-full sm:max-w-md bg-pearl-base dark:bg-cosmic-indigo border-t sm:border border-text-light-muted/20 dark:border-text-dark-muted/25 rounded-t-3xl sm:rounded-2xl p-5 pb-7 sm:pb-5 shadow-2xl max-h-[85vh] overflow-y-auto"
          >
            <div
              class="sm:hidden w-10 h-1 rounded-full bg-text-light-muted/30 dark:bg-text-dark-muted/30 mx-auto mb-4"
              aria-hidden="true"
            />

            <div class="flex items-center justify-between mb-3">
              <h2 class="text-base font-bold text-text-light-primary dark:text-text-dark-primary">
                Your tally actions
              </h2>
              <button
                type="button"
                class="p-1.5 rounded-lg text-text-light-muted dark:text-text-dark-muted hover:bg-pearl-mist dark:hover:bg-cosmic-void/60"
                aria-label="Close"
                @click="showManageSheet = false"
              >
                ✕
              </button>
            </div>

            <div class="space-y-2">
              <div
                v-for="action in actions"
                :key="action.name"
                class="flex items-center justify-between gap-2 p-2.5 rounded-2xl border transition-colors"
                :class="
                  isSelected(action.name)
                    ? 'bg-gold-highlight/30 dark:bg-gold-dark/15 border-gold-light dark:border-gold-dark'
                    : 'bg-white/80 dark:bg-cosmic-void/60 border-text-light-muted/15 dark:border-text-dark-muted/20'
                "
              >
                <button
                  type="button"
                  class="flex items-center gap-3 flex-1 min-w-0 text-left"
                  @click="handlePickFromSheet(action)"
                >
                  <span class="text-2xl leading-none">{{ action.emoji }}</span>
                  <div class="min-w-0">
                    <div class="text-sm font-bold text-text-light-primary dark:text-text-dark-primary truncate">
                      {{ action.name }}
                    </div>
                    <div class="text-xs text-text-light-muted dark:text-text-dark-muted">
                      {{ action.isPreset ? "Saved shortcut" : "From recent history" }}
                      <template v-if="action.lastCount">
                        · last {{ action.lastCount }}
                      </template>
                    </div>
                  </div>
                </button>

                <button
                  v-if="action.isPreset"
                  type="button"
                  class="w-8 h-8 rounded-lg flex items-center justify-center text-text-light-muted dark:text-text-dark-muted hover:text-red-500 hover:bg-pearl-mist dark:hover:bg-cosmic-indigo transition-colors"
                  title="Remove shortcut"
                  aria-label="Remove shortcut"
                  @click="emit('remove', action.name)"
                >
                  ✕
                </button>
              </div>
            </div>

            <button
              type="button"
              class="mt-4 w-full py-2.5 rounded-xl border border-dashed border-gold-light/60 dark:border-gold-dark/60 text-xs font-bold text-gold-light dark:text-gold-dark hover:bg-gold-highlight/20 dark:hover:bg-gold-dark/10 transition-colors"
              @click="
                showManageSheet = false;
                emit('open-new');
              "
            >
              ＋ Add new tally type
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
