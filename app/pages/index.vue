<script setup lang="ts">
// Timeline (Home) page — rolling 7-day glance (Cloud & 7 Stacked Strips),
// top-4 actionable rhythms deck, single-button filter sheet, and timeline feed.
// Shows landing page for unauthenticated users.

import { isNetworkError } from "~/utils/networkError";
import { LAST_AUTHENTICATED_KEY } from "~/utils/authState";
import { CATEGORY_DEFAULTS } from "~/utils/categoryDefaults";
import type { ActivitySelection } from "~/components/home/RollingWeekGlance.vue";
import type { TimelineZoomLevel } from "~/components/home/TimelineFilterSheet.vue";

definePageMeta({
  layout: "default",
  auth: false, // Allow public access - we handle auth check manually
});

// Check authentication status
const isAuthenticated = ref(false);
const isCheckingAuth = ref(true);

onMounted(async () => {
  try {
    const response = await $fetch<{
      user: { id: string; username: string } | null;
    }>("/api/auth/session");
    isAuthenticated.value = !!response.user;
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LAST_AUTHENTICATED_KEY, String(isAuthenticated.value));
    }
  } catch (err) {
    // A network error (offline) doesn't mean the user logged out — trust
    // the last confirmed auth state instead of showing the landing page.
    const lastKnown =
      typeof localStorage !== "undefined"
        ? localStorage.getItem(LAST_AUTHENTICATED_KEY)
        : null;
    isAuthenticated.value = isNetworkError(err) && lastKnown === "true";
  } finally {
    isCheckingAuth.value = false;
  }
});

// Zoom & filter state
const zoomLevel = ref<TimelineZoomLevel>("day");
const selectedYear = ref<string>("");
const selectedMonth = ref<string>("");
const selectedWeek = ref<string>("");

const searchQuery = ref("");
const selectedCategory = ref("");
const selectedSubcategory = ref("");
const selectedActivityLabel = ref("");
const selectedActivityEmoji = ref("");
const selectedDay = ref<string | null>(null); // YYYY-MM-DD from Cloud or 7-Strips
const selectedTimeRange = ref("all");
const showFilterSheet = ref(false);

// Debounced search to avoid too many API calls
const debouncedSearch = ref("");
let searchTimeout: ReturnType<typeof setTimeout> | null = null;

watch(searchQuery, (value) => {
  if (searchTimeout) clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    debouncedSearch.value = value;
  }, 300);
});

// Parse search query for date expressions (e.g. "march 2024", "march 4, 2024")
const searchDateRange = computed(() => parseDateSearch(debouncedSearch.value));
const isDateSearch = computed(() => !!searchDateRange.value);
const textSearch = computed(() => (isDateSearch.value ? "" : debouncedSearch.value));

// Human-readable label for detected date range
const dateSearchLabel = computed(() => {
  const r = searchDateRange.value;
  if (!r) return "";
  const fromDate = new Date(r.from + "T12:00:00");
  const toDate = new Date(r.to + "T12:00:00");
  if (r.from === r.to) {
    return fromDate.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }
  if (
    r.from.endsWith("-01") &&
    fromDate.getMonth() === toDate.getMonth() &&
    fromDate.getFullYear() === toDate.getFullYear()
  ) {
    return fromDate.toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
    });
  }
  if (r.from.endsWith("-01-01") && r.to.endsWith("-12-31")) {
    return String(fromDate.getFullYear());
  }
  return (
    fromDate.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }) +
    " – " +
    toDate.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
  );
});

// Handlers from RollingWeekGlance (Cloud or 7 Stacked Strips)
function handleSelectDay(dateStr: string | null) {
  selectedDay.value = dateStr;
  selectedMonth.value = "";
  selectedWeek.value = "";
  if (dateStr) {
    zoomLevel.value = "day";
  }
}

function handleSelectActivity(activity: ActivitySelection | null) {
  if (!activity) {
    selectedCategory.value = "";
    selectedSubcategory.value = "";
    selectedActivityLabel.value = "";
    selectedActivityEmoji.value = "";
    return;
  }
  selectedCategory.value = activity.category;
  selectedSubcategory.value = activity.subcategory;
  selectedActivityLabel.value = activity.label;
  selectedActivityEmoji.value = activity.emoji;
}

function handleSheetCategoryChange(cat: string) {
  selectedCategory.value = cat;
  selectedSubcategory.value = "";
  selectedActivityLabel.value = "";
  selectedActivityEmoji.value = "";
}

// Zoom navigation handlers
function handleZoomToYear(year: string) {
  selectedYear.value = year;
  zoomLevel.value = "month";
}

