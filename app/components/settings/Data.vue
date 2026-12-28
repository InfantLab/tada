<script setup lang="ts">
/** Your data: export, import, delete */
import { Capacitor } from "@capacitor/core";
import { getExporter } from "~/registry/exporters";
import { CATEGORY_DEFAULTS, getCategoryEmoji } from "~/utils/categoryDefaults";
import { fetchAllEntries, type EntriesPage } from "~/utils/fetchAllEntries";

const { success: showSuccess, error: showError } = useToast();
const { getCustomEmoji, loadPreferences } = usePreferences();
const appVersion = useRuntimeConfig().public.appVersion as string;

// The Android WebView can't save a file the page generates, so the app points
// to the website rather than offering a button that does nothing.
const isNativeApp = Capacitor.isNativePlatform();

const isExporting = ref(false);
const exportProgress = ref("");

onMounted(loadPreferences);

async function exportData() {
  isExporting.value = true;
  exportProgress.value = "";
  try {
    const entries = await fetchAllEntries<Record<string, unknown>>(
      (params) =>
        $fetch<EntriesPage<Record<string, unknown>>>("/api/entries", { params }),
      (loaded, total) => {
        exportProgress.value = total ? `${loaded} of ${total}` : String(loaded);
      },
    );

    const exporter = getExporter("json");
    if (!exporter) throw new Error("JSON exporter is not available");
    const blob = await exporter.export(entries, { version: appVersion });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tada-export-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showSuccess(`Exported ${entries.length} entries`);
  } catch (error: unknown) {
    console.error("Export failed:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    showError(`Export failed: ${message}`);
  } finally {
    isExporting.value = false;
  }
}

// Delete Category Data modal
const showDeleteCategoryModal = ref(false);
const selectedDeleteCategory = ref<string | null>(null);
const deleteCategoryCount = ref(0);
const isDeletingCategory = ref(false);
const deletedCategoryEntries = ref<unknown[]>([]); // For undo support
const isCounting = ref(false);
const allCategories = Object.keys(CATEGORY_DEFAULTS);

// Delete Category Data functions
async function openDeleteCategoryModal() {
  showDeleteCategoryModal.value = true;
  selectedDeleteCategory.value = null;
  deleteCategoryCount.value = 0;
}

async function selectDeleteCategory(category: string) {
  selectedDeleteCategory.value = category;
  deleteCategoryCount.value = 0;
  isCounting.value = true;
  // Fetch count of entries in this category
  try {
    const data = await $fetch<{ totalCount?: number }>(
      "/api/entries",
      {
        params: { limit: 1, category, includeTotal: 1 },
      },
    );
    deleteCategoryCount.value = data.totalCount ?? 0;
  } catch (error) {
    console.error("Failed to count entries:", error);
    showError("Couldn't count the entries");
  } finally {
    isCounting.value = false;
  }
}

async function confirmDeleteCategory() {
  if (!selectedDeleteCategory.value || deleteCategoryCount.value === 0) return;

  isDeletingCategory.value = true;
  try {
    // Call bulk delete API
    const result = await $fetch<{
      success: boolean;
      deletedCount: number;
      entries: unknown[];
    }>("/api/entries/bulk", {
      method: "DELETE",
      body: {
        category: selectedDeleteCategory.value,
      },
    });

    if (result.success) {
      // Store for undo
      deletedCategoryEntries.value = result.entries;
      const count = result.deletedCount;
      const category = selectedDeleteCategory.value;

      showSuccess(`Deleted ${count} ${category} entries`, {
        duration: 15000,
        action: {
          label: "Undo",
          onClick: async () => {
            await restoreDeletedCategoryEntries();
          },
        },
      });

      showDeleteCategoryModal.value = false;
      selectedDeleteCategory.value = null;
      deleteCategoryCount.value = 0;
    }
  } catch (error) {
    console.error("Failed to delete entries:", error);
    showError("Failed to delete entries");
  } finally {
    isDeletingCategory.value = false;
  }
}

async function restoreDeletedCategoryEntries() {
  if (deletedCategoryEntries.value.length === 0) return;

  try {
    // Get IDs from deleted entries
    const ids = deletedCategoryEntries.value.map(
      (e: unknown) => (e as { id: string }).id,
    );

    await $fetch<unknown>("/api/entries/bulk", {
      method: "POST",
      body: { ids },
    });

    showSuccess(`Restored ${ids.length} entries`);
    deletedCategoryEntries.value = [];
  } catch (error) {
    console.error("Failed to restore entries:", error);
    showError("Failed to restore entries");
  }
}

function cancelDeleteCategory() {
  showDeleteCategoryModal.value = false;
  selectedDeleteCategory.value = null;
  deleteCategoryCount.value = 0;
}
</script>

<template>
  <div class="divide-y divide-stone-200 dark:divide-stone-700">
    <div v-if="isNativeApp" class="p-4">
      <p class="text-sm font-medium text-stone-700 dark:text-stone-300">📦 Export your entries</p>
      <p class="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
        The app can't save files yet. Open
        <a href="https://tada.living/settings#section-data" target="_blank" class="underline text-tada-600 dark:text-tada-400">tada.living</a>
        in your browser, log in, and export from Settings there.
      </p>
    </div>
    <button
      v-else
      :disabled="isExporting"
      class="w-full p-4 text-left hover:bg-stone-50 dark:hover:bg-stone-700/50 transition-colors disabled:opacity-50"
      @click="exportData"
    >
      <span class="block text-sm font-medium text-stone-700 dark:text-stone-300">
        📦 {{ isExporting ? `Exporting ${exportProgress}…` : "Export your entries" }}
      </span>
      <span class="text-xs text-stone-500 dark:text-stone-400">
        Every entry, in one JSON file. Photos aren't included.
      </span>
    </button>

    <NuxtLink
      to="/import"
      class="block p-4 hover:bg-stone-50 dark:hover:bg-stone-700/50 transition-colors"
    >
      <span class="block text-sm font-medium text-stone-700 dark:text-stone-300">📥 Import</span>
      <span class="text-xs text-stone-500 dark:text-stone-400">
        From CSV files (Insight Timer and others)
      </span>
    </NuxtLink>

    <button
      class="w-full p-4 text-left hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
      @click="openDeleteCategoryModal"
    >
      <span class="block text-sm font-medium text-red-600 dark:text-red-400">🗑️ Delete a category's entries</span>
      <span class="text-xs text-stone-500 dark:text-stone-400">
        Remove everything filed under one category
      </span>
    </button>

    <NuxtLink
      to="/account"
      class="block p-4 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
    >
      <span class="block text-sm font-medium text-red-600 dark:text-red-400">Delete your account</span>
      <span class="text-xs text-stone-500 dark:text-stone-400">
        On the account page, with everything in it
      </span>
    </NuxtLink>

    <!-- Delete Category Data Modal -->
    <Teleport to="body">
      <div
        v-if="showDeleteCategoryModal"
        class="fixed inset-0 z-50 flex items-center justify-center p-4"
      >
        <!-- Backdrop -->
        <div
          class="absolute inset-0 bg-black/50"
          @click="cancelDeleteCategory"
        />

        <!-- Modal -->
        <div
          class="relative bg-white dark:bg-stone-800 rounded-2xl shadow-xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto"
        >
          <h3 class="text-lg font-bold text-stone-800 dark:text-stone-100 mb-4">
            Delete Category Data
          </h3>

          <!-- Category selection -->
          <div v-if="!selectedDeleteCategory" class="space-y-2">
            <p class="text-sm text-stone-600 dark:text-stone-400 mb-4">
              Select a category to delete all its entries:
            </p>
            <div class="space-y-2 max-h-64 overflow-y-auto">
              <button
                v-for="cat in allCategories"
                :key="cat"
                class="w-full p-3 flex items-center gap-3 rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-700/50 transition-colors text-left"
                @click="selectDeleteCategory(cat)"
              >
                <span class="text-xl">{{
                  getCustomEmoji(cat) || getCategoryEmoji(cat)
                }}</span>
                <span
                  class="font-medium text-stone-800 dark:text-stone-100 capitalize"
                >
                  {{ cat }}
                </span>
              </button>
            </div>
            <button
              class="mt-4 w-full py-2 px-4 bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300 font-medium rounded-lg hover:opacity-90 transition-colors"
              @click="cancelDeleteCategory"
            >
              Cancel
            </button>
          </div>

          <!-- Confirmation -->
          <div v-else>
            <div class="mb-6 text-center">
              <span class="text-4xl block mb-2">
                {{
                  getCustomEmoji(selectedDeleteCategory) ||
                  getCategoryEmoji(selectedDeleteCategory)
                }}
              </span>
              <p class="text-stone-600 dark:text-stone-400">
                You are about to delete
              </p>
              <p class="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">
                {{ isCounting ? "…" : deleteCategoryCount }} {{ deleteCategoryCount === 1 ? "entry" : "entries" }}
              </p>
              <p class="text-stone-600 dark:text-stone-400 mt-1">
                from
                <span class="font-semibold capitalize">{{
                  selectedDeleteCategory
                }}</span>
              </p>
            </div>

            <p
              class="text-sm text-stone-500 dark:text-stone-400 mb-4 text-center"
            >
              This action can be undone within 15 seconds.
            </p>

            <div class="flex gap-3">
              <button
                class="flex-1 py-2 px-4 bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300 font-medium rounded-lg hover:opacity-90 transition-colors"
                @click="cancelDeleteCategory"
              >
                Cancel
              </button>
              <button
                :disabled="isDeletingCategory || deleteCategoryCount === 0"
                class="flex-1 py-2 px-4 bg-red-600 text-white font-medium rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                @click="confirmDeleteCategory"
              >
                {{ isDeletingCategory ? "Deleting..." : "Delete" }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
