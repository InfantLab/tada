<script setup lang="ts">
import { describeSession } from "~/utils/presetSummary";
import type { LinkMetadata } from "~/utils/linkPreview";

export interface DrawerTimerInterval {
  durationMinutes: number;
  repeats: number; // 0 = forever
  bellSound: string;
  activity?: string;
  customDuration: string;
}

export interface CategoryOption {
  value: string;
  label: string;
  icon: string;
  color: string;
}

export interface SubcategoryOption {
  value: string;
  label: string;
  icon: string;
}

interface Props {
  open: boolean;
  presetName: string;
  hasSelectedPreset: boolean;
  isDirty: boolean;
  isUpdatingPreset?: boolean;
  selectedCategory: string;
  selectedSubcategory: string;
  categoryOptions: CategoryOption[];
  subcategoryOptions: SubcategoryOption[];
  timerMode: "fixed" | "unlimited";
  intervals: DrawerTimerInterval[];
  noIntervalBells: boolean;
  startBell: string;
  warmUpSeconds: number;
  captureMood: boolean;
  captureReflection: boolean;
  practiceUrl: string;
  practiceTitle: string;
  practiceMetadata: LinkMetadata | null;
  isFetchingLinkPreview: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  isUpdatingPreset: false,
});

const emit = defineEmits<{
  "update:open": [value: boolean];
  "update:selectedCategory": [value: string];
  "update:selectedSubcategory": [value: string];
  "update:startBell": [value: string];
  "update:warmUpSeconds": [value: number];
  "update:captureMood": [value: boolean];
  "update:captureReflection": [value: boolean];
  "update:practiceUrl": [value: string];
  "update:practiceTitle": [value: string];
  "clear-practice-link": [];
  "set-mode": [mode: "fixed" | "unlimited"];
  "update-interval": [index: number, patch: Partial<DrawerTimerInterval>];
  "add-interval": [];
  "remove-interval": [index: number];
  "preview-bell": [sound: string];
  "update-preset": [];
  "save-new-preset": [];
}>();

const WARMUP_OPTIONS = [0, 5, 10, 20, 30];

/** The bell picker that is open: "start", or the index of a block. */
const openBell = ref<"start" | number | null>(null);
const showActivity = ref(false);
const showPracticeLink = ref(false);

watch(
  () => props.practiceUrl,
  (url) => {
    if (url) showPracticeLink.value = true;
  },
  { immediate: true },
);

const totalFixedMinutes = computed(() => {
  return props.intervals.reduce((sum, int) => {
    const reps = int.repeats === 0 ? 1 : int.repeats;
    return sum + int.durationMinutes * reps;
  }, 0);
});

const summaryLine = computed(() => {
  const timing = describeSession(
    props.intervals.map((int) => ({
      minutes: int.durationMinutes,
      repeats: int.repeats,
      sound: props.noIntervalBells ? "silence" : int.bellSound,
    })),
    props.timerMode === "fixed" ? totalFixedMinutes.value * 60 : null,
  );
  return props.warmUpSeconds > 0 ? `${props.warmUpSeconds}s to settle in · ${timing}` : timing;
});

const activeCategoryName = computed(() => {
  return (
    props.categoryOptions.find((c) => c.value === props.selectedCategory)?.label ??
    props.selectedCategory
  );
});

const activeCategoryLabel = computed(() => {
  const sub = props.subcategoryOptions.find((s) => s.value === props.selectedSubcategory);
  return [activeCategoryName.value, sub?.label].filter(Boolean).join(" › ");
});

function setRepeats(index: number, repeats: number) {
  emit("update-interval", index, { repeats: Math.max(1, Math.min(24, repeats)) });
}

function setActivity(index: number, event: Event) {
  const slug = (event.target as HTMLSelectElement).value;
  emit("update-interval", index, {
    activity: slug === props.selectedSubcategory ? undefined : slug,
  });
}

/** A block's bell rings when the block ends, so say what that moment is. */
function blockBellLabel(index: number): string {
  const block = props.intervals[index];
  if (props.timerMode === "unlimited") return `Every ${block?.durationMinutes ?? 10} minutes`;
  const isLast = index === props.intervals.length - 1;
  if ((block?.repeats ?? 1) > 1) {
    return isLast ? "After each round, and to finish" : `After each round of block ${index + 1}`;
  }
  return isLast ? "To finish" : `Block ${index + 1} ends, block ${index + 2} begins`;
}

function bellOf(index: number): string {
  return props.noIntervalBells ? "silence" : (props.intervals[index]?.bellSound ?? "bell");
}

function toggleBell(which: "start" | number) {
  openBell.value = openBell.value === which ? null : which;
}

function setStartBell(name: string) {
  emit("update:startBell", name);
  emit("preview-bell", name);
}