function handleZoomToMonth(month: string) {
  selectedMonth.value = month;
  selectedDay.value = null;
  selectedTimeRange.value = "custom";
  zoomLevel.value = "day";
}

function handleZoomToWeek(week: string) {
  selectedWeek.value = week;
  selectedDay.value = null;
  selectedTimeRange.value = "custom";
  zoomLevel.value = "day";
}

function handleBackFromMonth() {
  selectedYear.value = "";
  zoomLevel.value = "year";
}

// Compute date range from selected single day, month, or ISO week
const customDateRange = computed(() => {
  if (selectedDay.value) {
    const start = new Date(`${selectedDay.value}T00:00:00`);
    const end = new Date(`${selectedDay.value}T23:59:59.999`);
    return {
      from: start.toISOString(),
      to: end.toISOString(),
    };
  }

  if (selectedMonth.value) {
    const [year, month] = selectedMonth.value.split("-");
    if (year && month) {
      const startDate = `${year}-${month}-01`;
      const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
      const endDate = `${year}-${month}-${String(lastDay).padStart(2, "0")}`;
      return { from: startDate, to: endDate };
    }
  }

  if (selectedWeek.value) {
    const match = selectedWeek.value.match(/^(\d{4})-W(\d{2})$/);
    if (match) {
      const year = parseInt(match[1] ?? "");
      const week = parseInt(match[2] ?? "");
      const jan4 = new Date(year, 0, 4);
      const dayOfWeek = jan4.getDay() || 7;
      const startOfYear = new Date(jan4);
      startOfYear.setDate(jan4.getDate() - dayOfWeek + 1);
      const startOfWeek = new Date(startOfYear);
      startOfWeek.setDate(startOfYear.getDate() + (week - 1) * 7);
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 6);

      return {
        from: startOfWeek.toISOString().split("T")[0],
        to: endOfWeek.toISOString().split("T")[0],
      };
    }
  }

  return { from: undefined, to: undefined };
});

// Unified active filter summary for the chip bar & header dot
const activeFilterSummary = computed(() => {
  const parts: string[] = [];

  if (selectedActivityLabel.value) {
    parts.push(`${selectedActivityEmoji.value} ${selectedActivityLabel.value}`.trim());
  } else if (selectedCategory.value) {
    const cat = CATEGORY_DEFAULTS[selectedCategory.value];
    parts.push(cat ? `${cat.emoji} ${cat.label}` : selectedCategory.value);
  }

  if (selectedDay.value) {
    const d = new Date(`${selectedDay.value}T12:00:00`);
    parts.push(
      d.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
      }),
    );
  } else if (isDateSearch.value && dateSearchLabel.value) {
    parts.push(dateSearchLabel.value);
  } else if (selectedMonth.value) {
    parts.push(
      new Date(`${selectedMonth.value}-01T12:00:00`).toLocaleDateString("en-GB", {
        month: "long",
        year: "numeric",
      }),
    );
  } else if (selectedWeek.value) {
    const match = selectedWeek.value.match(/^(\d{4})-W(\d{2})$/);
    if (match) {
      parts.push(`Week ${parseInt(match[2] ?? "0")}, ${match[1]}`);
    }
  }

  if (textSearch.value.trim()) {
    parts.push(`“${textSearch.value.trim()}”`);
  }

  if (zoomLevel.value !== "day") {
    parts.push(`${zoomLevel.value[0]?.toUpperCase()}${zoomLevel.value.slice(1)} view`);
  }

  return parts.join(" · ");
});

const hasActiveFilters = computed(() => activeFilterSummary.value.length > 0);

function clearAllFilters() {
  selectedDay.value = null;
  selectedMonth.value = "";
  selectedWeek.value = "";
  selectedYear.value = "";
  selectedCategory.value = "";
  selectedSubcategory.value = "";
  selectedActivityLabel.value = "";
  selectedActivityEmoji.value = "";
  searchQuery.value = "";
  debouncedSearch.value = "";
  selectedTimeRange.value = "all";
  zoomLevel.value = "day";
}

// Reset drilled-down ranges when zoom level changes
watch(zoomLevel, (newLevel) => {
  if (newLevel === "year") {
    selectedYear.value = "";
    selectedMonth.value = "";
    selectedWeek.value = "";
    selectedDay.value = null;
  } else if (newLevel === "month" && !selectedYear.value) {
    selectedMonth.value = "";
    selectedDay.value = null;
  } else if (newLevel === "week") {
    selectedWeek.value = "";
    selectedDay.value = null;
  }
});
</script>

