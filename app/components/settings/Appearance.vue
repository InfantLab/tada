<script setup lang="ts">
/** Look & sound: theme, text size, timeline style, celebration sound */
import { readDeviceSettings, updateDeviceSettings } from "~/utils/deviceSettings";

const { timelineStyle, setTimelineStyle } = useTimelineStyle();

const theme = ref("dark");
const fontSize = ref("normal");
const tadaSound = ref("tada-short");

const iconTimelines = computed({
  get: () => timelineStyle.value === "beautiful",
  set: (on: boolean) => setTimelineStyle(on ? "beautiful" : "minimal"),
});

// Theme options
const themes = [
  { id: "light", name: "Light", icon: "☀️" },
  { id: "dark", name: "Dark", icon: "🌙" },
  { id: "system", name: "System", icon: "💻" },
];

// Font size options — applied to <html> font-size so all rem units scale
const fontSizes = [
  { id: "compact", name: "Compact", pct: "87.5%" },
  { id: "normal", name: "Normal", pct: "100%" },
  { id: "large", name: "Large", pct: "112.5%" },
  { id: "xlarge", name: "X-Large", pct: "125%" },
];

// Ta-Da sound options
const tadaSoundOptions = [
  {
    value: "tada-short",
    label: "Ta-Da Short",
    description: "Quick celebratory fanfare",
    file: "/sounds/tada-f-versionD.mp3",
  },
  {
    value: "tada-long",
    label: "Ta-Da Long",
    description: "Extended triumphant fanfare",
    file: "/sounds/tada-f-versionA.mp3",
  },
  {
    value: "twinkle",
    label: "Twinkle",
    description: "Gentle refresh chime",
    file: "/sounds/twinkle.mp3",
  },
  {
    value: "none",
    label: "No sound",
    description: "Celebrate quietly",
    file: "",
  },
];

// Preview sound
function previewTadaSound(file: string) {
  try {
    const audio = new Audio(file);
    audio.volume = 0.7;
    audio.play().catch(() => {
      // Audio play failed
    });
  } catch {
    // Audio not supported
  }
}

onMounted(() => {
  const saved = readDeviceSettings();
  // Same default as app.vue: dark until someone chooses otherwise
  theme.value = localStorage.getItem("color-theme") ?? "dark";
  fontSize.value =
    localStorage.getItem("font-size") ?? String(saved["fontSize"] ?? "normal");
  tadaSound.value = String(saved["tadaSound"] ?? "tada-short");
});

function applyTheme(id: string) {
  theme.value = id;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.classList.toggle(
    "dark",
    id === "dark" || (id === "system" && prefersDark),
  );
  localStorage.setItem("color-theme", id);
  updateDeviceSettings({ theme: id });
}

function applyFontSize(id: string) {
  fontSize.value = id;
  document.documentElement.style.fontSize =
    fontSizes.find((f) => f.id === id)?.pct ?? "100%";
  localStorage.setItem("font-size", id);
  updateDeviceSettings({ fontSize: id });
}

function saveSound() {
  updateDeviceSettings({ tadaSound: tadaSound.value });
}
</script>

<template>
  <div class="divide-y divide-stone-200 dark:divide-stone-700">
    <div class="p-4">
      <label
        class="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-3"
      >
        Theme
      </label>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="option in themes"
          :key="option.id"
          class="flex flex-col items-center gap-1 p-3 rounded-lg border-2 transition-colors"
          :class="
            theme === option.id
              ? 'border-tada-300 bg-tada-100/20 dark:border-tada-600 dark:bg-tada-600/10'
              : 'border-stone-200 dark:border-stone-600 hover:border-stone-300'
          "
          @click="applyTheme(option.id)"
        >
          <span class="text-xl">{{ option.icon }}</span>
          <span class="text-sm text-stone-600 dark:text-stone-300">{{
            option.name
          }}</span>
        </button>
      </div>
    </div>

    <!-- Font size -->
    <div class="p-4">
      <label
        class="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-3"
      >
        Text size
      </label>
      <div class="grid grid-cols-4 gap-2">
        <button
          v-for="size in fontSizes"
          :key="size.id"
          class="flex flex-col items-center gap-1 p-3 rounded-lg border-2 transition-colors"
          :class="
            fontSize === size.id
              ? 'border-tada-300 bg-tada-100/20 dark:border-tada-600 dark:bg-tada-600/10'
              : 'border-stone-200 dark:border-stone-600 hover:border-stone-300'
          "
          @click="applyFontSize(size.id)"
        >
          <span
            class="font-medium text-stone-700 dark:text-stone-200"
            :style="{ fontSize: size.pct }"
            >A</span
          >
          <span class="text-xs text-stone-500 dark:text-stone-400">{{
            size.name
          }}</span>
        </button>
      </div>
    </div>

    <SettingsToggle
      v-model="iconTimelines"
      label="Timelines with icons"
      description="Show icons for the day's activities instead of plain bars and dots"
    />

    <div class="p-4">
      <label
        class="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-3"
      >
        Celebration sound
      </label>
      <p class="text-xs text-stone-500 dark:text-stone-400 mb-3">
        Choose the sound that plays when you add an accomplishment
      </p>
      <div class="space-y-2">
        <label
          v-for="option in tadaSoundOptions"
          :key="option.value"
          class="flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors"
          :class="
            tadaSound === option.value
              ? 'border-tada-500 bg-tada-50 dark:bg-tada-900/20'
              : 'border-stone-200 dark:border-stone-600 hover:bg-stone-50 dark:hover:bg-stone-700'
          "
        >
          <input
            v-model="tadaSound"
            type="radio"
            name="tadaSound"
            :value="option.value"
            class="w-4 h-4 text-tada-600"
            @change="saveSound"
          />
          <div class="flex-1">
            <span
              class="text-sm font-medium text-stone-800 dark:text-stone-100"
            >
              {{ option.label }}
            </span>
            <p class="text-xs text-stone-500 dark:text-stone-400">
              {{ option.description }}
            </p>
          </div>
          <button
            v-if="option.file"
            type="button"
            class="p-2 rounded-lg bg-stone-100 dark:bg-stone-600 hover:bg-stone-200 dark:hover:bg-stone-500 transition-colors"
            title="Preview sound"
            @click.prevent="previewTadaSound(option.file)"
          >
            🔊
          </button>
        </label>
      </div>
    </div>
  </div>
</template>
