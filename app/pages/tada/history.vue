<script setup lang="ts">
// Ta-Da! history page - view all accomplishments
import type { Attachment, Entry } from "~/server/db/schema";
import { getEntryDisplayProps } from "~/utils/categoryDefaults";
import {
  formatEntryTimestamp,
  groupEntriesByTimeBucket,
} from "~/utils/timePassage";

const { error: showError } = useToast();
const { fetchAttachmentsByEntryIds } = useAttachments();

definePageMeta({
  layout: "default",
});

const router = useRouter();

// Fetch Ta-Da! entries from API
const entries = ref<Entry[]>([]);
const attachmentsByEntry = ref<Record<string, Attachment[]>>({});
const isLoading = ref(true);
const error = ref<string | null>(null);

// Emoji picker state
const showEmojiPicker = ref(false);
const emojiPickerEntry = ref<Entry | null>(null);
const isUpdating = ref(false);

// Navigate to entry only if no text was selected
function handleEntryClick(entry: Entry, event: MouseEvent) {
  const selection = window.getSelection();
  if (selection && selection.toString().trim().length > 0) {
    return;
  }
  if ((event.target as HTMLElement).closest("a, button")) {
    return;
  }
  router.push(`/entry/${entry.id}`);
}

onMounted(async () => {
  try {
    // Fetch only Ta-Da! type entries
    const data = await $fetch<{
      entries: Entry[];
      nextCursor: string | null;
      hasMore: boolean;
    }>("/api/entries");
    entries.value = data.entries.filter((e) => e.type === "tada");
    attachmentsByEntry.value = await fetchAttachmentsByEntryIds(
      entries.value.map((e) => e.id),
    );
  } catch (err: unknown) {
    console.error("Failed to fetch Ta-Da! entries:", err);
    error.value = err instanceof Error ? err.message : "Failed to load entries";
  } finally {
    isLoading.value = false;
  }
});

const groupedTadas = computed(() => groupEntriesByTimeBucket(entries.value));

function formatDate(dateStr: string): string {
  return formatEntryTimestamp(new Date(dateStr));
}

// Get display properties for an entry
function getDisplayProps(entry: Entry) {
  return getEntryDisplayProps({
    emoji: entry.emoji,
    category: entry.category,
    subcategory: entry.subcategory,
  });
}

// Show emoji picker for an entry
function openEmojiPicker(entry: Entry, event: Event) {
  event.preventDefault();
  event.stopPropagation();
  emojiPickerEntry.value = entry;
  showEmojiPicker.value = true;
}

