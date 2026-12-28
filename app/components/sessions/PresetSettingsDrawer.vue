<script setup lang="ts">
import { bellName, MAX_STRIKES, parseBell } from "~/utils/bells";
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
  "update:noIntervalBells": [value: boolean];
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

const BELL_OPTIONS = [
  { value: "bell", emoji: "🔔", label: "Bell" },
  { value: "inkin", emoji: "🛎️", label: "Inkin" },
  { value: "chime", emoji: "🎐", label: "Chime" },
  { value: "gong", emoji: "🪘", label: "Gong" },
  { value: "gong2", emoji: "🥁", label: "Gong 2" },
  { value: "cymbal", emoji: "✨", label: "Cymbal" },
  { value: "silence", emoji: "🔕", label: "Silent" },
] as const;

const QUICK_MINUTES = [3, 5, 6, 10, 15, 20, 30, 45];
const WARMUP_PRESETS = [0, 5, 10, 20, 30];

const activeBlockIndex = ref(0);
const showPracticeLink = ref(false);
const showStartBellRow = ref(false);
const ringingBell = ref<string | null>(null);

watch(
  () => props.intervals.length,
  (len) => {
    if (activeBlockIndex.value >= len) {
      activeBlockIndex.value = Math.max(0, len - 1);
    }
  },
);

watch(
  () => props.practiceUrl,
  (url) => {
    if (url) showPracticeLink.value = true;
  },
  { immediate: true },
);

const activeBlock = computed<DrawerTimerInterval>(() => {
  return (
    props.intervals[activeBlockIndex.value] ??
    props.intervals[0] ?? {
      durationMinutes: 10,
      repeats: 0,
      bellSound: "bell",
      customDuration: "",
    }
  );
});

const activeBellMeta = computed(() => {
  const val = parseBell(activeBlock.value.bellSound).sound;
  return BELL_OPTIONS.find((b) => b.value === val) ?? BELL_OPTIONS[0];
});

const totalFixedMinutes = computed(() => {
  return props.intervals.reduce((sum, int) => {
    const reps = int.repeats === 0 ? 1 : int.repeats;
    return sum + int.durationMinutes * reps;
  }, 0);
});