<template>
  <!-- Loading state while checking auth -->
  <div
    v-if="isCheckingAuth"
    class="flex items-center justify-center min-h-[50vh]"
  >
    <div class="animate-pulse text-4xl">✨</div>
  </div>

  <!-- Landing page for unauthenticated users -->
  <LandingPage v-else-if="!isAuthenticated" />

  <!-- Home / Timeline for authenticated users -->
  <div v-else class="space-y-3.5 sm:space-y-4">
    <!-- Self-gating extras (unchanged rules) -->
    <OurmojiMorningBanner />
    <OnboardingGettingStartedCard />

    <!-- Compact top utility row: date line + single Search & Filter button -->
    <div class="flex items-center justify-between gap-2 px-0.5">
      <div class="text-xs font-medium text-text-light-muted dark:text-text-dark-muted">
        {{
          new Date().toLocaleDateString("en-GB", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })
        }}
      </div>

      <button
        type="button"
        class="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-cosmic-indigo/90 border border-text-light-muted/15 dark:border-text-dark-muted/20 text-xs font-semibold text-text-light-secondary dark:text-text-dark-secondary hover:border-gold-light dark:hover:border-gold-dark transition-colors"
        aria-label="Search and filter timeline"
        @click="showFilterSheet = true"
      >
        <svg
          class="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span>Filter</span>
        <span
          v-if="hasActiveFilters"
          class="w-2 h-2 rounded-full bg-gold-light dark:bg-gold-dark"
          aria-label="Filters active"
        />
      </button>
    </div>

    <!-- Rolling 7-day glance: live-toggleable Tidepool Cloud & 7 Stacked Strips -->
    <HomeRollingWeekGlance
      :selected-day="selectedDay"
      :selected-category="selectedCategory"
      :selected-subcategory="selectedSubcategory"
      @select-day="handleSelectDay"
      @select-activity="handleSelectActivity"
    />

    <!-- Top-4 actionable rhythms horizontal deck -->
    <HomeRhythmDeck />

    <!-- Active filter chip (only shown when filtering or zoomed out) -->
    <div
      v-if="hasActiveFilters"
      class="flex items-center justify-between gap-2 px-1"
    >
      <span class="text-xs text-text-light-muted dark:text-text-dark-muted">
        Showing
      </span>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-gold-highlight/40 dark:bg-gold-dark/20 text-text-light-primary dark:text-text-dark-primary border border-gold-light/40 dark:border-gold-dark/40 hover:opacity-90 transition-opacity"
        @click="clearAllFilters"
      >
        <span>{{ activeFilterSummary }}</span>
        <span aria-hidden="true">×</span>
      </button>
    </div>

    <!-- Content based on zoom level (Timeline with interactive daily strips!) -->
    <Transition
      mode="out-in"
      enter-active-class="transition-all duration-200 ease-out"
      enter-from-class="opacity-0 translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition-all duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-2"
    >
      <YearView
        v-if="zoomLevel === 'year'"
        :key="'year'"
        :category="selectedCategory"
        @zoom-to-year="handleZoomToYear"
      />

      <MonthView
        v-else-if="zoomLevel === 'month'"
        :key="'month-' + selectedYear"
        :year="selectedYear"
        :category="selectedCategory"
        @zoom-to-month="handleZoomToMonth"
        @back="handleBackFromMonth"
      />

      <WeekView
        v-else-if="zoomLevel === 'week'"
        :key="'week'"
        :category="selectedCategory"
        @zoom-to-week="handleZoomToWeek"
      />

      <VirtualTimeline
        v-else
        :key="'day-' + (selectedDay || '') + '-' + selectedMonth + '-' + selectedWeek"
        :category="selectedCategory"
        :subcategory="selectedSubcategory"
        :time-range="
          isDateSearch || selectedDay || selectedMonth || selectedWeek
            ? 'custom'
            : selectedTimeRange
        "
        :search="textSearch"
        :from-date="isDateSearch ? searchDateRange?.from : customDateRange.from"
        :to-date="isDateSearch ? searchDateRange?.to : customDateRange.to"
      />
    </Transition>

    <!-- Single-button Search / Zoom / Category bottom sheet -->
    <HomeTimelineFilterSheet
      v-model:open="showFilterSheet"
      v-model:search="searchQuery"
      v-model:zoom-level="zoomLevel"
      :category="selectedCategory"
      :has-active-filters="hasActiveFilters"
      @update:category="handleSheetCategoryChange"
      @clear="clearAllFilters"
    />
  </div>
</template>
