<script setup lang="ts">
interface Props {
  modelValue: number;
  activityName: string;
  emoji: string;
  quickCounts: number[];
}

const props = defineProps<Props>();

const emit = defineEmits<{
  "update:modelValue": [value: number];
}>();

const isEditingExact = ref(false);
const exactInputRef = ref<HTMLInputElement | null>(null);
const popTick = ref(false);

// Hold-to-repeat acceleration for +/- buttons
let holdTimeout: ReturnType<typeof setTimeout> | null = null;
let holdInterval: ReturnType<typeof setInterval> | null = null;
let popTimer: ReturnType<typeof setTimeout> | null = null;

// Horizontal swipe/drag across the dial to spin the count smoothly
const dragStartX = ref<number | null>(null);
const dragStartCount = ref(0);
const didDrag = ref(false);

function triggerPop() {
  popTick.value = false;
  if (popTimer) clearTimeout(popTimer);
  nextTick(() => {
    popTick.value = true;
    popTimer = setTimeout(() => {
      popTick.value = false;
    }, 150);
  });
}

function setValue(next: number) {
  const clamped = Math.max(1, Math.min(9999, Math.round(next)));
  if (clamped !== props.modelValue) {
    emit("update:modelValue", clamped);
    triggerPop();
  }
}

function step(delta: number) {
  setValue(props.modelValue + delta);
}

function startHold(delta: number) {
  step(delta);
  stopHold();
  holdTimeout = setTimeout(() => {
    holdInterval = setInterval(() => {
      step(delta);
    }, 90);
  }, 320);
}

function stopHold() {
  if (holdTimeout) {
    clearTimeout(holdTimeout);
    holdTimeout = null;
  }
  if (holdInterval) {
    clearInterval(holdInterval);
    holdInterval = null;
  }
}

function handlePointerDown(event: PointerEvent) {
  if (isEditingExact.value) return;
  dragStartX.value = event.clientX;
  dragStartCount.value = props.modelValue;
  didDrag.value = false;
  (event.currentTarget as HTMLElement)?.setPointerCapture?.(event.pointerId);
}

function handlePointerMove(event: PointerEvent) {
  if (dragStartX.value === null) return;
  const dx = event.clientX - dragStartX.value;
  if (Math.abs(dx) > 10) {
    didDrag.value = true;
    // 14px per unit for smooth, controllable scrubbing
    const delta = Math.round(dx / 14);
    setValue(dragStartCount.value + delta);
  }
}

function handlePointerUp() {
  if (dragStartX.value !== null && !didDrag.value && !isEditingExact.value) {
    // Simple tap on the big number increments by +1
    step(1);
  }
  dragStartX.value = null;
  didDrag.value = false;
}

async function openExactEdit() {
  isEditingExact.value = true;
  await nextTick();
  exactInputRef.value?.focus();
  exactInputRef.value?.select();
}

function finishExactEdit() {
  isEditingExact.value = false;
  if (!props.modelValue || props.modelValue < 1) {
    emit("update:modelValue", 1);
  }
}

onUnmounted(() => {
  stopHold();
  if (popTimer) clearTimeout(popTimer);
});
</script>

