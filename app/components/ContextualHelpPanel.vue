<script setup lang="ts">
/**
 * ContextualHelpPanel - Slide-in help panel with page-specific content
 *
 * Shows contextual help for the current page when the user clicks the ? icon.
 * Answers the "why" behind features, not just "how" — matching Ta-Da!'s philosophy.
 */

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
}>();

const route = useRoute();

// Focus management
const panelRef = ref<HTMLElement | null>(null);
const triggerElement = ref<Element | null>(null);
const { activate: activateTrap, deactivate: deactivateTrap } = useFocusTrap(panelRef);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      triggerElement.value = document.activeElement;
      nextTick(() => {
        activateTrap();
      });
    } else {
      deactivateTrap();
      (triggerElement.value as HTMLElement | null)?.focus();
      triggerElement.value = null;
    }
  },
);

// Page-specific help content
interface HelpSection {
  title: string;
  icon: string;
  content: string;
  tip?: string;
}

interface PageHelp {
  title: string;
  description: string;
  sections: HelpSection[];
}

const helpContent: Record<string, PageHelp> = {
  "/": {
    title: "Your Timeline",
    description:
      "Your rolling last 7 days, active rhythms, and chronological history — with filters tucked neatly behind the header icon.",
    sections: [
      {
        title: "7-day glance (Cloud & Strips)",
        icon: "🌤️",
        content:
          "Toggle between the Tidepool emoji cloud and 7 stacked daily timeline strips. Tap any emoji or day row to filter your timeline straight to that practice or day.",
      },
      {
        title: "Actionable Rhythms deck",
        icon: "🌱",
        content:
          "Up to 4 rhythms sit right above your feed — quiet rhythms needing a gentle nudge first. Tap ▶ on any card to launch straight into that practice.",
      },
      {
        title: "Filters & zoom views",
        icon: "🔍",
        content:
          "Tap the search/filter icon in the top-right header to switch Day / Week / Month / Year zoom views, search by text, or filter by category and date range.",
      },
      {
        title: "Time chapters & daily strips",
        icon: "⏳",
        content:
          "Each day keeps its interactive 24-hour strip (tap an emoji to jump to that card), and visible time-gap dividers make pauses and older archive eras easy to feel.",
      },
    ],
  },
  "/sessions": {
    title: "Sessions",
    description:
      "Timed practices like meditation, focused work, or creative flow. The timer counts up from your true start time and celebrates what you did.",
    sections: [
      {
        title: "Visual preset dock",
        icon: "🎯",
        content:
          "Your favourite practices appear as emoji tiles across the top (6 slots + More on phone, all presets on tablet and desktop). Tap one to load its bells and cadence.",
      },
      {
        title: "Preset-owned settings",
        icon: "🎛️",
        content:
          "Open '<Preset> settings' below the timer to tweak Category, activity Type, warm-up, duration, or bell sounds — then update that preset or save it as a new one.",
      },
      {
        title: "Why timers count up",
        icon: "⏱️",
        content:
          "When you meditate for 47 minutes, the celebration is 'You did 47 minutes!' not 'You have 13 minutes left.' Even if the app backgrounds briefly, it resumes quietly from your wall-clock start.",
      },
      {
        title: "Practice links & bells",
        icon: "🔔",
        content:
          "Optional interval bells mark time without breaking flow, and Ta-Da! auto-detects YouTube, Insight Timer, and Spotify links so you can revisit guided sessions.",
        tip: "On web, keep Ta-Da! in the foreground for exact bell timing; the Android app fires bells reliably with the screen locked.",
      },
    ],
  },
  "/tada": {
    title: "Ta-Da! Wins",
    description:
      "Celebrate accomplishments, big and small — fitted cleanly onto one screen, with ⚡ as the unmistakable mark of a win.",
    sections: [
      {
        title: "Why celebrate small wins?",
        icon: "⚡",
        content:
          "Noticing accomplishments builds momentum and identity. Every Ta-Da! defaults to ⚡ so wins stand out on your timeline (tap the bolt anytime if you want a custom emoji).",
      },
      {
        title: "Multi-line, voice & photos",
        icon: "📷",
        content:
          "Type one win per line to save several at once, tap the green mic to speak them, or attach up to 4 photos (even a photo-only Ta-Da!).",
      },
      {
        title: "Category · Type & Details",
        icon: "📂",
        content:
          "Tap the Category · Type pill to classify a win or add a custom Type inline, and toggle Details only when you want extra notes.",
      },
    ],
  },
  "/moments": {
    title: "Moments",
    description:
      "Dreams, magic, gratitude, reflections, and photos — quiet captures that become treasures worth revisiting.",
    sections: [
      {
        title: "Four flavours + custom emoji",
        icon: "✨",
        content:
          "Pick Journal 🪶, Magic 🪄, Dream 🌙 (with vividness stars & lucid toggle), or Gratitude 🙏 — and tap the emoji tile beside the title to customise it anytime.",
      },
      {
        title: "Photo moments",
        icon: "📷",
        content:
          "Attach up to 4 photos to any moment (or save a photo-only moment with no text). Tap any thumbnail to view it full-screen in the lightbox.",
      },
      {
        title: "Voice & Ta-Da! extraction",
        icon: "🎙️",
        content:
          "Tap the green mic to talk through a reflection or dream — Ta-Da! transcribes it and can pull out any accomplishments you mentioned along the way.",
      },
    ],
  },
  "/tally": {
    title: "Tally",
    description:
      "Visual-first counting for exercises, habits, or anything discrete — tap an action, dial the count, and capture.",
    sections: [
      {
        title: "Visual action dock",
        icon: "💪",
        content:
          "Your regular activities sit up top as big emoji tiles. Tap '＋ New' to add a new action, choose its Category & Type (or create a custom Type inline), and pin it to your dock.",
      },
      {
        title: "Playful counter & photos",
        icon: "🎯",
        content:
          "Tap the dial for +1, swipe left/right, hold −/+, tap quick-jump numbers, or hit ✎ for an exact count — and attach a quick note or photo if you like.",
      },
      {
        title: "Voice tallies",
        icon: "🎙️",
        content:
          "Say '10 push-ups, 12 kettlebells, 30 squats' and Ta-Da! extracts and saves multiple tally entries at once.",
      },
    ],
  },
  "/rhythms": {
    title: "Rhythms",
    description:
      "Living views of your entries — showing your 14-day pulse and seasonal state without punishing breaks. Deleting a rhythm never touches your entries.",
    sections: [
      {
        title: "Pulse strips & direct launch",
        icon: "🌊",
        content:
          "Each card shows a 14-day rolling pulse strip, your current season (In flow or Gentle nudge), and a ▶ button to launch straight into that practice.",
      },
      {
        title: "Resting drawer (14+ days quiet)",
        icon: "🌙",
        content:
          "Practices you've paused for 14 or more days tuck gently into the collapsed Resting drawer instead of filling your screen with empty charts. Wake them back up anytime.",
      },
      {
        title: "One tap deeper",
        icon: "📊",
        content:
          "Tap any rhythm card to open its 28-day bar chart, full year heatmap (tap any day to inspect or backfill), graceful chain tabs, and lifetime journey stage.",
      },
      {
        title: "Graceful chains & identity",
        icon: "🔗",
        content:
          "Chains bend, not break — choose Daily, 5×/Week, 3×/Week, 1×/Week, or 4×/Month. Your journey stage (Beginning → Being) never goes backward.",
      },
    ],
  },
  "/settings": {
    title: "Settings",
    description: "Customize Ta-Da! to match how you want to live and practice.",
    sections: [
      {
        title: "Categories",
        icon: "📁",
        content:
          "Hide categories you don't use. Customize emojis to make categories feel like yours.",
      },
      {
        title: "Timer presets",
        icon: "⏱️",
        content:
          "Save your favorite timer configurations for quick access. Name them meaningfully: 'Morning Sit', 'Pomodoro', etc.",
      },
      {
        title: "Data export",
        icon: "📦",
        content:
          "On the website, export every entry as one JSON file. Your data is yours — no lock-in.",
      },
      {
        title: "Import",
        icon: "📥",
        content:
          "Import from Insight Timer, Strava, or any CSV. Create custom recipes for apps you use regularly.",
      },
    ],
  },
};