// Update entry emoji
async function updateEmoji(emoji: string) {
  if (!emojiPickerEntry.value) return;

  const entry = emojiPickerEntry.value;
  isUpdating.value = true;

  try {
    await $fetch<unknown>(`/api/entries/${entry.id}`, {
      method: "PATCH",
      body: { emoji },
    });

    // Update local state
    entry.emoji = emoji;
  } catch (err: unknown) {
    console.error("Failed to update emoji:", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    showError(`Failed to update emoji: ${message}`);
  } finally {
    isUpdating.value = false;
    emojiPickerEntry.value = null;
  }
}
</script>

<template>
  <div>
    <!-- Notice: Main page now shows recent ta-das -->
    <div
      class="mb-4 rounded-lg border border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-900/20 p-4"
    >
      <div class="flex items-start gap-3">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-5 w-5 text-blue-500 dark:text-blue-400 flex-shrink-0 mt-0.5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
        <div class="flex-1">
          <h3
            class="text-sm font-semibold text-blue-900 dark:text-blue-100 mb-1"
          >
            💡 Tip: Your recent ta-das are now on the main page!
          </h3>
          <p class="text-sm text-blue-700 dark:text-blue-300">
            The
            <NuxtLink
              to="/tada"
              class="underline hover:text-blue-900 dark:hover:text-blue-100"
            >
              main Ta-da page
            </NuxtLink>
            now shows your recent accomplishments right below the add form. This
            page shows your complete history.
          </p>
        </div>
      </div>
    </div>

    <!-- Page header with Ta-Da! logotype -->
    <div class="flex items-center justify-between mb-6">
      <div class="flex items-center gap-4">
        <NuxtLink
          to="/tada"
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
        <div>
          <h1 class="text-2xl font-bold text-stone-800 dark:text-stone-100">
            Your Accomplishments
          </h1>
          <p class="text-sm text-stone-500 dark:text-stone-400">
            Everything you've achieved
          </p>
        </div>
      </div>

      <!-- Add Ta-Da! button -->
      <NuxtLink
        to="/tada"
        class="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg font-medium transition-colors shadow-sm"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M12 4v16m8-8H4"
          />
        </svg>
        <span class="hidden sm:inline">New Ta-Da!</span>
        <span class="sm:hidden">⚡</span>
      </NuxtLink>
    </div>

    <!-- Loading state -->
    <div v-if="isLoading" class="flex items-center justify-center py-12">
      <div
        class="animate-spin rounded-full h-8 w-8 border-2 border-amber-500 border-t-transparent"
      />
    </div>

    <!-- Empty state with positive reinforcement -->
    <div v-else-if="entries.length === 0" class="text-center py-12">
      <div class="text-6xl mb-4">⚡</div>
      <h2 class="text-xl font-semibold text-stone-700 dark:text-stone-200 mb-2">
        Ready to celebrate?
      </h2>
      <p class="text-stone-500 dark:text-stone-400 max-w-md mx-auto mb-6">
        Every accomplishment deserves recognition. Big or small, personal or
        professional — capture your wins here and build a record of what you've
        achieved.
      </p>
      <NuxtLink
        to="/tada"
        class="inline-flex items-center justify-center gap-2 px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-lg font-medium transition-colors shadow-md"
      >
        ⚡ Add your first Ta-Da!
      </NuxtLink>
    </div>

    <!-- Entries list -->
    <div v-else class="space-y-4">
      <!-- Success counter -->
      <div
        class="bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-900/20 dark:to-yellow-900/20 rounded-xl p-4 border border-amber-200 dark:border-amber-800"
      >
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm text-amber-700 dark:text-amber-300 font-medium">
              Total Accomplishments
            </p>
            <p class="text-3xl font-bold text-amber-600 dark:text-amber-400">
              {{ entries.length }}
            </p>
          </div>
          <div class="text-5xl">⚡</div>
        </div>
      </div>

      <!-- Ta-Da! entries grouped with clear time-passage chapters & gap dividers -->
      <div
        v-for="group in groupedTadas"
        :key="group.key"
        class="space-y-2.5"
      >
        <div
          v-if="group.gapBefore"
          class="flex items-center gap-3 py-2"
          aria-hidden="true"
        >
          <span class="flex-1 border-t border-dashed border-text-light-muted/30 dark:border-text-dark-muted/30" />
          <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-pearl-mist dark:bg-cosmic-void/80 text-text-light-muted dark:text-text-dark-muted border border-text-light-muted/20 dark:border-text-dark-muted/20">
            ⏳ {{ group.gapBefore }}
          </span>
          <span class="flex-1 border-t border-dashed border-text-light-muted/30 dark:border-text-dark-muted/30" />
        </div>

        <div class="flex items-center justify-between px-1">
          <span
            class="text-xs font-bold uppercase tracking-wider"
            :class="
              group.tier === 'today'
                ? 'text-gold-light dark:text-gold-dark'
                : group.tier === 'recent'
                  ? 'text-lotus-teal'
                  : 'text-text-light-muted dark:text-text-dark-muted'
            "
          >
            {{ group.label }}
          </span>
          <span
            v-if="group.subLabel"
            class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-pearl-mist/80 dark:bg-cosmic-void/70 text-text-light-muted dark:text-text-dark-muted"
          >
            {{ group.subLabel }}
          </span>
        </div>

        <div
          v-for="entry in group.entries"
          :key="entry.id"
          class="rounded-xl p-4 shadow-sm border transition-all hover:shadow-md cursor-pointer"
          :class="
            group.tier === 'archive'
              ? 'bg-white/65 dark:bg-cosmic-indigo/55 border-text-light-muted/10 dark:border-text-dark-muted/15 opacity-85 hover:opacity-100 hover:border-gold-light/40'
              : 'bg-white/90 dark:bg-cosmic-indigo/85 border-text-light-muted/15 dark:border-text-dark-muted/20 hover:border-amber-300 dark:hover:border-amber-600'
          "
          @click="handleEntryClick(entry, $event)"
        >
          <div class="flex items-start gap-3">
            <!-- Entry emoji with amber highlight (clickable) -->
            <button
              class="flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center text-2xl hover:scale-110 transition-transform cursor-pointer bg-amber-100 dark:bg-amber-900/30"
              :style="{
                color: getDisplayProps(entry).color,
              }"
              title="Change emoji"
              @click="openEmojiPicker(entry, $event)"
            >
              {{ getDisplayProps(entry).emoji }}
            </button>

            <!-- Content -->
            <div class="flex-1 min-w-0">
              <div class="flex items-center justify-between gap-2 mb-1">
                <h3
                  class="font-semibold text-text-light-primary dark:text-text-dark-primary truncate"
                >
                  {{ entry.name }}
                </h3>
                <span
                  class="text-xs text-text-light-muted dark:text-text-dark-muted whitespace-nowrap"
                >
                  {{ formatDate(entry.timestamp) }}
                </span>
              </div>
              <p
                v-if="entry.notes"
                class="text-sm text-text-light-secondary dark:text-text-dark-secondary line-clamp-2"
              >
                {{ entry.notes }}
              </p>

              <AttachmentGallery
                v-if="attachmentsByEntry[entry.id]?.length"
                :attachments="attachmentsByEntry[entry.id]"
                strip
                class="mt-2.5"
              />

              <!-- Subcategory badge -->
              <div v-if="entry.subcategory" class="mt-2">
                <span
                  class="text-xs px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
                >
                  {{ entry.subcategory }}
                </span>
              </div>
            </div>

            <!-- Arrow -->
            <svg
              xmlns="http://www.w3.org/2000/svg"
              class="h-5 w-5 text-text-light-muted dark:text-text-dark-muted flex-shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M9 5l7 7-7 7"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>

    <!-- Emoji Picker Component -->
    <EmojiPicker
      v-model="showEmojiPicker"
      :entry-name="emojiPickerEntry?.name"
      @select="updateEmoji"
    />
  </div>
</template>
