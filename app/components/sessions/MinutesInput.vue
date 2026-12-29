<script setup lang="ts">
/** Minutes with − and + either side. Tap the number to type one. */
const props = defineProps<{ modelValue: number; label: string }>();
const emit = defineEmits<{ "update:modelValue": [value: number] }>();

const MIN = 1;
const MAX = 180;
const draft = ref(String(props.modelValue));

watch(
  () => props.modelValue,
  (value) => {
    draft.value = String(value);
  },
);

function set(value: number) {
  const next = Math.min(MAX, Math.max(MIN, Math.round(value)));
  draft.value = String(next);
  if (next !== props.modelValue) emit("update:modelValue", next);
}

/** Use what was typed, or put the old number back if it wasn't one. */
function commit() {
  const typed = Number.parseFloat(draft.value.replace(",", "."));
  set(Number.isFinite(typed) ? typed : props.modelValue);
}
</script>

<template>
  <div class="inline-flex items-center gap-1.5">
    <button
      type="button"
      class="w-10 h-10 rounded-xl bg-white dark:bg-cosmic-indigo border border-text-light-muted/20 dark:border-text-dark-muted/25 text-lg font-bold disabled:opacity-40"
      :aria-label="`${label}: one minute less`"
      :disabled="modelValue <= MIN"
      @click="set(modelValue - 1)"
    >
      −
    </button>
    <label
      class="h-10 inline-flex items-baseline gap-1 px-2.5 rounded-xl border border-text-light-muted/30 dark:border-text-dark-muted/35 bg-white dark:bg-cosmic-void focus-within:border-gold-light dark:focus-within:border-gold-dark cursor-text"
    >
      <input
        v-model="draft"
        type="text"
        inputmode="numeric"
        maxlength="3"
        enterkeyhint="done"
        :aria-label="label"
        class="w-10 h-full bg-transparent text-right font-mono text-xl font-bold text-text-light-primary dark:text-text-dark-primary focus:outline-none"
        @focus="($event.target as HTMLInputElement).select()"
        @blur="commit"
        @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
      />
      <span class="text-xs text-text-light-muted dark:text-text-dark-muted">min</span>
    </label>
    <button
      type="button"
      class="w-10 h-10 rounded-xl bg-white dark:bg-cosmic-indigo border border-text-light-muted/20 dark:border-text-dark-muted/25 text-lg font-bold disabled:opacity-40"
      :aria-label="`${label}: one minute more`"
      :disabled="modelValue >= MAX"
      @click="set(modelValue + 1)"
    >
      +
    </button>
  </div>
</template>
