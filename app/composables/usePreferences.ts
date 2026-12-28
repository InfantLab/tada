/**
 * User Preferences Composable
 * Manages user customisation settings including hidden categories, custom emojis, etc.
 */

import type { UserPreferences } from "~/server/db/schema";
import {
  CATEGORY_DEFAULTS,
  getSubcategoriesForCategory,
  type SubcategoryDefinition,
} from "~/utils/categoryDefaults";

export interface CustomCategory {
  slug: string;
  label: string;
  emoji: string;
  subcategories: Array<{ slug: string; label: string; emoji: string }>;
  createdAt: string;
}

export interface PreferencesState {
  hiddenCategories: string[];
  hiddenEntryTypes: string[];
  customEmojis: Record<string, string>;
  customEntryTypes: Array<{ name: string; emoji: string }>;
  tallyPresets: Array<{
    name: string;
    category?: string;
    subcategory?: string;
    emoji?: string;
  }>;
  customCategories: CustomCategory[];
}

const preferences = ref<PreferencesState>({
  hiddenCategories: [],
  hiddenEntryTypes: [],
  customEmojis: {},
  customEntryTypes: [],
  tallyPresets: [],
  customCategories: [],
});

const isLoaded = ref(false);
const isLoading = ref(false);

export const usePreferences = () => {
  /**
   * Load preferences from API
   */
  const loadPreferences = async () => {
    if (isLoading.value) return;

    isLoading.value = true;
    try {
      const data = await $fetch<UserPreferences | null>("/api/preferences");
      if (data) {
        preferences.value = {
          hiddenCategories: data.hiddenCategories || [],
          hiddenEntryTypes: data.hiddenEntryTypes || [],
          customEmojis: data.customEmojis || {},
          customEntryTypes: data.customEntryTypes || [],
          tallyPresets: data.tallyPresets || [],
          customCategories: data.customCategories || [],
        };
      }
      isLoaded.value = true;
    } catch {
      // If no preferences exist yet, use defaults
      isLoaded.value = true;
    } finally {
      isLoading.value = false;
    }
  };

  /**
   * Save preferences to API
   */
  const savePreferences = async (updates: Partial<PreferencesState>) => {
    try {
      const data = await $fetch<UserPreferences>("/api/preferences", {
        method: "PUT",
        body: updates,
      });

      // Update local state with response
      preferences.value = {
        hiddenCategories: data.hiddenCategories || [],
        hiddenEntryTypes: data.hiddenEntryTypes || [],
        customEmojis: data.customEmojis || {},
        customEntryTypes: data.customEntryTypes || [],
        tallyPresets: data.tallyPresets || [],
        customCategories: data.customCategories || [],
      };

      return true;
    } catch {
      return false;
    }
  };

  /**
   * Check if a category is visible (not hidden)
   */
  const isCategoryVisible = (category: string) => {
    return !preferences.value.hiddenCategories.includes(category);
  };

  /**
   * Check if an entry type is visible (not hidden)
   */
  const isEntryTypeVisible = (entryType: string) => {
    return !preferences.value.hiddenEntryTypes.includes(entryType);
  };

  /**
   * Get custom emoji for a category/subcategory, or return null
   */
  const getCustomEmoji = (key: string): string | null => {
    return preferences.value.customEmojis[key] || null;
  };

  /**
   * Set custom emoji for a category/subcategory
   */
  const setCustomEmoji = async (key: string, emoji: string) => {
    const customEmojis = { ...preferences.value.customEmojis, [key]: emoji };
    return savePreferences({ customEmojis });
  };

  /**
   * Hide a category
   */
  const hideCategory = async (category: string) => {
    if (preferences.value.hiddenCategories.includes(category)) return true;
    const hiddenCategories = [...preferences.value.hiddenCategories, category];
    return savePreferences({ hiddenCategories });
  };

  /**
   * Show (unhide) a category
   */
  const showCategory = async (category: string) => {
    const hiddenCategories = preferences.value.hiddenCategories.filter(
      (c) => c !== category,
    );
    return savePreferences({ hiddenCategories });
  };

  /**
   * Hide an entry type from journal add page
   */
  const hideEntryType = async (entryType: string) => {
    if (preferences.value.hiddenEntryTypes.includes(entryType)) return true;
    const hiddenEntryTypes = [...preferences.value.hiddenEntryTypes, entryType];
    return savePreferences({ hiddenEntryTypes });
  };

  /**
   * Show (unhide) an entry type
   */
  const showEntryType = async (entryType: string) => {
    const hiddenEntryTypes = preferences.value.hiddenEntryTypes.filter(
      (t) => t !== entryType,
    );
    return savePreferences({ hiddenEntryTypes });
  };

  /**
   * Add a custom entry type
   */
  const addCustomEntryType = async (name: string, emoji: string) => {
    const customEntryTypes = [
      ...preferences.value.customEntryTypes,
      { name, emoji },
    ];
    return savePreferences({ customEntryTypes });
  };

  /**
   * Remove a custom entry type
   */
  const removeCustomEntryType = async (name: string) => {
    const customEntryTypes = preferences.value.customEntryTypes.filter(
      (t) => t.name !== name,
    );
    return savePreferences({ customEntryTypes });
  };

  /**
   * Get all visible categories (filter out hidden ones)
   */
  const getVisibleCategories = (allCategories: string[]) => {
    return allCategories.filter(isCategoryVisible);
  };

  /**
   * Get all visible entry types (built-in + custom, minus hidden)
   */
  const getVisibleEntryTypes = (
    builtInTypes: Array<{ name: string; emoji: string }>,
  ) => {
    const filtered = builtInTypes.filter((t) => isEntryTypeVisible(t.name));
    return [...filtered, ...preferences.value.customEntryTypes];
  };

  // Subcategory suggestions cache
  const subcategorySuggestions = ref<Record<string, string[]>>({});
  const isLoadingSubcategories = ref(false);

  /**
   * Load subcategory suggestions from API
   */
  const loadSubcategorySuggestions = async () => {
    if (isLoadingSubcategories.value) return;

    isLoadingSubcategories.value = true;
    try {
      const data = await $fetch<Record<string, string[]>>("/api/subcategories");
      subcategorySuggestions.value = data;
    } catch {
      // Fail silently - suggestions are optional
    } finally {
      isLoadingSubcategories.value = false;
    }
  };

  /**
   * Get subcategory suggestions for a category
   */
  const getSubcategorySuggestions = (category: string): string[] => {
    return subcategorySuggestions.value[category] || [];
  };

  /**
   * Add a new subcategory suggestion (client-side only, for immediate UI update)
   */
  const addSubcategorySuggestion = (category: string, subcategory: string) => {
    if (!subcategorySuggestions.value[category]) {
      subcategorySuggestions.value[category] = [];
    }
    if (!subcategorySuggestions.value[category].includes(subcategory)) {
      subcategorySuggestions.value[category].push(subcategory);
    }
  };

  /**
   * Built-in subcategories merged with any user-added subcategories persisted
   * inside preferences.customCategories for that category slug.
   */
  const getMergedSubcategories = (categorySlug: string): SubcategoryDefinition[] => {
    const builtIn = getSubcategoriesForCategory(categorySlug);
    const customEntry = preferences.value.customCategories.find(
      (c) => c.slug === categorySlug,
    );
    const extras = customEntry?.subcategories ?? [];
    if (extras.length === 0) return builtIn;

    const seen = new Set(builtIn.map((s) => s.slug));
    const merged = [...builtIn];
    for (const sub of extras) {
      if (!seen.has(sub.slug)) {
        seen.add(sub.slug);
        merged.push(sub);
      }
    }
    return merged;
  };

  /**
   * Add a new subcategory (type) to a built-in or custom category, persisted
   * in user_preferences.custom_categories (zero schema change).
   */
  const addCustomSubcategory = async (
    categorySlug: string,
    label: string,
    emoji: string,
  ): Promise<SubcategoryDefinition | null> => {
    const trimmed = label.trim();
    if (!trimmed) return null;
    const slug = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    if (!slug) return null;

    const existing = getMergedSubcategories(categorySlug).find(
      (s) => s.slug === slug,
    );
    if (existing) return existing;

    const newSub: SubcategoryDefinition = {
      slug,
      label: trimmed,
      emoji: emoji || "✨",
    };

    const customCats = preferences.value.customCategories.map((c) => ({
      ...c,
      subcategories: [...(c.subcategories || [])],
    }));
    const idx = customCats.findIndex((c) => c.slug === categorySlug);
    if (idx !== -1) {
      customCats[idx]!.subcategories.push(newSub);
    } else {
      const catDef = CATEGORY_DEFAULTS[categorySlug];
      customCats.push({
        slug: categorySlug,
        label: catDef?.label ?? categorySlug,
        emoji: catDef?.emoji ?? "✨",
        subcategories: [newSub],
        createdAt: new Date().toISOString(),
      });
    }

    const ok = await savePreferences({ customCategories: customCats });
    return ok ? newSub : null;
  };

  /**
   * Remove user-added subcategories from a category. A built-in category's
   * entry disappears once nothing custom is left in it.
   */
  const removeCustomSubcategories = async (
    categorySlug: string,
    shouldRemove: (slug: string) => boolean,
  ): Promise<boolean> => {
    const isBuiltIn = categorySlug in CATEGORY_DEFAULTS;
    const customCategories = preferences.value.customCategories
      .map((c) =>
        c.slug === categorySlug
          ? {
              ...c,
              subcategories: (c.subcategories || []).filter(
                (s) => !shouldRemove(s.slug),
              ),
            }
          : { ...c, subcategories: [...(c.subcategories || [])] },
      )
      .filter(
        (c) =>
          !(isBuiltIn && c.slug === categorySlug && c.subcategories.length === 0),
      );
    return savePreferences({ customCategories });
  };

  // Default tally presets when user has none
  const DEFAULT_TALLY_PRESETS: Array<{
    name: string;
    category?: string;
    emoji?: string;
  }> = [
    { name: "Press-ups", category: "movement", emoji: "💪" },
    { name: "Squats", category: "movement", emoji: "🦵" },
    { name: "Pull-ups", category: "movement", emoji: "💪" },
    { name: "Kettlebells", category: "movement", emoji: "🏋️" },
  ];

  /**
   * Get tally presets (user's or defaults)
   */
  const getTallyPresets = () => {
    const userPresets = preferences.value.tallyPresets;
    return userPresets.length > 0 ? userPresets : DEFAULT_TALLY_PRESETS;
  };

  /**
   * Save tally presets
   */
  const saveTallyPresets = async (
    presets: Array<{
      name: string;
      category?: string;
      subcategory?: string;
      emoji?: string;
    }>,
  ) => {
    return savePreferences({ tallyPresets: presets });
  };

  /**
   * Add a tally preset
   */
  const addTallyPreset = async (preset: {
    name: string;
    category?: string;
    subcategory?: string;
    emoji?: string;
  }) => {
    // Get current presets (or defaults if empty)
    const current = getTallyPresets();
    // Avoid duplicates
    if (current.some((p) => p.name === preset.name)) return true;
    const tallyPresets = [...current, preset];
    return savePreferences({ tallyPresets });
  };

  /**
   * Remove a tally preset
   */
  const removeTallyPreset = async (name: string) => {
    const tallyPresets = getTallyPresets().filter((p) => p.name !== name);
    return savePreferences({ tallyPresets });
  };

  return {
    preferences: readonly(preferences),
    isLoaded: readonly(isLoaded),
    isLoading: readonly(isLoading),
    loadPreferences,
    savePreferences,
    isCategoryVisible,
    isEntryTypeVisible,
    getCustomEmoji,
    setCustomEmoji,
    hideCategory,
    showCategory,
    hideEntryType,
    showEntryType,
    addCustomEntryType,
    removeCustomEntryType,
    getVisibleCategories,
    getVisibleEntryTypes,
    // Subcategory suggestions & custom subcategories
    subcategorySuggestions: readonly(subcategorySuggestions),
    loadSubcategorySuggestions,
    getSubcategorySuggestions,
    addSubcategorySuggestion,
    getMergedSubcategories,
    addCustomSubcategory,
    removeCustomSubcategories,
    // Tally presets
    getTallyPresets,
    saveTallyPresets,
    addTallyPreset,
    removeTallyPreset,
  };
};
