<script setup lang="ts">
/**
 * AttachmentGallery — Display media attachments for an entry.
 *
 * Supports three display modes:
 *   - default grid (Entry detail/edit page)
 *   - `compact` (tighter 4-column grid)
 *   - `strip` (horizontal thumbnail strip for Timeline, Moments, Tally, Ta-Da! cards)
 *
 * Clicking any photo opens a full-screen lightbox with keyboard navigation.
 */

import type { Attachment } from "~/server/db/schema";

const props = withDefaults(
  defineProps<{
    /** Entry ID to optionally auto-fetch attachments for */
    entryId?: string;
    /** Pre-loaded attachments (preferred when parent batch-loads) */
    attachments?: Attachment[];
    /** Show in compact grid mode */
    compact?: boolean;
    /** Show as a compact horizontal photo strip for feed/list cards */
    strip?: boolean;
    /** Allow adding/removing attachments (edit mode) */
    editable?: boolean;
    /** Show uploading spinner on Add tile */
    uploading?: boolean;
  }>(),
  {
    entryId: undefined,
    attachments: undefined,
    compact: false,
    strip: false,
    editable: false,
    uploading: false,
  },
);

const emit = defineEmits<{
  /** Emitted when user wants to add attachment */
  add: [];
  /** Emitted when attachment is removed */
  remove: [attachmentId: string];
}>();

const { getAttachmentUrl, fetchAttachmentsForEntry } = useAttachments();

const fetchedAttachments = ref<Attachment[]>([]);

watch(
  () => props.entryId,
  async (id) => {
    if (id && props.attachments === undefined) {
      fetchedAttachments.value = await fetchAttachmentsForEntry(id);
    }
  },
  { immediate: true },
);

const displayAttachments = computed<Attachment[]>(() => {
  if (props.attachments !== undefined) {
    return props.attachments;
  }
  return fetchedAttachments.value;
});

// Lightbox state
const lightboxOpen = ref(false);
const lightboxIndex = ref(0);

function isImage(attachment: Attachment): boolean {
  return attachment.mimeType.startsWith("image/");
}

function isVideo(attachment: Attachment): boolean {
  return attachment.mimeType.startsWith("video/");
}