// Get help for current page, with fallback to home
const currentHelp = computed(() => {
  const path = route.path;
  return helpContent[path] || helpContent["/"];
});

function close() {
  emit("update:open", false);
}

// Close on escape key
function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && props.open) {
    close();
  }
}

onMounted(() => {
  window.addEventListener("keydown", handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <!-- Backdrop -->
    <Transition
      enter-active-class="transition-opacity duration-200"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition-opacity duration-150"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="open"
        class="fixed inset-0 bg-black/30 backdrop-blur-sm z-50"
        @click="close"
      />
    </Transition>

    <!-- Panel -->
    <Transition
      enter-active-class="transition-transform duration-300 ease-out"
      enter-from-class="translate-x-full"
      enter-to-class="translate-x-0"
      leave-active-class="transition-transform duration-200 ease-in"
      leave-from-class="translate-x-0"
      leave-to-class="translate-x-full"
    >
      <div
        v-if="open"
        ref="panelRef"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-panel-title"
        class="fixed right-0 top-0 bottom-0 w-full max-w-md bg-pearl-cream dark:bg-cosmic-void border-l border-stone-200 dark:border-stone-700 z-50 overflow-y-auto"
      >
        <!-- Header -->
        <div class="sticky top-0 bg-pearl-cream/95 dark:bg-cosmic-void/95 backdrop-blur-sm border-b border-stone-200 dark:border-stone-700 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 id="help-panel-title" class="text-lg font-semibold text-stone-800 dark:text-stone-100">
              {{ currentHelp.title }}
            </h2>
            <p class="text-sm text-stone-500 dark:text-stone-400">
              Quick help for this page
            </p>
          </div>
          <button
            type="button"
            class="p-2 rounded-lg text-stone-500 hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            aria-label="Close help"
            @click="close"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Content -->
        <div class="p-6 space-y-6">
          <!-- Page description -->
          <p class="text-stone-600 dark:text-stone-300 leading-relaxed">
            {{ currentHelp.description }}
          </p>

          <!-- Help sections -->
          <div class="space-y-4">
            <div
              v-for="section in currentHelp.sections"
              :key="section.title"
              class="bg-white dark:bg-stone-800 rounded-xl p-4 border border-stone-200 dark:border-stone-700"
            >
              <div class="flex items-start gap-3">
                <span class="text-xl flex-shrink-0">{{ section.icon }}</span>
                <div class="flex-1 min-w-0">
                  <h3 class="font-medium text-stone-800 dark:text-stone-100 mb-1">
                    {{ section.title }}
                  </h3>
                  <p class="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                    {{ section.content }}
                  </p>
                  <p
                    v-if="section.tip"
                    class="mt-2 text-sm text-tada-700 dark:text-tada-400 flex items-start gap-1"
                  >
                    <span class="flex-shrink-0">💡</span>
                    <span>{{ section.tip }}</span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          <!-- Footer links -->
          <div class="pt-4 border-t border-stone-200 dark:border-stone-700 space-y-3">
            <NuxtLink
              to="/help"
              class="flex items-center gap-2 text-tada-700 dark:text-tada-400 hover:underline"
              @click="close"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              View full FAQ
            </NuxtLink>
            <NuxtLink
              to="/feedback"
              class="flex items-center gap-2 text-stone-600 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
              @click="close"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
              </svg>
              Send feedback
            </NuxtLink>
            <NuxtLink
              to="/about"
              class="flex items-center gap-2 text-stone-600 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
              @click="close"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              About Ta-Da!
            </NuxtLink>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
