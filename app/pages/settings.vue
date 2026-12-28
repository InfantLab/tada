<script setup lang="ts">
/**
 * Settings: six tap-to-open groups. Each group's controls live in
 * components/settings/.
 */
definePageMeta({
  layout: "default",
});

const route = useRoute();
const config = useRuntimeConfig();

// App version is baked in at build time, so it also shows offline and in the app
const appVersion = config.public.appVersion as string;
const buildHash = config.public.gitShortHash as string;
const buildTime = config.public.buildTime as string;
const serverVersion = ref("");
const serverHash = ref("");

const currentUser = ref<{
  id: string;
  username: string;
  timezone: string;
  email?: string;
  emailVerified?: boolean;
} | null>(null);

type GroupId = "account" | "appearance" | "reminders" | "presets" | "data" | "advanced";
const openGroup = ref<GroupId | null>(null);

// Links elsewhere in the app (and old bookmarks) use the previous section names
const HASH_TO_GROUP: Record<string, GroupId> = {
  account: "account",
  security: "account",
  appearance: "appearance",
  timelines: "appearance",
  tada: "appearance",
  reminders: "reminders",
  rhythms: "reminders",
  "weekly-rhythms": "reminders",
  presets: "presets",
  sessions: "presets",
  categories: "presets",
  data: "data",
  advanced: "advanced",
  developer: "advanced",
};

async function openFromHash(hash: string) {
  const group = HASH_TO_GROUP[hash.replace(/^#(section-)?/, "")];
  if (!group) return;
  openGroup.value = group;
  await nextTick();
  document.getElementById(`section-${group}`)?.scrollIntoView({ block: "start" });
}

function setOpen(group: GroupId, isOpen: boolean) {
  openGroup.value = isOpen ? group : null;
}

watch(() => route.hash, openFromHash);

onMounted(async () => {
  void openFromHash(route.hash);
  void loadServerVersion();
  try {
    const session = await $fetch<{
      user?: {
        id: string;
        username: string;
        timezone?: string;
        email?: string | null;
        emailVerified?: boolean;
      };
    }>("/api/auth/session");
    if (session.user) {
      currentUser.value = {
        ...session.user,
        timezone: session.user.timezone ?? "UTC",
        email: session.user.email ?? undefined,
      };
    }
  } catch (error) {
    console.error("Failed to fetch user info:", error);
  }
});

async function loadServerVersion() {
  try {
    const versionInfo = await $fetch("/api/version");
    serverVersion.value = versionInfo.version;
    serverHash.value = versionInfo.gitShortHash ?? "";
  } catch {
    // offline or server unreachable: the app version still shows
  }
}
</script>

<template>
  <div class="max-w-2xl mx-auto">
    <div class="flex items-center gap-4 mb-6">
      <NuxtLink
        to="/"
        aria-label="Go back"
        class="p-2 -ml-2 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-700"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-6 w-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M15 19l-7-7 7-7"
          />
        </svg>
      </NuxtLink>
      <h1 class="text-2xl font-bold text-stone-800 dark:text-stone-100">
        Settings
      </h1>
      <div class="ml-auto">
        <HelpLink search="account password" label="Need help?" />
      </div>
    </div>

    <div class="space-y-3">
      <SettingsGroup
        id="account"
        icon="👤"
        title="Account"
        :summary="currentUser ? `${currentUser.username} · plan, email, password, log out` : 'Plan, email, password, log out'"
        :open="openGroup === 'account'"
        @update:open="setOpen('account', $event)"
      >
        <SettingsAccount v-if="currentUser" v-model:user="currentUser" />
        <p v-else class="p-4 text-sm text-stone-500 dark:text-stone-400">
          Couldn't load your account. Check your connection and try again.
        </p>
      </SettingsGroup>

      <SettingsGroup
        id="appearance"
        icon="🎨"
        title="Look & sound"
        summary="Theme, text size, timelines, celebration sound"
        :open="openGroup === 'appearance'"
        @update:open="setOpen('appearance', $event)"
      >
        <SettingsAppearance />
      </SettingsGroup>

      <SettingsGroup
        id="reminders"
        icon="🔔"
        title="Reminders"
        summary="Notifications and weekly messages"
        :open="openGroup === 'reminders'"
        @update:open="setOpen('reminders', $event)"
      >
        <SettingsPushToggle />
        <SettingsWeeklyRhythmsSettings />
      </SettingsGroup>

      <SettingsGroup
        id="presets"
        icon="🏷️"
        title="Categories & presets"
        summary="Your categories and saved session presets"
        :open="openGroup === 'presets'"
        @update:open="setOpen('presets', $event)"
      >
        <SettingsPresets />
      </SettingsGroup>

      <SettingsGroup
        id="data"
        icon="💾"
        title="Your data"
        summary="Export, import, delete"
        :open="openGroup === 'data'"
        @update:open="setOpen('data', $event)"
      >
        <SettingsData />
      </SettingsGroup>

      <SettingsGroup
        id="advanced"
        icon="🛠️"
        title="Advanced"
        summary="API keys and using your own server"
        :open="openGroup === 'advanced'"
        @update:open="setOpen('advanced', $event)"
      >
        <SettingsAdvanced />
      </SettingsGroup>
    </div>

    <p class="text-center text-xs text-stone-400 dark:text-stone-500 mt-4">
      Changes save as you make them
    </p>

    <!-- Version footer (About page accessible via help panel) -->
    <div class="text-center py-4">
      <p class="text-sm font-medium text-stone-600 dark:text-stone-300">
        Ta-Da! v{{ appVersion }}<template v-if="buildHash"><span class="font-normal text-stone-400 dark:text-stone-500"> +{{ buildHash }}</span></template>
      </p>
      <p class="text-xs text-stone-400 dark:text-stone-500 mb-2">
        <template v-if="buildTime">built {{ buildTime }} · </template>app
        <template v-if="serverVersion"> · server v{{ serverVersion }}<template v-if="serverHash && serverHash !== buildHash"> +{{ serverHash }}</template></template>
      </p>
      <div class="flex items-center justify-center gap-4 text-sm">
        <NuxtLink
          to="/about"
          class="font-medium text-tada-600 dark:text-tada-400 hover:underline hover:text-tada-700 dark:hover:text-tada-300 transition-colors"
        >
          📖 About Ta-Da!
        </NuxtLink>
        <span class="text-stone-300 dark:text-stone-600">·</span>
        <a
          href="https://github.com/InfantLab/tada"
          target="_blank"
          class="text-stone-600 dark:text-stone-400 hover:underline hover:text-stone-700 dark:hover:text-stone-300 transition-colors"
        >
          GitHub
        </a>
      </div>
    </div>
  </div>
</template>