function setBlockBell(index: number, name: string) {
  emit("update-interval", index, { bellSound: name });
  emit("preview-bell", name);
}

function removeBlock(index: number) {
  openBell.value = null;
  emit("remove-interval", index);
}
</script>

<template>
  <section
    class="w-full rounded-2xl bg-white/85 dark:bg-cosmic-indigo/90 border border-text-light-muted/20 dark:border-text-dark-muted/25 overflow-hidden shadow-sm"
    :aria-label="`${presetName} settings`"
  >
    <!-- Drawer header (always clearly names the chosen preset) -->
    <button
      type="button"
      class="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-pearl-mist/50 dark:hover:bg-cosmic-void/40 transition-colors"
      :aria-expanded="open"
      @click="emit('update:open', !open)"
    >
      <div class="flex items-center gap-2.5 min-w-0">
        <span class="text-lg leading-none shrink-0">🎛️</span>
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="text-sm font-bold text-text-light-primary dark:text-text-dark-primary truncate">
              {{ presetName }} settings
            </span>
            <span
              v-if="isDirty"
              class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-gold-highlight/50 dark:bg-gold-dark/25 text-gold-light dark:text-gold-dark shrink-0"
            >
              modified
            </span>
          </div>
          <div class="text-xs text-text-light-muted dark:text-text-dark-muted truncate">
            {{ summaryLine }}
          </div>
        </div>
      </div>

      <svg
        class="w-4 h-4 text-text-light-muted dark:text-text-dark-muted shrink-0 transition-transform duration-200"
        :class="{ 'rotate-180': open }"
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
    </button>

    <!-- Expanded tactile controls -->
    <div
      v-show="open"
      class="px-4 pb-4 pt-3 border-t border-text-light-muted/15 dark:border-text-dark-muted/15 space-y-4"
    >
      <!-- 1. Activity: one row until it's opened -->
      <button
        type="button"
        class="w-full min-h-[40px] flex items-center justify-between gap-3 text-left text-xs"
        :aria-expanded="showActivity"
        @click="showActivity = !showActivity"
      >
        <span class="font-semibold text-text-light-primary dark:text-text-dark-primary">
          {{ activeCategoryLabel }}
        </span>
        <span class="shrink-0 font-semibold text-lotus-teal">
          {{ showActivity ? "Done" : "Change" }}
        </span>
      </button>

      <div v-if="showActivity" class="space-y-2.5">
        <div>
          <div class="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
            <button
              v-for="cat in categoryOptions"
              :key="cat.value"
              type="button"
              class="flex flex-col items-center justify-center gap-0.5 py-2 px-1.5 rounded-xl text-xs font-bold border transition-all"
              :class="
                selectedCategory === cat.value
                  ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-text-dark-primary shadow-sm'
                  : 'bg-pearl-base dark:bg-cosmic-void/60 border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light/50'
              "
              @click="emit('update:selectedCategory', cat.value)"
            >
              <span class="text-base leading-none">{{ cat.icon }}</span>
              <span class="text-[11px] truncate max-w-full">{{ cat.label }}</span>
            </button>
          </div>
        </div>

        <!-- Nested Activity tray clearly scoped to the selected Category -->
        <div
          class="rounded-xl p-2.5 bg-pearl-base/80 dark:bg-cosmic-void/55 border border-text-light-muted/15 dark:border-text-dark-muted/20"
        >
          <div class="text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted mb-2">
            {{ activeCategoryName }} type
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="sub in subcategoryOptions"
              :key="sub.value"
              type="button"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors"
              :class="
                selectedSubcategory === sub.value
                  ? 'bg-lotus-teal/20 border-lotus-teal text-text-light-primary dark:text-text-dark-primary font-bold'
                  : 'bg-white/80 dark:bg-cosmic-indigo/80 border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-lotus-teal/60'
              "
              @click="emit('update:selectedSubcategory', sub.value)"
            >
              <span>{{ sub.icon }}</span>
              <span>{{ sub.label }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 2. The session, top to bottom in the order it happens -->
      <div>
        <div
          class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-pearl-base dark:bg-cosmic-void/75 border border-text-light-muted/15 dark:border-text-dark-muted/20 mb-2"
        >
          <button
            type="button"
            class="py-2 rounded-lg text-xs font-bold transition-all"
            :class="
              timerMode === 'unlimited'
                ? 'bg-white dark:bg-cosmic-indigo-light text-gold-light dark:text-gold-dark shadow-sm'
                : 'text-text-light-muted dark:text-text-dark-muted'
            "
            @click="emit('set-mode', 'unlimited')"
          >
            ∞ Open-ended
          </button>
          <button
            type="button"
            class="py-1.5 rounded-lg text-xs font-bold transition-all"
            :class="
              timerMode === 'fixed'
                ? 'bg-white dark:bg-cosmic-indigo-light text-gold-light dark:text-gold-dark shadow-sm'
                : 'text-text-light-muted dark:text-text-dark-muted'
            "
            @click="emit('set-mode', 'fixed')"
          >
            ◎ Timed blocks
          </button>
        </div>

        <label class="min-h-[40px] flex items-center justify-between gap-3 text-xs">
          <span class="text-text-light-secondary dark:text-text-dark-secondary">Time to settle in</span>
          <select
            :value="warmUpSeconds"
            class="px-3 py-1.5 rounded-xl bg-pearl-base dark:bg-cosmic-void border border-text-light-muted/20 dark:border-text-dark-muted/25 font-semibold text-text-light-primary dark:text-text-dark-primary"
            @change="emit('update:warmUpSeconds', Number(($event.target as HTMLSelectElement).value))"
          >
            <option v-for="sec in WARMUP_OPTIONS" :key="sec" :value="sec">
              {{ sec === 0 ? "None" : `${sec} seconds` }}
            </option>
          </select>
        </label>

        <SessionsBellRow
          label="To begin"
          :model-value="startBell"
          :open="openBell === 'start'"
          @toggle="toggleBell('start')"
          @update:model-value="setStartBell"
        />

        <template v-for="(block, idx) in intervals" :key="idx">
          <div
            class="my-1 p-2.5 rounded-2xl bg-pearl-base dark:bg-cosmic-void/70 border border-text-light-muted/15 dark:border-text-dark-muted/20 space-y-2"
          >
            <div v-if="timerMode === 'fixed' && intervals.length > 1" class="flex items-center gap-2 text-xs">
              <span class="font-bold text-text-light-muted dark:text-text-dark-muted">{{ idx + 1 }}</span>
              <select
                :value="block.activity || selectedSubcategory"
                :aria-label="`Block ${idx + 1} activity`"
                class="flex-1 min-w-0 py-1.5 bg-transparent font-semibold text-text-light-primary dark:text-text-dark-primary"
                @change="setActivity(idx, $event)"
              >
                <option
                  v-for="sub in subcategoryOptions"
                  :key="sub.value"
                  :value="sub.value"
                  class="bg-white dark:bg-cosmic-void"
                >
                  {{ sub.icon }} {{ sub.label }}
                </option>
              </select>
              <button
                type="button"
                class="w-8 h-8 shrink-0 rounded-full text-base text-text-light-muted dark:text-text-dark-muted hover:text-red-500"
                :aria-label="`Remove block ${idx + 1}`"
                @click="removeBlock(idx)"
              >
                ×
              </button>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <SessionsMinutesInput
                :model-value="block.durationMinutes"
                :label="timerMode === 'fixed' ? `Block ${idx + 1} minutes` : 'Minutes between bells'"
                @update:model-value="emit('update-interval', idx, { durationMinutes: $event, customDuration: '' })"
              />
              <template v-if="timerMode === 'fixed'">
                <button
                  v-if="block.repeats <= 1"
                  type="button"
                  class="h-10 px-2 text-xs font-semibold text-text-light-muted dark:text-text-dark-muted hover:text-gold-light dark:hover:text-gold-dark"
                  :aria-label="`Repeat block ${idx + 1}`"
                  @click="setRepeats(idx, 2)"
                >
                  ↻ Repeat
                </button>
                <div v-else class="inline-flex items-center text-xs">
                  <button
                    type="button"
                    class="w-9 h-10 text-base font-bold"
                    :aria-label="`Block ${idx + 1}: fewer rounds`"
                    @click="setRepeats(idx, block.repeats - 1)"
                  >
                    −
                  </button>
                  <span class="font-semibold">×{{ block.repeats }}</span>
                  <button
                    type="button"
                    class="w-9 h-10 text-base font-bold"
                    :aria-label="`Block ${idx + 1}: more rounds`"
                    @click="setRepeats(idx, block.repeats + 1)"
                  >
                    +
                  </button>
                </div>
              </template>
            </div>
          </div>

          <SessionsBellRow
            :label="blockBellLabel(idx)"
            :model-value="bellOf(idx)"
            :open="openBell === idx"
            @toggle="toggleBell(idx)"
            @update:model-value="setBlockBell(idx, $event)"
          />
        </template>

        <div v-if="timerMode === 'fixed'" class="flex items-center justify-between gap-3 text-xs">
          <button
            type="button"
            class="min-h-[40px] font-semibold text-lotus-teal hover:underline"
            @click="emit('add-interval')"
          >
            + Add a block
          </button>
          <span class="font-semibold text-gold-light dark:text-gold-dark">{{ totalFixedMinutes }} min total</span>
        </div>
      </div>

      <!-- 3. After session & optional Practice link -->
      <div>
        <div class="text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted mb-1.5">
          After session
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors"
            :class="
              captureMood
                ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-text-dark-primary'
                : 'bg-pearl-base dark:bg-cosmic-void/60 border-text-light-muted/20 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary'
            "
            @click="emit('update:captureMood', !captureMood)"
          >
            <span>🙂</span>
            <span>Mood check</span>
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors"
            :class="
              captureReflection
                ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-text-dark-primary'
                : 'bg-pearl-base dark:bg-cosmic-void/60 border-text-light-muted/20 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary'
            "
            @click="emit('update:captureReflection', !captureReflection)"
          >
            <span>🪶</span>
            <span>Reflection</span>
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors"
            :class="
              showPracticeLink || practiceUrl
                ? 'bg-lotus-teal/20 border-lotus-teal text-text-light-primary dark:text-text-dark-primary'
                : 'bg-pearl-base dark:bg-cosmic-void/60 border-text-light-muted/20 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary'
            "
            @click="showPracticeLink = !showPracticeLink"
          >
            <span>🔗</span>
            <span>Practice link</span>
          </button>
        </div>

        <!-- Expandable Practice URL input -->
        <div v-if="showPracticeLink" class="mt-2.5 space-y-2">
          <div class="flex gap-1.5">
            <input
              :value="practiceUrl"
              type="url"
              placeholder="YouTube, Insight Timer, Spotify…"
              class="flex-1 px-3 py-2 rounded-xl text-xs bg-pearl-base dark:bg-cosmic-void border border-text-light-muted/25 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary placeholder:text-text-light-muted focus:outline-none focus:ring-2 focus:ring-gold-light dark:focus:ring-gold-dark"
              @input="emit('update:practiceUrl', ($event.target as HTMLInputElement).value)"
            />
            <button
              v-if="practiceUrl"
              type="button"
              class="px-2.5 py-2 rounded-xl text-xs bg-pearl-mist dark:bg-cosmic-void/70 text-text-light-muted dark:text-text-dark-muted hover:text-text-light-primary"
              title="Clear link"
              @click="emit('clear-practice-link')"
            >
              ✕
            </button>
          </div>

          <div
            v-if="isFetchingLinkPreview"
            class="flex items-center gap-2 text-xs text-text-light-muted dark:text-text-dark-muted"
          >
            <span class="animate-spin h-3.5 w-3.5 border-2 border-gold-dark border-t-transparent rounded-full inline-block" />
            <span>Fetching preview…</span>
          </div>
          <PracticeLinkPreview
            v-else-if="practiceMetadata"
            :url="practiceUrl"
            :metadata="practiceMetadata"
            compact
          />

          <input
            v-if="practiceUrl && (!practiceMetadata?.title || practiceTitle !== practiceMetadata?.title)"
            :value="practiceTitle"
            type="text"
            placeholder="Title (optional)"
            class="w-full px-3 py-2 rounded-xl text-xs bg-pearl-base dark:bg-cosmic-void border border-text-light-muted/25 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary"
            @input="emit('update:practiceTitle', ($event.target as HTMLInputElement).value)"
          />
        </div>
      </div>

      <!-- 4. Unmistakable Preset Ownership Footer -->
      <div
        class="pt-3 border-t border-text-light-muted/15 dark:border-text-dark-muted/15 flex items-center justify-between gap-2 flex-wrap"
      >
        <span class="text-xs text-text-light-muted dark:text-text-dark-muted">
          <template v-if="hasSelectedPreset && isDirty">
            Unsaved tweak to “{{ presetName }}”
          </template>
          <template v-else-if="hasSelectedPreset">
            Editing “{{ presetName }}”
          </template>
          <template v-else>
            Custom session
          </template>
        </span>

        <div class="flex items-center gap-1.5">
          <button
            v-if="hasSelectedPreset && isDirty"
            type="button"
            :disabled="isUpdatingPreset"
            class="px-3 py-1.5 rounded-full text-xs font-bold bg-gold-light dark:bg-gold-dark text-text-light-primary dark:text-cosmic-void hover:opacity-90 disabled:opacity-50 transition-opacity"
            @click="emit('update-preset')"
          >
            {{ isUpdatingPreset ? "Updating…" : `Update “${presetName}”` }}
          </button>

          <button
            v-if="!hasSelectedPreset || isDirty"
            type="button"
            class="px-3 py-1.5 rounded-full text-xs font-semibold bg-pearl-mist dark:bg-cosmic-indigo-light text-text-light-primary dark:text-text-dark-primary hover:opacity-90 transition-opacity"
            @click="emit('save-new-preset')"
          >
            {{ hasSelectedPreset ? "Save new" : "💾 Save preset" }}
          </button>

          <span
            v-else
            class="text-xs font-semibold text-lotus-teal"
          >
            ✓ Saved
          </span>
        </div>
      </div>
    </div>
  </section>
</template>
