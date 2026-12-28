<script setup lang="ts">
/** One tap-to-open row on the settings page. Content mounts on first open. */
const props = defineProps<{
  id: string;
  icon: string;
  title: string;
  summary: string;
}>();

const open = defineModel<boolean>("open", { default: false });
const mounted = ref(open.value);
watch(open, (isOpen) => {
  if (isOpen) mounted.value = true;
});

const panelId = computed(() => `settings-panel-${props.id}`);
</script>

<template>
  <section
    :id="`section-${id}`"
    class="scroll-mt-20 bg-white dark:bg-stone-800 rounded-xl border border-stone-200 dark:border-stone-700"
  >
    <h2>
      <button
        type="button"
        class="w-full p-4 flex items-center gap-3 text-left rounded-xl hover:bg-stone-50 dark:hover:bg-stone-700/50 transition-colors"
        :aria-expanded="open"
        :aria-controls="panelId"
        @click="open = !open"
      >
        <span class="text-2xl" aria-hidden="true">{{ icon }}</span>
        <span class="flex-1 min-w-0">
          <span class="block font-semibold text-stone-800 dark:text-stone-100">{{ title }}</span>
          <span class="block text-xs text-stone-500 dark:text-stone-400 truncate">{{ summary }}</span>
        </span>
        <svg
          class="h-5 w-5 shrink-0 text-stone-400 transition-transform"
          :class="open ? 'rotate-90' : ''"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </h2>
    <div
      v-if="mounted"
      v-show="open"
      :id="panelId"
      class="border-t border-stone-200 dark:border-stone-700 divide-y divide-stone-200 dark:divide-stone-700"
    >
      <slot />
    </div>
  </section>
</template>