<template>
  <div class="flex flex-col items-center">
    <!-- Hero Emoji + clean activity title (one generous star, zero duplicates) -->
    <div class="flex flex-col items-center text-center mb-3">
      <span
        class="text-6xl leading-none select-none drop-shadow-md transition-transform duration-150 mb-1.5"
        :class="popTick ? 'scale-115 -rotate-3' : 'scale-100 rotate-0'"
        aria-hidden="true"
      >
        {{ emoji }}
      </span>
      <span class="text-lg font-bold text-text-light-primary dark:text-text-dark-primary">
        {{ activityName || "Choose an action above" }}
      </span>
    </div>

    <!-- Playful Counter Dial Row -->
    <div class="flex items-center justify-center gap-2.5 sm:gap-4 w-full mb-4">
      <!-- Minus controls -->
      <div class="flex flex-col gap-1.5">
        <button
          type="button"
          class="w-11 h-11 rounded-2xl bg-pearl-base dark:bg-cosmic-void/75 border border-text-light-muted/20 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary text-xl font-bold hover:border-gold-light dark:hover:border-gold-dark active:scale-95 transition-all select-none"
          aria-label="Decrease by 1 (hold to repeat)"
          @pointerdown.prevent="startHold(-1)"
          @pointerup="stopHold"
          @pointerleave="stopHold"
          @pointercancel="stopHold"
        >
          −
        </button>
        <button
          type="button"
          class="w-11 h-8 rounded-xl bg-pearl-base/70 dark:bg-cosmic-void/50 border border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-muted dark:text-text-dark-muted text-xs font-bold hover:border-gold-light dark:hover:border-gold-dark hover:text-text-light-primary dark:hover:text-text-dark-primary active:scale-95 transition-all select-none"
          aria-label="Decrease by 5"
          @click="step(-5)"
        >
          −5
        </button>
      </div>

      <!-- Center Tactile Dial (pure big numeral — tap +1, swipe left/right to spin, pencil to type) -->
      <div
        class="relative w-40 h-40 sm:w-44 sm:h-44 rounded-full bg-gradient-to-br from-gold-highlight/30 via-white/90 to-pearl-mist dark:from-gold-dark/20 dark:via-cosmic-indigo dark:to-cosmic-void border-2 border-gold-light/55 dark:border-gold-dark/55 shadow-lg flex flex-col items-center justify-center select-none touch-none cursor-ew-resize"
        role="spinbutton"
        :aria-valuenow="modelValue"
        aria-valuemin="1"
        :aria-label="`Count for ${activityName || 'tally'}: ${modelValue}. Tap to add 1 or drag sideways.`"
        @pointerdown="handlePointerDown"
        @pointermove="handlePointerMove"
        @pointerup="handlePointerUp"
        @pointercancel="handlePointerUp"
      >
        <input
          v-if="isEditingExact"
          ref="exactInputRef"
          :value="modelValue"
          type="number"
          min="1"
          max="9999"
          aria-label="Enter exact count"
          class="w-28 text-center font-mono text-5xl font-bold bg-transparent text-text-light-primary dark:text-text-dark-primary border-b-2 border-gold-light dark:border-gold-dark focus:outline-none"
          @input="
            emit(
              'update:modelValue',
              Math.max(1, parseInt(($event.target as HTMLInputElement).value, 10) || 1),
            )
          "
          @blur="finishExactEdit"
          @keyup.enter="finishExactEdit"
          @pointerdown.stop
        />

        <span
          v-else
          class="font-mono text-6xl font-bold tracking-tight text-text-light-primary dark:text-text-dark-primary transition-transform duration-150 pointer-events-none"
          :class="popTick ? 'scale-115 text-gold-light dark:text-gold-dark' : 'scale-100'"
        >
          {{ modelValue }}
        </span>

        <span class="text-[10px] font-medium text-text-light-muted dark:text-text-dark-muted mt-1.5 pointer-events-none">
          tap +1 · swipe ⇄
        </span>

        <!-- Tiny type-exact pencil trigger -->
        <button
          v-if="!isEditingExact"
          type="button"
          class="absolute -bottom-1 right-2 w-7 h-7 rounded-full bg-white dark:bg-cosmic-indigo-light border border-text-light-muted/25 dark:border-text-dark-muted/30 text-xs flex items-center justify-center shadow-sm hover:border-gold-light dark:hover:border-gold-dark"
          title="Type an exact number"
          aria-label="Type an exact number"
          @pointerdown.stop
          @click.stop="openExactEdit"
        >
          ✎
        </button>
      </div>

      <!-- Plus controls -->
      <div class="flex flex-col gap-1.5">
        <button
          type="button"
          class="w-11 h-11 rounded-2xl bg-pearl-base dark:bg-cosmic-void/75 border border-text-light-muted/20 dark:border-text-dark-muted/25 text-text-light-primary dark:text-text-dark-primary text-xl font-bold hover:border-gold-light dark:hover:border-gold-dark active:scale-95 transition-all select-none"
          aria-label="Increase by 1 (hold to repeat)"
          @pointerdown.prevent="startHold(1)"
          @pointerup="stopHold"
          @pointerleave="stopHold"
          @pointercancel="stopHold"
        >
          +
        </button>
        <button
          type="button"
          class="w-11 h-8 rounded-xl bg-pearl-base/70 dark:bg-cosmic-void/50 border border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-muted dark:text-text-dark-muted text-xs font-bold hover:border-gold-light dark:hover:border-gold-dark hover:text-text-light-primary dark:hover:text-text-dark-primary active:scale-95 transition-all select-none"
          aria-label="Increase by 5"
          @click="step(5)"
        >
          +5
        </button>
      </div>
    </div>

    <!-- Compact Quick-Jump Count Chips -->
    <div class="flex flex-wrap justify-center gap-1.5">
      <button
        v-for="val in quickCounts"
        :key="val"
        type="button"
        class="px-3 py-1 rounded-full text-xs font-bold border transition-all active:scale-95"
        :class="
          modelValue === val
            ? 'bg-gold-highlight/45 dark:bg-gold-dark/25 border-gold-light dark:border-gold-dark text-text-light-primary dark:text-text-dark-primary'
            : 'bg-pearl-base dark:bg-cosmic-void/60 border-text-light-muted/15 dark:border-text-dark-muted/20 text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light/50'
        "
        @click="setValue(val)"
      >
        {{ val }}
      </button>
    </div>
  </div>
</template>