function isAudio(attachment: Attachment): boolean {
  return attachment.mimeType.startsWith("audio/");
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const currentAttachment = computed(() => {
  return displayAttachments.value[lightboxIndex.value] || null;
});

function openLightbox(index: number) {
  lightboxIndex.value = index;
  lightboxOpen.value = true;
}

function closeLightbox() {
  lightboxOpen.value = false;
}

function nextImage() {
  if (lightboxIndex.value < displayAttachments.value.length - 1) {
    lightboxIndex.value++;
  }
}

function prevImage() {
  if (lightboxIndex.value > 0) {
    lightboxIndex.value--;
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (!lightboxOpen.value) return;
  if (e.key === "Escape") closeLightbox();
  if (e.key === "ArrowRight") nextImage();
  if (e.key === "ArrowLeft") prevImage();
}

onMounted(() => {
  window.addEventListener("keydown", handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <div
    v-if="displayAttachments.length > 0 || editable"
    class="attachment-gallery"
    @click.stop
  >
    <!-- Strip layout (for feed/list cards) -->
    <div
      v-if="strip"
      class="flex flex-wrap gap-1.5"
    >
      <button
        v-for="(attachment, index) in displayAttachments"
        :key="attachment.id"
        type="button"
        class="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700/80 group focus:outline-none focus:ring-2 focus:ring-tada-500 shrink-0 shadow-xs"
        @click.stop="openLightbox(index)"
      >
        <img
          v-if="isImage(attachment)"
          :src="getAttachmentUrl(attachment.id, { thumb: true })"
          :alt="attachment.filename"
          loading="lazy"
          class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
        >
        <div
          v-else
          class="w-full h-full flex items-center justify-center text-2xl"
        >
          {{ isVideo(attachment) ? "▶️" : isAudio(attachment) ? "🎵" : "📎" }}
        </div>
      </button>
    </div>

    <!-- Grid layout (Entry detail / edit page) -->
    <div
      v-else
      class="grid gap-2.5"
      :class="compact ? 'grid-cols-4' : 'grid-cols-3 sm:grid-cols-4'"
    >
      <div
        v-for="(attachment, index) in displayAttachments"
        :key="attachment.id"
        class="relative aspect-square rounded-xl overflow-hidden bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700/80 group"
      >
        <button
          type="button"
          class="w-full h-full block focus:outline-none focus:ring-2 focus:ring-tada-500"
          @click="openLightbox(index)"
        >
          <img
            v-if="isImage(attachment)"
            :src="getAttachmentUrl(attachment.id, { thumb: true })"
            :alt="attachment.filename"
            loading="lazy"
            class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
          >
          <div
            v-else-if="isVideo(attachment)"
            class="w-full h-full bg-gradient-to-br from-indigo-100 to-purple-100 dark:from-indigo-900/30 dark:to-purple-900/30 flex items-center justify-center"
          >
            <span class="text-3xl">▶️</span>
          </div>
          <div
            v-else-if="isAudio(attachment)"
            class="w-full h-full bg-gradient-to-br from-green-100 to-teal-100 dark:from-green-900/30 dark:to-teal-900/30 flex items-center justify-center"
          >
            <span class="text-3xl">🎵</span>
          </div>

          <!-- Hover overlay -->
          <div
            class="absolute inset-0 bg-black/0 group-hover:bg-black/15 transition-colors"
          />
        </button>

        <!-- Remove button (edit mode) -->
        <button
          v-if="editable"
          type="button"
          class="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-stone-900/80 hover:bg-red-600 text-white [@media(hover:hover)]:opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-xs font-bold shadow"
          title="Remove photo"
          @click.stop="emit('remove', attachment.id)"
        >
          ✕
        </button>

        <!-- Processing / error overlays -->
        <div
          v-if="attachment.status === 'processing'"
          class="absolute inset-0 bg-black/50 flex items-center justify-center"
        >
          <div
            class="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin"
          />
        </div>
        <div
          v-if="attachment.status === 'failed'"
          class="absolute inset-0 bg-red-500/20 flex items-center justify-center"
        >
          <span class="text-2xl">⚠️</span>
        </div>
      </div>

      <!-- Add photo tile (edit mode) -->
      <button
        v-if="editable"
        type="button"
        :disabled="uploading"
        class="aspect-square rounded-xl border-2 border-dashed border-stone-300 dark:border-stone-600 flex flex-col items-center justify-center gap-1 text-stone-500 dark:text-stone-400 hover:border-tada-400 hover:text-tada-600 dark:hover:text-tada-300 hover:bg-tada-50/40 dark:hover:bg-tada-900/15 transition-colors disabled:opacity-50"
        @click="emit('add')"
      >
        <span
          v-if="uploading"
          class="w-5 h-5 border-2 border-tada-500 border-t-transparent rounded-full animate-spin"
        />
        <span v-else class="text-2xl leading-none">📷</span>
        <span class="text-xs font-medium">
          {{ uploading ? "Saving…" : "Add photo" }}
        </span>
      </button>
    </div>

    <!-- Full-screen Lightbox -->
    <Teleport to="body">
      <div
        v-if="lightboxOpen && displayAttachments.length > 0"
        class="fixed inset-0 z-50 bg-black/92 backdrop-blur-xs flex items-center justify-center p-4"
        @click.self="closeLightbox"
      >
        <!-- Close -->
        <button
          type="button"
          class="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors z-10"
          aria-label="Close lightbox"
          @click="closeLightbox"
        >
          <svg
            class="w-6 h-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>

        <!-- Prev -->
        <button
          v-if="lightboxIndex > 0"
          type="button"
          class="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors z-10"
          aria-label="Previous photo"
          @click="prevImage"
        >
          <svg
            class="w-6 h-6"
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
        </button>

        <!-- Next -->
        <button
          v-if="lightboxIndex < displayAttachments.length - 1"
          type="button"
          class="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors z-10"
          aria-label="Next photo"
          @click="nextImage"
        >
          <svg
            class="w-6 h-6"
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
        </button>

        <!-- Photo content -->
        <div
          v-if="currentAttachment"
          class="max-w-5xl max-h-[88vh] flex flex-col items-center"
        >
          <img
            v-if="isImage(currentAttachment)"
            :src="getAttachmentUrl(currentAttachment.id)"
            :alt="currentAttachment.filename"
            class="max-w-full max-h-[78vh] rounded-xl object-contain shadow-2xl"
          >
          <div
            v-else
            class="px-10 py-12 rounded-xl bg-stone-800 text-center text-white/70"
          >
            <span class="text-5xl block mb-3">
              {{ isVideo(currentAttachment) ? "🎬" : "🎵" }}
            </span>
            <p class="text-sm">{{ currentAttachment.filename }}</p>
          </div>

          <div class="mt-3 text-center text-white/70 text-xs flex items-center gap-3">
            <span>{{ currentAttachment.filename }}</span>
            <span v-if="currentAttachment.width && currentAttachment.height">
              {{ currentAttachment.width }} × {{ currentAttachment.height }}
            </span>
            <span>{{ formatFileSize(currentAttachment.sizeBytes) }}</span>
            <span v-if="displayAttachments.length > 1" class="text-white/50">
              {{ lightboxIndex + 1 }} / {{ displayAttachments.length }}
            </span>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
