<script setup lang="ts">
/** Link to the categories page, and saved session presets */
import { describeSession } from "~/utils/presetSummary";

const { success: showSuccess, error: showError } = useToast();

// Timer Presets
interface TimerPreset {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  durationSeconds: number | null;
  bellConfig: {
    startBell?: string;
    endBell?: string;
    intervalBells?: Array<{ minutes: number; sound: string; repeats?: number }>;
  } | null;
  backgroundAudio: string | null;
  isDefault: boolean;
  createdAt: string;
}

const presets = ref<TimerPreset[]>([]);
const isLoadingPresets = ref(false);
const isDeletingPreset = ref<string | null>(null);
const editingPreset = ref<TimerPreset | null>(null);
const editPresetName = ref("");

// Fetch timer presets
async function fetchPresets() {
  isLoadingPresets.value = true;
  try {
    const data = await $fetch<TimerPreset[]>("/api/presets");
    presets.value = data;
  } catch (error) {
    console.error("Failed to fetch presets:", error);
    showError("Failed to load timer presets");
  } finally {
    isLoadingPresets.value = false;
  }
}

// Delete a preset
async function deletePreset(preset: TimerPreset) {
  if (!confirm(`Delete preset "${preset.name}"?`)) {
    return;
  }

  isDeletingPreset.value = preset.id;
  try {
    await $fetch<unknown>(`/api/presets/${preset.id}`, { method: "DELETE" });
    presets.value = presets.value.filter((p) => p.id !== preset.id);
    showSuccess(`Deleted "${preset.name}"`);
  } catch (error) {
    console.error("Failed to delete preset:", error);
    showError("Failed to delete preset");
  } finally {
    isDeletingPreset.value = null;
  }
}

// Start editing a preset
function startEditPreset(preset: TimerPreset) {
  editingPreset.value = preset;
  editPresetName.value = preset.name;
}

// Cancel editing
function cancelEditPreset() {
  editingPreset.value = null;
  editPresetName.value = "";
}

// Save edited preset
async function saveEditPreset() {
  if (!editingPreset.value || !editPresetName.value.trim()) {
    return;
  }

  try {
    await $fetch<unknown>(`/api/presets/${editingPreset.value.id}`, {
      method: "PUT",
      body: { name: editPresetName.value.trim() },
    });

    // Update local state
    const index = presets.value.findIndex(
      (p) => p.id === editingPreset.value?.id,
    );
    const existingPreset = presets.value[index];
    if (index !== -1 && existingPreset) {
      presets.value[index] = {
        ...existingPreset,
        name: editPresetName.value.trim(),
      };
    }

    showSuccess("Preset updated");
    cancelEditPreset();
  } catch (error) {
    console.error("Failed to update preset:", error);
    showError("Failed to update preset");
  }
}

function getPresetSummary(preset: TimerPreset): string {
  return describeSession(
    preset.bellConfig?.intervalBells ?? [],
    preset.durationSeconds,
  );
}

onMounted(fetchPresets);
</script>

<template>
  <div class="divide-y divide-stone-200 dark:divide-stone-700">
    <NuxtLink
      to="/categories"
      class="w-full p-4 flex items-center gap-3 hover:bg-stone-50 dark:hover:bg-stone-700/50 transition-colors"
    >
      <span class="flex-1">
        <span class="block text-sm font-medium text-stone-700 dark:text-stone-300">Categories</span>
        <span class="text-xs text-stone-500 dark:text-stone-400">
          Change emojis, hide what you don't use, add your own
        </span>
      </span>
      <span class="text-stone-400" aria-hidden="true">›</span>
    </NuxtLink>

    <div>
      <h3 class="px-4 pt-4 text-sm font-medium text-stone-700 dark:text-stone-300">
        Session presets
      </h3>
      <!-- Loading state -->
      <div v-if="isLoadingPresets" class="p-4 text-center">
        <span class="text-sm text-stone-500 dark:text-stone-400"
          >Loading presets...</span
        >
      </div>

      <!-- Empty state -->
      <div v-else-if="presets.length === 0" class="p-6 text-center">
        <span class="text-3xl mb-2 block">⏱️</span>
        <p class="text-sm text-stone-600 dark:text-stone-400">
          No saved presets yet
        </p>
        <p class="text-xs text-stone-500 dark:text-stone-500 mt-1">
          Save one from the Sessions page
        </p>
      </div>

      <!-- Preset list -->
      <div v-else class="divide-y divide-stone-200 dark:divide-stone-700">
        <div v-for="preset in presets" :key="preset.id" class="p-4">
          <!-- Edit mode -->
          <div v-if="editingPreset?.id === preset.id" class="space-y-3">
            <input
              v-model="editPresetName"
              type="text"
              class="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-700 text-stone-800 dark:text-stone-100 text-sm focus:outline-none focus:ring-2 focus:ring-tada-500"
              placeholder="Preset name"
              @keyup.enter="saveEditPreset"
              @keyup.escape="cancelEditPreset"
            />
            <div class="flex gap-2">
              <button
                class="flex-1 py-2 px-3 bg-tada-600 text-stone-900 text-sm font-medium rounded-lg hover:opacity-90"
                @click="saveEditPreset"
              >
                Save
              </button>
              <button
                class="flex-1 py-2 px-3 bg-stone-200 dark:bg-stone-600 text-stone-700 dark:text-stone-200 text-sm font-medium rounded-lg hover:opacity-90"
                @click="cancelEditPreset"
              >
                Cancel
              </button>
            </div>
          </div>

          <!-- Display mode -->
          <div v-else class="flex items-center justify-between">
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2">
                <span
                  class="font-medium text-stone-800 dark:text-stone-100 truncate"
                >
                  {{ preset.name }}
                </span>
                <span
                  v-if="preset.isDefault"
                  class="text-xs px-1.5 py-0.5 bg-tada-100 dark:bg-tada-900/30 text-tada-700 dark:text-tada-300 rounded"
                >
                  Default
                </span>
              </div>
              <p
                class="text-sm text-stone-500 dark:text-stone-400 mt-0.5"
              >
                {{ preset.category }} / {{ preset.subcategory }} ·
                {{ getPresetSummary(preset) }}
              </p>
            </div>
            <div class="flex items-center gap-1 ml-2">
              <button
                class="p-2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-300 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-700"
                title="Edit preset"
                @click="startEditPreset(preset)"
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
                    d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                  />
                </svg>
              </button>
              <button
                :disabled="isDeletingPreset === preset.id"
                class="p-2 text-stone-400 hover:text-red-500 dark:hover:text-red-400 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-700 disabled:opacity-50"
                title="Delete preset"
                @click="deletePreset(preset)"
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
                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
