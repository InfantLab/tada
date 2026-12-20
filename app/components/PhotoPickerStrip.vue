<script setup lang="ts">
/**
 * PhotoPickerStrip — joyful, zero-friction photo picker for Moments, Tally,
 * Ta-Da!, and Entry editing.
 *
 * Keeps a clean list of queued File objects with instant local preview
 * thumbnails, works with both camera capture and photo library on mobile
 * and desktop, and cleans up Object URLs automatically.
 */

export interface PendingPhoto {
  id: string;
  file: File;
  previewUrl: string;
}

const props = withDefaults(
  defineProps<{
    modelValue: PendingPhoto[];
    maxPhotos?: number;
    compact?: boolean;
    disabled?: boolean;
    label?: string;
  }>(),
  {
    maxPhotos: 4,
    compact: false,
    disabled: false,
    label: "Add photo",
  },
);

const emit = defineEmits<{
  "update:modelValue": [photos: PendingPhoto[]];
}>();

const toast = useToast();
const fileInput = ref<HTMLInputElement | null>(null);
const isDragging = ref(false);

const remainingSlots = computed(() =>
  Math.max(0, props.maxPhotos - props.modelValue.length),
);

function openPicker() {
  if (props.disabled || remainingSlots.value <= 0) return;
  fileInput.value?.click();
}

function addFiles(rawFiles: FileList | File[] | null) {
  if (!rawFiles || rawFiles.length === 0) return;
  const incoming = Array.from(rawFiles).filter((f) =>
    f.type.startsWith("image/"),
  );
  if (incoming.length === 0) {
    toast.info("Please choose an image file (JPEG, PNG, WebP, or GIF)");
    return;
  }

  const allowed = incoming.slice(0, remainingSlots.value);
  if (incoming.length > allowed.length) {
    toast.info(`Up to ${props.maxPhotos} photos per entry`);
  }

  const added: PendingPhoto[] = allowed.map((file) => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    file,
    previewUrl: URL.createObjectURL(file),
  }));

  emit("update:modelValue", [...props.modelValue, ...added]);
}

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  addFiles(input.files);
  // Reset input so selecting the same file again still triggers change
  input.value = "";
}

function handleDrop(event: DragEvent) {
  isDragging.value = false;
  if (props.disabled) return;
  addFiles(event.dataTransfer?.files ?? null);
}

function removePhoto(id: string) {
  const target = props.modelValue.find((p) => p.id === id);
  if (target) {
    URL.revokeObjectURL(target.previewUrl);
  }
  emit(
    "update:modelValue",
    props.modelValue.filter((p) => p.id !== id),
  );
}

onUnmounted(() => {
  for (const photo of props.modelValue) {
    URL.revokeObjectURL(photo.previewUrl);
  }
});
</script>

<template>
  <div
    class="photo-picker-strip"
    @dragover.prevent="isDragging = true"
    @dragleave.prevent="isDragging = false"
    @drop.prevent="handleDrop"
  >
    <input
      ref="fileInput"
      type="file"
      accept="image/*"
      multiple
      class="hidden"
      :disabled="disabled"
      @change="handleFileChange"
    >

    <!-- Thumbnails + Add button row -->
    <div
      class="flex flex-wrap items-center gap-2 rounded-xl transition-colors"
      :class="[
        isDragging
          ? 'ring-2 ring-tada-400 bg-tada-50/40 dark:bg-tada-900/20 p-1.5'
          : '',
      ]"
    >
      <!-- Queued photo previews -->
      <div
        v-for="photo in modelValue"
        :key="photo.id"
        class="relative group rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 shrink-0 shadow-xs"
        :class="compact ? 'w-14 h-14' : 'w-20 h-20'"
      >
        <img
          :src="photo.previewUrl"
          :alt="photo.file.name"
          class="w-full h-full object-cover"
        >
        <button
          type="button"
          class="absolute top-1 right-1 w-5 h-5 rounded-full bg-stone-900/75 hover:bg-red-600 text-white text-[11px] font-bold flex items-center justify-center shadow transition-colors"
          title="Remove photo"
          @click="removePhoto(photo.id)"
        >
          ✕
        </button>
      </div>

      <!-- Add photo button -->
      <button
        v-if="remainingSlots > 0"
        type="button"
        :disabled="disabled"
        class="inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed transition-all disabled:opacity-50"
        :class="[
          modelValue.length > 0
            ? compact
              ? 'w-14 h-14 flex-col text-[10px]'
              : 'w-20 h-20 flex-col text-xs'
            : compact
              ? 'px-3 py-1.5 text-xs'
              : 'px-3.5 py-2 text-sm',
          'border-stone-300 dark:border-stone-600 bg-stone-50/80 dark:bg-stone-800/50 text-stone-600 dark:text-stone-300 hover:border-tada-400 hover:text-tada-600 dark:hover:text-tada-300 hover:bg-tada-50/40 dark:hover:bg-tada-900/20',
        ]"
        @click="openPicker"
      >
        <span :class="modelValue.length > 0 ? 'text-xl leading-none' : 'text-base leading-none'">
          📷
        </span>
        <span class="font-medium">
          {{ modelValue.length > 0 ? "More" : label }}
        </span>
      </button>
    </div>
  </div>
</template>