const summaryLine = computed(() => {
  const parts: string[] = [];
  parts.push(props.warmUpSeconds > 0 ? `${props.warmUpSeconds}s warm-up` : "No warm-up");
  if (props.noIntervalBells) {
    parts.push("Silent");
  } else if (props.timerMode === "unlimited") {
    const first = props.intervals[0];
    parts.push(`${first?.durationMinutes ?? 10}m ${activeBellMeta.value.emoji} ∞`);
  } else {
    parts.push(`${totalFixedMinutes.value}m ${activeBellMeta.value.emoji}`);
  }
  if (!props.noIntervalBells) {
    parts.push(activeBellMeta.value.label);
  }
  return parts.join(" · ");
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

function adjustMinutes(delta: number) {
  const next = Math.max(1, Math.min(180, activeBlock.value.durationMinutes + delta));
  emit("update-interval", activeBlockIndex.value, {
    durationMinutes: next,
    customDuration: "",
  });
}

function setMinutes(mins: number) {
  emit("update-interval", activeBlockIndex.value, {
    durationMinutes: mins,
    customDuration: "",
  });
}

function adjustRepeats(delta: number) {
  const current = Math.max(1, activeBlock.value.repeats || 1);
  const next = Math.max(1, Math.min(24, current + delta));
  emit("update-interval", activeBlockIndex.value, { repeats: next });
}

function selectIntervalBell(
  sound: string,
  strikes = parseBell(activeBlock.value.bellSound).strikes,
) {
  if (sound === "silence") {
    emit("update:noIntervalBells", true);
    emit("update-interval", activeBlockIndex.value, { bellSound: "silence" });
    return;
  }
  emit("update:noIntervalBells", false);
  emit("update-interval", activeBlockIndex.value, {
    bellSound: bellName(sound, strikes),
  });
  triggerBellPreview(sound, strikes);
}

function selectStartBell(
  sound: string,
  strikes = parseBell(props.startBell).strikes,
) {
  emit("update:startBell", bellName(sound, strikes));
  if (sound !== "silence") {
    triggerBellPreview(sound, strikes);
  }
}

function setActivity(event: Event) {
  const slug = (event.target as HTMLSelectElement).value;
  emit("update-interval", activeBlockIndex.value, {
    activity: slug === props.selectedSubcategory ? undefined : slug,
  });
}

function triggerBellPreview(sound: string, strikes: number) {
  emit("preview-bell", bellName(sound, strikes));
  ringingBell.value = sound;
  setTimeout(() => {
    if (ringingBell.value === sound) ringingBell.value = null;
  }, 450);
}

function bellEmojiFor(sound: string): string {
  const { sound: base, strikes } = parseBell(sound);
  const emoji = BELL_OPTIONS.find((b) => b.value === base)?.emoji ?? "🔔";
  return strikes > 1 ? `${emoji}×${strikes}` : emoji;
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
      <!-- 1. Category & Activity (two visually distinct levels) -->
      <div class="space-y-2.5">
        <div>
          <div class="flex items-center justify-between mb-1.5">
            <span class="text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted">
              Category
            </span>
            <span class="text-xs font-medium text-text-light-secondary dark:text-text-dark-secondary">
              {{ activeCategoryLabel }}
            </span>
          </div>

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

      <!-- 2. Cadence (Open-ended vs Timed blocks + Tactile Stepper) -->
      <div>
        <div class="flex items-center justify-between mb-1.5">
          <span class="text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted">
            Cadence
          </span>
          <span
            v-if="timerMode === 'fixed'"
            class="text-xs font-semibold text-gold-light dark:text-gold-dark"
          >
            {{ totalFixedMinutes }}m total
          </span>
        </div>

        <div
          class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-pearl-base dark:bg-cosmic-void/75 border border-text-light-muted/15 dark:border-text-dark-muted/20 mb-2.5"
        >
          <button
            type="button"
            class="py-1.5 rounded-lg text-xs font-bold transition-all"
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

        <!-- Multi-block pill strip (in Timed blocks mode) -->
        <div v-if="timerMode === 'fixed'" class="flex flex-wrap items-center gap-1.5 mb-2.5">
          <button
            v-for="(blk, idx) in intervals"
            :key="idx"
            type="button"
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold border transition-colors"
            :class="
              activeBlockIndex === idx
                ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-text-dark-primary'
                : 'bg-pearl-base dark:bg-cosmic-void/60 border-text-light-muted/20 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary'
            "
            @click="activeBlockIndex = idx"
          >
            <span>{{ idx + 1 }}.</span>
            <span>{{ blk.durationMinutes }}m{{ blk.repeats > 1 ? ` ×${blk.repeats}` : "" }}</span>
            <span>{{ bellEmojiFor(blk.bellSound) }}</span>
            <span
              v-if="intervals.length > 1"
              class="ml-0.5 opacity-60 hover:opacity-100 hover:text-red-500"
              title="Remove block"
              @click.stop="emit('remove-interval', idx)"
            >
              ×
            </span>
          </button>
          <button
            type="button"
            class="px-2.5 py-1 rounded-xl text-xs font-semibold border border-dashed border-text-light-muted/30 dark:border-text-dark-muted/30 text-text-light-muted dark:text-text-dark-muted hover:border-gold-light dark:hover:border-gold-dark hover:text-gold-light dark:hover:text-gold-dark transition-colors"
            @click="
              emit('add-interval');
              activeBlockIndex = intervals.length;
            "
          >
            + Block
          </button>
        </div>

        <!-- Tactile Stepper -->
        <div
          class="flex items-center justify-between gap-2 p-2 rounded-2xl bg-pearl-base dark:bg-cosmic-void/70 border border-text-light-muted/15 dark:border-text-dark-muted/20 mb-2"
        >
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="w-8 h-8 rounded-xl bg-white dark:bg-cosmic-indigo border border-text-light-muted/20 dark:border-text-dark-muted/25 text-xs font-bold hover:border-gold-light dark:hover:border-gold-dark"
              aria-label="Decrease by 5 minutes"
              @click="adjustMinutes(-5)"
            >
              −5
            </button>
            <button
              type="button"
              class="w-8 h-8 rounded-xl bg-white dark:bg-cosmic-indigo border border-text-light-muted/20 dark:border-text-dark-muted/25 text-base font-bold hover:border-gold-light dark:hover:border-gold-dark"
              aria-label="Decrease by 1 minute"
              @click="adjustMinutes(-1)"
            >
              −
            </button>
          </div>

          <div class="text-center min-w-0">
            <div class="font-mono text-xl font-bold text-text-light-primary dark:text-text-dark-primary leading-tight">
              {{ activeBlock.durationMinutes }} min
            </div>
            <div class="text-[11px] text-text-light-muted dark:text-text-dark-muted">
              <template v-if="timerMode === 'unlimited'">
                {{ noIntervalBells ? "silent count-up" : `bell every ${activeBlock.durationMinutes}m` }}
              </template>
              <template v-else>
                block {{ activeBlockIndex + 1 }} duration
              </template>
            </div>
          </div>

          <div class="flex items-center gap-1">
            <button
              type="button"
              class="w-8 h-8 rounded-xl bg-white dark:bg-cosmic-indigo border border-text-light-muted/20 dark:border-text-dark-muted/25 text-base font-bold hover:border-gold-light dark:hover:border-gold-dark"
              aria-label="Increase by 1 minute"
              @click="adjustMinutes(1)"
            >
              +
            </button>
            <button
              type="button"
              class="w-8 h-8 rounded-xl bg-white dark:bg-cosmic-indigo border border-text-light-muted/20 dark:border-text-dark-muted/25 text-xs font-bold hover:border-gold-light dark:hover:border-gold-dark"
              aria-label="Increase by 5 minutes"
              @click="adjustMinutes(5)"
            >
              +5
            </button>
          </div>
        </div>

        <!-- Quick duration chips + Repeats stepper in fixed mode -->
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="mins in QUICK_MINUTES"
            :key="mins"
            type="button"
            class="px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors"
            :class="
              activeBlock.durationMinutes === mins
                ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-text-dark-primary'
                : 'bg-pearl-base dark:bg-cosmic-void/60 border-text-light-muted/20 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light/50'
            "
            @click="setMinutes(mins)"
          >
            {{ mins }}m
          </button>

          <div
            v-if="timerMode === 'fixed'"
            class="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pearl-base dark:bg-cosmic-void/70 border border-text-light-muted/20 dark:border-text-dark-muted/25 text-xs"
          >
            <span class="text-text-light-muted dark:text-text-dark-muted">Repeat</span>
            <button
              type="button"
              class="w-5 h-5 rounded-full font-bold hover:bg-pearl-mist dark:hover:bg-cosmic-indigo"
              aria-label="Fewer repeats"
              @click="adjustRepeats(-1)"
            >
              −
            </button>
            <span class="font-mono font-bold text-text-light-primary dark:text-text-dark-primary px-0.5">
              ×{{ Math.max(1, activeBlock.repeats || 1) }}
            </span>
            <button
              type="button"
              class="w-5 h-5 rounded-full font-bold hover:bg-pearl-mist dark:hover:bg-cosmic-indigo"
              aria-label="More repeats"
              @click="adjustRepeats(1)"
            >
              +
            </button>
          </div>
        </div>
      </div>

      <!-- What this block is, for sessions like sit - walk - sit -->
      <label
        v-if="timerMode === 'fixed' && intervals.length > 1"
        class="flex items-center justify-between gap-3 text-xs"
      >
        <span class="font-semibold text-text-light-secondary dark:text-text-dark-secondary">
          Block {{ activeBlockIndex + 1 }} is
        </span>
        <select
          :value="activeBlock.activity || selectedSubcategory"
          class="px-3 py-1.5 rounded-xl bg-pearl-base dark:bg-cosmic-void border border-text-light-muted/20 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary"
          @change="setActivity"
        >
          <option v-for="sub in subcategoryOptions" :key="sub.value" :value="sub.value">
            {{ sub.icon }} {{ sub.label }}
          </option>
        </select>
      </label>

      <!-- 3. Bell Sound Chips (with instant audio preview) -->
      <div>
        <div class="flex items-center justify-between mb-1.5">
          <span class="text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted">
            {{ timerMode === "fixed" ? `Block ${activeBlockIndex + 1} bell` : "Interval bell" }}
          </span>
          <button
            type="button"
            class="text-[11px] font-semibold text-lotus-teal hover:underline"
            @click="showStartBellRow = !showStartBellRow"
          >
            {{ showStartBellRow ? "Hide start bell" : `Start bell: ${bellEmojiFor(startBell)}` }}
          </button>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="sound in BELL_OPTIONS"
            :key="sound.value"
            type="button"
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold border transition-all"
            :class="[
              (noIntervalBells && sound.value === 'silence') ||
              (!noIntervalBells && parseBell(activeBlock.bellSound).sound === sound.value)
                ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-text-dark-primary'
                : 'bg-pearl-base dark:bg-cosmic-void/60 border-text-light-muted/20 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light/50',
              ringingBell === sound.value ? 'scale-105 ring-2 ring-gold-dark/50' : '',
            ]"
            @click="selectIntervalBell(sound.value)"
          >
            <span>{{ sound.emoji }}</span>
            <span>{{ sound.label }}</span>
          </button>
        </div>

        <div v-if="!noIntervalBells && parseBell(activeBlock.bellSound).sound !== 'silence'" class="mt-2">
          <div
            class="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-pearl-base dark:bg-cosmic-void/70 border border-text-light-muted/20 dark:border-text-dark-muted/25 text-xs"
          >
            <span class="text-text-light-muted dark:text-text-dark-muted">Rings</span>
            <button
              v-for="count in MAX_STRIKES"
              :key="count"
              type="button"
              class="w-6 h-6 rounded-full font-bold"
              :class="
                parseBell(activeBlock.bellSound).strikes === count
                  ? 'bg-gold-highlight/60 dark:bg-gold-dark/30 text-text-light-primary dark:text-text-dark-primary'
                  : 'text-text-light-muted dark:text-text-dark-muted hover:bg-pearl-mist dark:hover:bg-cosmic-indigo'
              "
              :aria-pressed="parseBell(activeBlock.bellSound).strikes === count"
              :aria-label="`Bell rings ${count} ${count === 1 ? 'time' : 'times'}`"
              @click="selectIntervalBell(parseBell(activeBlock.bellSound).sound, count)"
            >
              {{ count }}
            </button>
          </div>
        </div>

        <!-- Optional Start Bell row -->
        <div v-if="showStartBellRow" class="mt-2.5 pt-2.5 border-t border-text-light-muted/15 dark:border-text-dark-muted/15">
          <div class="text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted mb-1.5">
            Start bell
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="sound in BELL_OPTIONS"
              :key="'start-' + sound.value"
              type="button"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all"
              :class="
                parseBell(startBell).sound === sound.value
                  ? 'bg-lotus-teal/20 border-lotus-teal text-text-light-primary dark:text-text-dark-primary'
                  : 'bg-pearl-base dark:bg-cosmic-void/60 border-text-light-muted/20 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary'
              "
              @click="selectStartBell(sound.value)"
            >
              <span>{{ sound.emoji }}</span>
              <span>{{ sound.label }}</span>
            </button>
          </div>
          <div v-if="parseBell(startBell).sound !== 'silence'" class="mt-2">
          <div
            class="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-pearl-base dark:bg-cosmic-void/70 border border-text-light-muted/20 dark:border-text-dark-muted/25 text-xs"
          >
            <span class="text-text-light-muted dark:text-text-dark-muted">Rings</span>
            <button
              v-for="count in MAX_STRIKES"
              :key="count"
              type="button"
              class="w-6 h-6 rounded-full font-bold"
              :class="
                parseBell(startBell).strikes === count
                  ? 'bg-gold-highlight/60 dark:bg-gold-dark/30 text-text-light-primary dark:text-text-dark-primary'
                  : 'text-text-light-muted dark:text-text-dark-muted hover:bg-pearl-mist dark:hover:bg-cosmic-indigo'
              "
              :aria-pressed="parseBell(startBell).strikes === count"
              :aria-label="`Start bell rings ${count} ${count === 1 ? 'time' : 'times'}`"
              @click="selectStartBell(parseBell(startBell).sound, count)"
            >
              {{ count }}
            </button>
          </div>
          </div>
        </div>
      </div>

      <!-- 4. Settle-in Warm-up -->
      <div>
        <div class="text-[11px] font-bold uppercase tracking-wider text-text-light-muted dark:text-text-dark-muted mb-1.5">
          Settle-in warm-up
        </div>
        <div
          class="grid grid-cols-5 gap-1 p-1 rounded-xl bg-pearl-base dark:bg-cosmic-void/75 border border-text-light-muted/15 dark:border-text-dark-muted/20"
        >
          <button
            v-for="sec in WARMUP_PRESETS"
            :key="sec"
            type="button"
            class="py-1.5 rounded-lg text-xs font-semibold transition-all"
            :class="
              warmUpSeconds === sec
                ? 'bg-white dark:bg-cosmic-indigo-light text-gold-light dark:text-gold-dark shadow-sm font-bold'
                : 'text-text-light-muted dark:text-text-dark-muted'
            "
            @click="emit('update:warmUpSeconds', sec)"
          >
            {{ sec === 0 ? "Off" : `${sec}s` }}
          </button>
        </div>
      </div>

      <!-- 5. After session & optional Practice link -->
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

      <!-- 6. Unmistakable Preset Ownership Footer -->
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
