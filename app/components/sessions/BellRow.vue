<script setup lang="ts">
import { bellName, MAX_STRIKES, parseBell } from "~/utils/bells";

/** One bell in the session timeline: when it rings, and a picker for its sound. */
const props = defineProps<{
  /** When it rings, e.g. "To begin" */
  label: string;
  /** Bell name, see utils/bells: "gong" or "gong_x3" */
  modelValue: string;
  open: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
  toggle: [];
}>();

const BELL_OPTIONS = [
  { value: "bell", emoji: "🔔", label: "Bell" },
  { value: "inkin", emoji: "🛎️", label: "Inkin" },
  { value: "chime", emoji: "🎐", label: "Chime" },
  { value: "gong", emoji: "🪘", label: "Gong" },
  { value: "gong2", emoji: "🥁", label: "Gong 2" },
  { value: "cymbal", emoji: "✨", label: "Cymbal" },
  { value: "silence", emoji: "🔕", label: "Silent" },
];

const bell = computed(() => parseBell(props.modelValue));
const option = computed(
  () => BELL_OPTIONS.find((o) => o.value === bell.value.sound) ?? BELL_OPTIONS[0]!,
);
const isSilent = computed(() => bell.value.sound === "silence");

function choose(sound: string, strikes = bell.value.strikes) {
  emit("update:modelValue", bellName(sound, strikes));
}
</script>

<template>
  <div>
    <button
      type="button"
      class="w-full min-h-[40px] flex items-center justify-between gap-3 text-left text-xs"
      :aria-expanded="open"
      @click="emit('toggle')"
    >
      <span class="text-text-light-secondary dark:text-text-dark-secondary">{{ label }}</span>
      <span
        class="shrink-0 inline-flex items-center gap-1.5 font-semibold"
        :class="
          isSilent
            ? 'text-text-light-muted dark:text-text-dark-muted'
            : 'text-text-light-primary dark:text-text-dark-primary'
        "
      >
        <span aria-hidden="true">{{ option.emoji }}</span>
        <span>{{ option.label }}{{ bell.strikes > 1 ? ` ×${bell.strikes}` : "" }}</span>
        <svg
          class="w-3.5 h-3.5 text-text-light-muted dark:text-text-dark-muted transition-transform"
          :class="{ 'rotate-180': open }"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </span>
    </button>

    <div v-if="open" class="pb-3 space-y-2">
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="sound in BELL_OPTIONS"
          :key="sound.value"
          type="button"
          class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold border transition-colors"
          :class="
            bell.sound === sound.value
              ? 'bg-gold-highlight/40 dark:bg-gold-dark/20 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-text-dark-primary'
              : 'bg-pearl-base dark:bg-cosmic-void/60 border-text-light-muted/20 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light/50'
          "
          :aria-pressed="bell.sound === sound.value"
          @click="choose(sound.value)"
        >
          <span aria-hidden="true">{{ sound.emoji }}</span>
          <span>{{ sound.label }}</span>
        </button>
      </div>

      <div v-if="!isSilent" class="flex items-center gap-1 text-xs">
        <span class="mr-1 text-text-light-muted dark:text-text-dark-muted">Strikes</span>
        <button
          v-for="count in MAX_STRIKES"
          :key="count"
          type="button"
          class="w-8 h-8 rounded-full font-bold"
          :class="
            bell.strikes === count
              ? 'bg-gold-highlight/60 dark:bg-gold-dark/30 text-text-light-primary dark:text-text-dark-primary'
              : 'text-text-light-muted dark:text-text-dark-muted hover:bg-pearl-mist dark:hover:bg-cosmic-indigo'
          "
          :aria-pressed="bell.strikes === count"
          :aria-label="count === 1 ? '1 strike' : `${count} strikes`"
          @click="choose(bell.sound, count)"
        >
          {{ count }}
        </button>
      </div>
    </div>
  </div>
</template>
