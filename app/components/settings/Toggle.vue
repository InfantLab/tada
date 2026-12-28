<script setup lang="ts">
/** Labelled on/off row for settings */
defineProps<{ label: string; description: string; disabled?: boolean }>();
const checked = defineModel<boolean>({ required: true });
</script>

<template>
  <div class="p-4 flex items-center justify-between gap-4">
    <div>
      <p class="text-sm font-medium text-stone-700 dark:text-stone-300">{{ label }}</p>
      <p class="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{{ description }}</p>
    </div>
    <button
      type="button"
      role="switch"
      class="relative shrink-0 w-12 h-7 rounded-full transition-colors disabled:opacity-50"
      :class="checked ? 'bg-tada-600' : 'bg-stone-300 dark:bg-stone-600'"
      :aria-checked="checked"
      :aria-label="label"
      :disabled="disabled"
      @click="checked = !checked"
    >
      <span
        class="absolute top-1 left-1 w-5 h-5 bg-white rounded-full transition-transform"
        :class="checked ? 'translate-x-5' : ''"
      />
    </button>
  </div>
</template>
