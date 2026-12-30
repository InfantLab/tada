import { sqliteTable, text, integer, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

// ============================================================================
// Users
// ============================================================================

export const users = sqliteTable("users", {
  id: text("id").primaryKey(), // UUID
  username: text("username").notNull().unique(),
  email: text("email").unique(), // Optional for self-hosted, required for cloud
  emailVerified: integer("email_verified", { mode: "boolean" }).default(false),
  passwordHash: text("password_hash"), // Null if no password set (open access)
  timezone: text("timezone").notNull().default("UTC"),

  // Cloud subscription fields (v0.4.0+)
  subscriptionTier: text("subscription_tier").default("free"), // 'free' | 'premium'
  subscriptionStatus: text("subscription_status").default("active"), // 'active' | 'past_due' | 'cancelled' | 'expired'
  stripeCustomerId: text("stripe_customer_id"), // Stripe customer ID for billing
  subscriptionExpiresAt: text("subscription_expires_at"), // ISO 8601 - when subscription period ends

  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

// ============================================================================
// Sessions
// ============================================================================

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
});

// ============================================================================
// Sign-in providers - accounts linked to an outside login (Google)
// ============================================================================

export const oauthAccounts = sqliteTable(
  "oauth_accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(), // "google"
    providerUserId: text("provider_user_id").notNull(), // Google's "sub": permanent, unlike an email
    email: text("email"), // Shown in Settings; never used to find the account
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex("oauth_accounts_provider_user_unique").on(
      table.provider,
      table.providerUserId,
    ),
    uniqueIndex("oauth_accounts_user_provider_unique").on(
      table.userId,
      table.provider,
    ),
  ],
);

// Proven Google sign-ins waiting for the person to create or connect an account
export const oauthPending = sqliteTable("oauth_pending", {
  tokenHash: text("token_hash").primaryKey(), // SHA-256 of the cookie value
  provider: text("provider").notNull(),
  providerUserId: text("provider_user_id").notNull(),
  email: text("email"),
  emailTrusted: integer("email_trusted", { mode: "boolean" })
    .notNull()
    .default(false),
  name: text("name"),
  expiresAt: integer("expires_at").notNull(), // Unix seconds
});

// ============================================================================
// Password Reset Tokens - For email-based password recovery
// ============================================================================

export const passwordResetTokens = sqliteTable("password_reset_tokens", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(), // SHA-256 hash of the token
  expiresAt: text("expires_at").notNull(), // ISO 8601 - 6 hours from creation
  usedAt: text("used_at"), // When token was used (null if unused)
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

// ============================================================================
// Email Verification Tokens - For cloud mode email verification (v0.4.0+)
// ============================================================================

export const emailVerificationTokens = sqliteTable(
  "email_verification_tokens",
  {
    id: text("id").primaryKey(), // UUID
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(), // SHA-256 hash of the token
    expiresAt: text("expires_at").notNull(), // ISO 8601 - 24 hours from creation
    usedAt: text("used_at"), // When token was used (null if unused)
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
);

// ============================================================================
// Subscription Events - Audit trail for billing activities (v0.4.0+)
// ============================================================================

export const subscriptionEvents = sqliteTable("subscription_events", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(), // 'created', 'renewed', 'upgraded', 'cancelled', 'expired', 'payment_failed', 'payment_succeeded'
  stripeEventId: text("stripe_event_id"), // Stripe event ID for deduplication
  data: text("data", { mode: "json" }).$type<Record<string, unknown>>(), // Event details
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

// ============================================================================
// Auth Events - Audit trail for authentication activities
// ============================================================================

export const authEvents = sqliteTable("auth_events", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }), // Nullable for failed attempts
  eventType: text("event_type").notNull(), // login, logout, password_change, password_reset_request, password_reset_complete, login_failed
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  metadata: text("metadata", { mode: "json" }).$type<Record<string, unknown>>(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

// ============================================================================
// Entries - The unified activity/event model
// ============================================================================

export const entries = sqliteTable("entries", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  // Type and identity
  type: text("type").notNull(), // 'timed', 'tally', 'moment', 'tada', etc.
  name: text("name").notNull(), // 'meditation', 'push-ups', 'dream', etc.

  // Category hierarchy (see design/ontology.md)
  category: text("category"), // 'mindfulness', 'work', 'creative', etc.
  subcategory: text("subcategory"), // 'sitting', 'work', 'piano', etc.
  emoji: text("emoji"), // Per-entry override (nullable)

  // =========================================================================
  // TIMELINE POSITION - Single source of truth
  // =========================================================================
  // `timestamp` is THE canonical field for timeline ordering.
  // - For timed activities: when the session STARTED
  // - For instant events: when it happened
  // - For imports: the original date/time from source data
  // NEVER use createdAt/updatedAt for timeline ordering.
  // =========================================================================
  timestamp: text("timestamp").notNull(), // ISO 8601 - THE timeline position
  durationSeconds: integer("duration_seconds"), // Duration in seconds (optional)
  timezone: text("timezone").notNull().default("UTC"), // Original timezone

  // Type-specific payload (JSON)
  data: text("data", { mode: "json" }).$type<Record<string, unknown>>(),

  // Metadata
  tags: text("tags", { mode: "json" }).$type<string[]>().default([]),
  notes: text("notes"),

  // Import tracking
  source: text("source").notNull().default("manual"), // 'manual', 'import', 'strava', etc.
  externalId: text("external_id"), // ID from source for deduplication

  // Sync support (audit fields - NEVER for timeline)
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  deletedAt: text("deleted_at"), // Soft delete for sync
});

// ============================================================================
// Attachments - Media files (photos, videos, audio) linked to entries
// ============================================================================

export type AttachmentStatus = "pending" | "processing" | "ready" | "failed";

export const attachments = sqliteTable("attachments", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  entryId: text("entry_id").references(() => entries.id, {
    onDelete: "cascade",
  }),

  // File metadata
  filename: text("filename").notNull(), // Original filename
  mimeType: text("mime_type").notNull(), // e.g., 'image/jpeg'
  sizeBytes: integer("size_bytes").notNull(), // Original file size

  // Storage location
  storageKey: text("storage_key").notNull(), // R2/S3 object key or local path
  thumbnailKey: text("thumbnail_key"), // Thumbnail object key (if applicable)

  // Media metadata (extracted after processing)
  width: integer("width"), // Image/video width in pixels
  height: integer("height"), // Image/video height in pixels
  durationSeconds: integer("duration_seconds"), // Audio/video duration

  // Processing status
  status: text("status").notNull().default("pending"), // AttachmentStatus
  errorMessage: text("error_message"), // If status = 'failed'

  // Timestamps
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  processedAt: text("processed_at"), // When processing completed
  deletedAt: text("deleted_at"), // Soft delete
});

// ============================================================================
// Rhythms - Definitions that aggregate entries into patterns
// ============================================================================

export const rhythms = sqliteTable("rhythms", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  name: text("name").notNull(), // "Daily Meditation"
  description: text("description"),

  // Direct matching fields (preferred, simpler than JSON matchers)
  matchType: text("match_type"), // e.g., 'timed'
  matchCategory: text("match_category"), // e.g., 'mindfulness'
  matchSubcategory: text("match_subcategory"), // e.g., 'sitting'
  matchName: text("match_name"), // e.g., 'meditation'

  // Legacy: JSON array of matchers (for complex cases)
  activityMatchers: text("activity_matchers", { mode: "json" }).$type<
    Array<{
      field: "name" | "type" | "tag" | "category";
      operator: "equals" | "contains" | "in";
      value: string | string[];
    }>
  >(),

  // Goal definition
  goalType: text("goal_type").notNull(), // 'boolean', 'duration', 'count'
  goalValue: integer("goal_value").notNull(), // e.g., 6 (minutes), 1 (completion)
  goalUnit: text("goal_unit"), // 'minutes', 'reps', etc.

  // Frequency
  frequency: text("frequency").notNull(), // 'daily', 'weekly', 'monthly'
  frequencyTarget: integer("frequency_target"), // For weekly: 3 = 3 days per week

  // Streak tracking (cached, recalculated periodically)
  currentStreak: integer("current_streak").notNull().default(0),
  longestStreak: integer("longest_streak").notNull().default(0),
  lastCompletedDate: text("last_completed_date"),

  // Graceful rhythm chains (v0.3.0+)
  // Minimum duration per day to count as "complete" (default 6 minutes)
  durationThresholdSeconds: integer("duration_threshold_seconds")
    .notNull()
    .default(360),

  // Minimum count per day for tally rhythms (e.g., 10 reps)
  countThreshold: integer("count_threshold"),

  // Completion mode: how a day is counted as "complete"
  // - 'threshold': Must meet duration or count threshold (default for timed/tally)
  // - 'session': Any entry on that day = complete, "just show up" (default for moment/tada)
  completionMode: text("completion_mode").notNull().default("threshold"),

  // Journey stage threshold type: what metric drives Beginning→Building→Becoming→Being
  // - 'hours': Total hours of practice (default for timed)
  // - 'sessions': Total number of sessions (default for moment/tada)
  // - 'count': Total reps/count accumulated (default for tally)
  journeyThresholdType: text("journey_threshold_type").notNull().default("hours"),

  // Custom journey stage thresholds (JSON, nullable)
  // When null, uses system defaults for the threshold type
  // Format: { building: number, becoming: number, being: number }
  journeyThresholds: text("journey_thresholds", { mode: "json" }).$type<{
    building: number; // threshold to move from beginning → building
    becoming: number; // threshold to move from building → becoming
    being: number; // threshold to move from becoming → being
  } | null>(),

  // Chain type configuration (v0.3.1+)
  // Determines how chains are calculated and counted
  // - 'daily': Consecutive days with min duration - counted in days
  // - 'weekly_high': 5+ days/week with min duration - counted in weeks
  // - 'weekly_low': 3+ days/week with min duration - counted in weeks
  // - 'weekly_target': Cumulative minutes/week - counted in weeks
  // - 'monthly_target': Cumulative minutes/month - counted in months
  chainType: text("chain_type").notNull().default("weekly_low"), // Default to 3+ days/week

  // For target-based chains (weekly_target, monthly_target):
  // The cumulative minutes required per period
  chainTargetMinutes: integer("chain_target_minutes"),

  // Cached chain statistics for efficient incremental updates
  // Instead of recalculating from scratch, we track enough state to update incrementally
  cachedChainStats: text("cached_chain_stats", { mode: "json" }).$type<{
    // Chain data (new v0.3.1 format with type-based chains)
    chains: Array<{
      type: string; // ChainType
      current: number; // Current chain in appropriate unit
      longest: number; // All-time best
      unit: string; // 'days' | 'weeks' | 'months'
    }>;
    // For incremental updates: track the current chain's state
    currentChain: {
      lastCompleteDate: string | null; // Last date with a complete entry (YYYY-MM-DD)
      lastPeriodKey: string | null; // Week start (YYYY-MM-DD) or month (YYYY-MM)
      thisPeriodDays: number; // Completed days in the current period so far
      thisPeriodSeconds: number; // Total seconds this period
    };
    // Aggregate totals
    totals: {
      totalSessions: number;
      totalSeconds: number;
      totalHours: number;
      firstEntryDate: string | null;
      weeksActive: number;
      monthsActive: number;
    };
    // Cache metadata
    lastCalculatedAt: string;
    lastEntryTimestamp: string | null; // For detecting if full recalc needed
  }>(),

  // Panel display preferences (JSON)
  panelPreferences: text("panel_preferences", { mode: "json" })
    .$type<{
      showYearTracker: boolean;
      showMonthCalendar: boolean;
      showChainStats: boolean;
      monthViewMode: "calendar" | "linear";
      expandedByDefault: boolean;
    }>()
    .default({
      showYearTracker: true,
      showMonthCalendar: true,
      showChainStats: true,
      monthViewMode: "calendar",
      expandedByDefault: true,
    }),

  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

// ============================================================================
// Encouragements - Library of identity-based messages for rhythm chains
// ============================================================================

export const encouragements = sqliteTable("encouragements", {
  id: text("id").primaryKey(), // UUID

  // Categorization
  stage: text("stage").notNull(), // 'beginning', 'building', 'becoming', 'being'
  context: text("context").notNull(), // 'tier_achieved', 'streak_milestone', 'general', 'mid_week_nudge'
  activityType: text("activity_type").notNull().default("general"), // 'mindfulness', 'movement', 'general'

  // The message
  message: text("message").notNull(), // "You're becoming a meditator"

  // Optional: tier-specific messages
  tierName: text("tier_name"), // 'daily', 'most_days', 'few_times', 'weekly' (null = applies to all)

  // Metadata
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),

  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

// ============================================================================
// Category Settings - User customization of category/subcategory display
// ============================================================================
// NOTE: This table provides per-row storage for complex category customization.
// For simple emoji overrides, userPreferences.customEmojis is used instead.
// This table exists for future features like per-category colors, visibility,
// or other settings that benefit from individual row storage.
//
// Emoji storage strategy:
// - Category emoji: subcategory is NULL, emoji = category's custom emoji
// - Subcategory emoji: subcategory is set, emoji = that subcategory's custom emoji
// ============================================================================

export const categorySettings = sqliteTable("category_settings", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  category: text("category").notNull(), // 'mindfulness', 'work', etc.
  subcategory: text("subcategory"), // null = category-level setting, set = subcategory-level

  emoji: text("emoji"), // Override default emoji for this category OR subcategory
  color: text("color"), // Override default color (hex) - category-level only

  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

// ============================================================================
// User Preferences - Per-user customization settings
// ============================================================================

export const userPreferences = sqliteTable("user_preferences", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),

  // Categories hidden from pickers
  hiddenCategories: text("hidden_categories", { mode: "json" })
    .$type<string[]>()
    .default([]),

  // Entry types hidden from journal add page
  hiddenEntryTypes: text("hidden_entry_types", { mode: "json" })
    .$type<string[]>()
    .default([]),

  // Custom emoji overrides for categories and subcategories
  // Key format:
  //   - Category emoji: "mindfulness" → "🪷"
  //   - Subcategory emoji: "mindfulness:sitting" → "🧘‍♂️"
  // These are user's global preferences that affect new entry emoji assignment
  customEmojis: text("custom_emojis", { mode: "json" })
    .$type<Record<string, string>>()
    .default({}),

  // User-defined entry types
  customEntryTypes: text("custom_entry_types", { mode: "json" })
    .$type<Array<{ name: string; emoji: string }>>()
    .default([]),

  // User-defined tally activity presets
  // Default: ['Press-ups', 'Squats', 'Pull-ups', 'Kettlebells']
  tallyPresets: text("tally_presets", { mode: "json" })
    .$type<
      Array<{
        name: string;
        category?: string;
        subcategory?: string;
        emoji?: string;
      }>
    >()
    .default([]),

  // User-defined custom categories (beyond the 10 defaults)
  customCategories: text("custom_categories", { mode: "json" })
    .$type<
      Array<{
        slug: string;
        label: string;
        emoji: string;
        subcategories: Array<{ slug: string; label: string; emoji: string }>;
        createdAt: string;
      }>
    >()
    .default([]),

  // Per-user feature module flags. Modules whose flag is `true` (or whose
  // key is present with truthy value) are visible/active for this user.
  // Used by the Ourmoji module (013-ourmoji-module) and any future opt-in
  // feature flags.
  enabledModules: text("enabled_modules", { mode: "json" })
    .$type<Record<string, boolean>>()
    .default({}),

  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

// ============================================================================
// Timer Presets - Saved meditation timer configurations
// ============================================================================

export const timerPresets = sqliteTable("timer_presets", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  name: text("name").notNull(), // "Morning Sit"
  durationSeconds: integer("duration_seconds"), // null = open-ended
  category: text("category").notNull(), // 'mindfulness', 'creative', etc.
  subcategory: text("subcategory").notNull(), // 'sitting', 'piano', etc.

  // Bell configuration (JSON)
  bellConfig: text("bell_config", { mode: "json" }).$type<{
    startBell?: string;
    startStrikes?: number; // 1-4, default 1
    endBell?: string;
    intervalBells?: Array<{
      minutes: number;
      sound: string; // plays when the block ends
      repeats?: number; // 0 = forever
      strikes?: number; // 1-4, default 1
      activity?: string; // subcategory slug, default the preset's own
    }>;
  }>(),

  backgroundAudio: text("background_audio"), // Audio file reference

  isDefault: integer("is_default", { mode: "boolean" }).default(false),

  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

// ============================================================================
// Import Recipes - Saved CSV column mappings for reuse
// ============================================================================

export const importRecipes = sqliteTable("import_recipes", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  name: text("name").notNull(), // "Insight Timer Import"
  description: text("description"),

  // Column mapping configuration (JSON)
  // Maps CSV column headers to entry fields
  columnMapping: text("column_mapping", { mode: "json" }).$type<{
    timestamp?: string; // CSV column name for date/time (maps to entries.timestamp)
    duration?: string; // CSV column name for duration
    name?: string;
    category?: string;
    subcategory?: string;
    notes?: string;
    tags?: string;
  }>(),

  // Transformation rules (JSON)
  transforms: text("transforms", { mode: "json" }).$type<{
    dateFormat?: string; // e.g., "MM/DD/YYYY HH:mm:ss"
    timezone?: string; // e.g., "America/New_York"
    durationFormat?: string; // e.g., "H:mm:ss"
    defaultCategory?: string;
    defaultSubcategory?: string;
    tagDelimiter?: string; // e.g., "," for comma-separated tags
  }>(),

  // Metadata
  isBuiltIn: integer("is_built_in", { mode: "boolean" }).default(false), // Insight Timer, etc.
  lastUsedAt: text("last_used_at"),
  useCount: integer("use_count").notNull().default(0),

  // Version history for rollback (stores last 3 versions)
  previousVersions: text("previous_versions", { mode: "json" })
    .$type<
      Array<{
        savedAt: string;
        columnMapping: Record<string, unknown>;
        transforms: Record<string, unknown>;
      }>
    >()
    .default([]),

  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

// ============================================================================
// Import Logs - Audit trail for data imports
// ============================================================================

export const importLogs = sqliteTable("import_logs", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  recipeId: text("recipe_id").references(() => importRecipes.id, {
    onDelete: "set null",
  }),
  recipeName: text("recipe_name").notNull(), // Snapshot at import time

  filename: text("filename").notNull(),
  source: text("source").notNull(), // 'insight-timer', 'strava', 'custom', etc.

  // Import results
  status: text("status").notNull(), // 'success', 'partial', 'failed'
  totalRows: integer("total_rows").notNull(),
  successfulRows: integer("successful_rows").notNull(),
  failedRows: integer("failed_rows").notNull(),
  skippedRows: integer("skipped_rows").notNull().default(0), // Duplicates

  // Error tracking (JSON)
  errors: text("errors", { mode: "json" })
    .$type<
      Array<{
        row: number;
        field?: string;
        message: string;
      }>
    >()
    .default([]),

  // Performance metrics
  durationMs: integer("duration_ms"),

  startedAt: text("started_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  completedAt: text("completed_at"),
});

// ============================================================================
// Entry Drafts - Partially complete entries awaiting confirmation
// ============================================================================

export const entryDrafts = sqliteTable("entry_drafts", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  // Draft content (JSON)
  input: text("input", { mode: "json" })
    .$type<Record<string, unknown>>()
    .notNull(),

  // Voice context
  parsedFrom: text("parsed_from"), // Original transcribed text
  confidence: integer("confidence"), // 0-100 (stored as int, divide by 100)

  // Timestamps
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  expiresAt: text("expires_at").notNull(), // Auto-cleanup after 24h
});

// ============================================================================
// Activity History - For autocomplete suggestions
// ============================================================================

export const activityHistory = sqliteTable("activity_history", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  // Activity info
  activityName: text("activity_name").notNull(),
  category: text("category"),
  subcategory: text("subcategory"),
  entryType: text("entry_type").notNull(), // 'timed', 'reps', etc.

  // Usage tracking
  useCount: integer("use_count").notNull().default(1),
  lastUsedAt: text("last_used_at")
    .notNull()
    .default(sql`(datetime('now'))`),

  // Soft delete
  deletedAt: text("deleted_at"),
});

// ============================================================================
// API Keys - For REST API authentication
// ============================================================================

export const apiKeys = sqliteTable("api_keys", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  // Key identification
  name: text("name").notNull(), // User-provided label: "OpenClaw Integration"
  keyHash: text("key_hash").notNull(), // bcrypt hash (cost 12) - NEVER store plaintext
  keyPrefix: text("key_prefix").notNull(), // First 16 chars for lookup: "tada_key_abc123"

  // Permissions (JSON array of strings)
  permissions: text("permissions", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]), // ['entries:read', 'rhythms:read', ...]

  // Lifecycle
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  lastUsedAt: text("last_used_at"), // Timestamp of most recent auth
  expiresAt: text("expires_at"), // Optional expiration (ISO 8601)
  revokedAt: text("revoked_at"), // When key was revoked (soft delete)
});

// ============================================================================
// Webhooks - Event notification subscriptions
// ============================================================================

export const webhooks = sqliteTable("webhooks", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  // Endpoint configuration
  url: text("url").notNull(), // HTTPS endpoint (validated)
  secret: text("secret").notNull(), // HMAC secret for signature verification
  description: text("description"), // Optional user note

  // Event subscriptions (JSON array)
  events: text("events", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]), // ['entry.created', 'streak.milestone', ...]

  // Status
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  disabledReason: text("disabled_reason"), // Auto-disabled if too many failures

  // Delivery statistics
  lastTriggeredAt: text("last_triggered_at"), // Most recent delivery attempt
  lastSuccessAt: text("last_success_at"), // Most recent successful delivery
  totalDeliveries: integer("total_deliveries").notNull().default(0),
  failedDeliveries: integer("failed_deliveries").notNull().default(0),
  consecutiveFailures: integer("consecutive_failures").notNull().default(0),

  // Timestamps
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

// ============================================================================
// Insight Cache - Cached pattern detection and analysis results
// ============================================================================

export const insightCache = sqliteTable("insight_cache", {
  id: text("id").primaryKey(), // Composite key: `${userId}:${type}:${params}`
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  // Cache key components
  type: text("type").notNull(), // 'patterns' | 'correlations' | 'summary'
  params: text("params", { mode: "json" })
    .$type<Record<string, unknown>>()
    .notNull(), // { lookback: 90, category: 'mindfulness', minConfidence: 'medium' }

  // Cached result
  data: text("data", { mode: "json" }).$type<unknown>().notNull(), // Pattern detection results, summary stats, etc.

  // Metadata
  computeTimeMs: integer("compute_time_ms"), // How long it took to compute
  entryCount: integer("entry_count"), // How many entries were analyzed

  // Lifecycle
  computedAt: text("computed_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  expiresAt: text("expires_at").notNull(), // computedAt + TTL (default 1 hour)
  hitCount: integer("hit_count").notNull().default(0), // Cache hit counter
});

// ============================================================================
// Type exports for use in application code
// ============================================================================

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;

export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type NewPasswordResetToken = typeof passwordResetTokens.$inferInsert;

export type EmailVerificationToken =
  typeof emailVerificationTokens.$inferSelect;
export type NewEmailVerificationToken =
  typeof emailVerificationTokens.$inferInsert;

export type SubscriptionEvent = typeof subscriptionEvents.$inferSelect;
export type NewSubscriptionEvent = typeof subscriptionEvents.$inferInsert;

export type AuthEvent = typeof authEvents.$inferSelect;
export type NewAuthEvent = typeof authEvents.$inferInsert;

export type Entry = typeof entries.$inferSelect;
export type NewEntry = typeof entries.$inferInsert;

export type Rhythm = typeof rhythms.$inferSelect;
export type NewRhythm = typeof rhythms.$inferInsert;

export type Encouragement = typeof encouragements.$inferSelect;
export type NewEncouragement = typeof encouragements.$inferInsert;

export type Attachment = typeof attachments.$inferSelect;
export type NewAttachment = typeof attachments.$inferInsert;

export type CategorySetting = typeof categorySettings.$inferSelect;
export type NewCategorySetting = typeof categorySettings.$inferInsert;

export type UserPreferences = typeof userPreferences.$inferSelect;
export type NewUserPreferences = typeof userPreferences.$inferInsert;

export type TimerPreset = typeof timerPresets.$inferSelect;
export type NewTimerPreset = typeof timerPresets.$inferInsert;

export type ImportRecipe = typeof importRecipes.$inferSelect;
export type NewImportRecipe = typeof importRecipes.$inferInsert;

export type ImportLog = typeof importLogs.$inferSelect;
export type NewImportLog = typeof importLogs.$inferInsert;

export type EntryDraft = typeof entryDrafts.$inferSelect;
export type NewEntryDraft = typeof entryDrafts.$inferInsert;

export type ActivityHistory = typeof activityHistory.$inferSelect;
export type NewActivityHistory = typeof activityHistory.$inferInsert;

export type ApiKey = typeof apiKeys.$inferSelect;
export type NewApiKey = typeof apiKeys.$inferInsert;

export type Webhook = typeof webhooks.$inferSelect;
export type NewWebhook = typeof webhooks.$inferInsert;

export type InsightCache = typeof insightCache.$inferSelect;
export type NewInsightCache = typeof insightCache.$inferInsert;

// ============================================================================
// Backronyms - Ta-Da! backronym variations for rotating taglines
// ============================================================================

export const backronyms = sqliteTable("backronyms", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  backronym: text("backronym").notNull(),
  slogan: text("slogan").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

export type Backronym = typeof backronyms.$inferSelect;
export type NewBackronym = typeof backronyms.$inferInsert;

// ============================================================================
// Feedback - User feedback, bug reports, and feature requests (v0.4.0+)
// ============================================================================

export const feedback = sqliteTable("feedback", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }), // Optional - anonymous feedback allowed

  // Feedback type and content
  type: text("type").notNull(), // 'bug', 'feedback', 'question'
  description: text("description").notNull(), // Main feedback content
  expectedBehavior: text("expected_behavior"), // For bug reports

  // Contact info (optional)
  email: text("email"), // For follow-up (if user provided)

  // System context (with user consent)
  systemInfo: text("system_info", { mode: "json" }).$type<{
    userAgent?: string;
    platform?: string;
    language?: string;
    screenSize?: string;
    appVersion?: string;
    timestamp?: string;
  }>(),

  // Status tracking (for cloud mode support management)
  status: text("status").notNull().default("new"), // 'new', 'reviewed', 'in_progress', 'resolved', 'closed'
  internalNotes: text("internal_notes"), // Admin notes (never shown to user)
  resolvedAt: text("resolved_at"), // When feedback was resolved

  // Timestamps
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export type Feedback = typeof feedback.$inferSelect;
export type NewFeedback = typeof feedback.$inferInsert;

// ============================================================================
// Newsletter Subscribers - Email list for blog updates (v0.4.0+)
// ============================================================================

export const newsletterSubscribers = sqliteTable("newsletter_subscribers", {
  id: text("id").primaryKey(), // UUID
  email: text("email").notNull().unique(), // Subscriber email

  // Subscription status
  status: text("status").notNull().default("active"), // 'active', 'unsubscribed'
  source: text("source").notNull().default("blog"), // Where they signed up: 'blog', 'landing', 'footer'

  // Verification (optional for future double opt-in)
  verifiedAt: text("verified_at"), // When email was verified

  // Unsubscribe tracking
  unsubscribedAt: text("unsubscribed_at"), // When they unsubscribed
  unsubscribeReason: text("unsubscribe_reason"), // Optional feedback

  // Timestamps
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export type NewsletterSubscriber = typeof newsletterSubscribers.$inferSelect;
export type NewNewsletterSubscriber = typeof newsletterSubscribers.$inferInsert;

// ============================================================================
// Sync Mappings - Per-provider external ID tracking for sync (v0.5.0+)
// ============================================================================

export const syncMappings = sqliteTable("sync_mappings", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  entryId: text("entry_id")
    .notNull()
    .references(() => entries.id, { onDelete: "cascade" }),

  provider: text("provider").notNull(), // 'obsidian', 'strava', etc.
  externalId: text("external_id").notNull(), // Path, URI, or ID in external system
  externalHash: text("external_hash"), // Hash of external content at last sync
  internalHash: text("internal_hash"), // Hash of Ta-Da! entry content at last sync

  lastSyncedAt: text("last_synced_at").notNull(), // ISO 8601
  lastSyncDirection: text("last_sync_direction"), // 'pull' | 'push'

  metadata: text("metadata", { mode: "json" }).$type<
    Record<string, unknown>
  >(), // Provider-specific extras

  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export type SyncMapping = typeof syncMappings.$inferSelect;
export type NewSyncMapping = typeof syncMappings.$inferInsert;

// ============================================================================
// Rate Limits - Persistent rate limiting state (replaces in-memory Map)
// ============================================================================

export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(), // "{identifier}:{type}"
  count: integer("count").notNull().default(0),
  windowStart: integer("window_start").notNull(), // Unix timestamp in ms
  windowEnd: integer("window_end").notNull(), // Unix timestamp in ms
});

export type RateLimit = typeof rateLimits.$inferSelect;
export type NewRateLimit = typeof rateLimits.$inferInsert;

// ============================================================================
// Weekly Rhythm Settings - Per-user opt-in state and preferences (v0.6.0+)
// ============================================================================

export const weeklyRhythmSettings = sqliteTable("weekly_rhythm_settings", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),

  celebrationEnabled: integer("celebration_enabled", { mode: "boolean" })
    .notNull()
    .default(false),
  encouragementEnabled: integer("encouragement_enabled", { mode: "boolean" })
    .notNull()
    .default(false),

  celebrationTier: text("celebration_tier")
    .notNull()
    .default("stats_only"), // 'stats_only' | 'private_ai' | 'cloud_factual' | 'cloud_creative'

  deliveryChannels: text("delivery_channels", { mode: "json" }).$type<{
    celebration: { inApp: boolean; email: boolean; push: boolean };
    encouragement: { inApp: boolean; email: boolean; push: boolean };
  }>().notNull(),

  generationSchedule: text("generation_schedule", { mode: "json" }).$type<{
    encouragementLocalTime: string; // '15:03'
    celebrationGenerateLocalTime: string; // '03:33'
    celebrationDeliverLocalTime: string; // '08:08'
  }>().notNull(),

  onboardingCompletedAt: text("onboarding_completed_at"),
  cloudPrivacyAcknowledgedAt: text("cloud_privacy_acknowledged_at"),
  privateAiUnavailableDismissedAt: text("private_ai_unavailable_dismissed_at"),

  emailUnsubscribedAt: text("email_unsubscribed_at"),
  emailUnsubscribeSource: text("email_unsubscribe_source"), // 'email_link' | 'settings' | 'bounce' | null
  consecutiveEmailFailures: integer("consecutive_email_failures")
    .notNull()
    .default(0),
  lastEmailFailureAt: text("last_email_failure_at"),

  // Pre-computed UTC due times for efficient sweep queries
  nextCelebrationDueUtc: text("next_celebration_due_utc"),
  nextEncouragementDueUtc: text("next_encouragement_due_utc"),

  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export type WeeklyRhythmSetting = typeof weeklyRhythmSettings.$inferSelect;
export type NewWeeklyRhythmSetting = typeof weeklyRhythmSettings.$inferInsert;

// ============================================================================
// Weekly Stats Snapshots - Immutable factual aggregates per user/week (v0.6.0+)
// ============================================================================

export const weeklyStatsSnapshots = sqliteTable("weekly_stats_snapshots", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  kind: text("kind").notNull(), // 'celebration' | 'encouragement'
  weekStartDate: text("week_start_date").notNull(), // local Monday, YYYY-MM-DD
  weekEndDate: text("week_end_date").notNull(), // local Sunday for celebrations
  timezone: text("timezone").notNull(),

  periodRange: text("period_range", { mode: "json" }).$type<{
    localStart: string;
    localEnd: string;
    utcStart: string;
    utcEnd: string;
  }>().notNull(),

  generalProgress: text("general_progress", { mode: "json" }).$type<{
    entryCountsByType: Record<string, number>;
    sessionDurationsByCategory: Record<string, number>;
    weekOverWeek: {
      entryCountDelta: number;
      durationDeltaSeconds: number;
      byType: Record<string, number>;
      byCategorySeconds: Record<string, number>;
    };
    personalRecordsThisMonth: Array<{
      type: string;
      label: string;
      value: number;
      unit: string;
      happenedAt: string;
    }>;
    quietWeek: boolean;
  }>().notNull(),

  rhythmWins: text("rhythm_wins", { mode: "json" }).$type<Array<{
    rhythmId: string;
    rhythmName: string;
    chainType: string;
    chainStatus: "maintained" | "extended" | "bending" | "broken" | "quiet";
    achievedTier: string;
    completedDays: number;
    totalSeconds: number;
    totalCount: number;
    allTimeMilestones: Array<{ label: string; value: number; unit: string }>;
    stretchGoal?: string;
  }>>().notNull(),

  encouragementContext: text("encouragement_context", { mode: "json" }).$type<{
    trailingFourWeekAverages: {
      totalEntries: number;
      totalDurationSeconds: number;
      byRhythmCompletedDays: Record<string, number>;
    };
    generalMomentum: "quiet" | "steady" | "ahead";
  }>(),

  generatedAt: text("generated_at").notNull(),
});

export type WeeklyStatsSnapshot = typeof weeklyStatsSnapshots.$inferSelect;
export type NewWeeklyStatsSnapshot = typeof weeklyStatsSnapshots.$inferInsert;

// ============================================================================
// System Messages - System-generated user-facing content (celebrations,
// encouragements, and future types). Renamed from weekly_messages (v0.6.1+)
// ============================================================================

export const systemMessages = sqliteTable("system_messages", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  snapshotId: text("snapshot_id")
    .notNull()
    .references(() => weeklyStatsSnapshots.id, { onDelete: "cascade" }),

  kind: text("kind").notNull(), // 'celebration' | 'encouragement'
  weekStartDate: text("week_start_date").notNull(),

  tierRequested: text("tier_requested").notNull(),
  tierApplied: text("tier_applied").notNull(),
  fallbackReason: text("fallback_reason"),

  status: text("status").notNull().default("generated"),
  // 'generated' | 'queued' | 'delivered' | 'partially_delivered' | 'failed' | 'dismissed'

  title: text("title").notNull(),
  summaryBlocks: text("summary_blocks", { mode: "json" }).$type<Array<{
    section: "general_progress" | "rhythm_wins" | "stretch_goals" | "footer";
    heading: string;
    lines: string[];
  }>>().notNull(),
  narrativeText: text("narrative_text"),
  emailSubject: text("email_subject"),
  emailHtml: text("email_html"),
  emailText: text("email_text"),

  inAppVisibleFrom: text("in_app_visible_from").notNull(),
  scheduledDeliveryAt: text("scheduled_delivery_at"),
  deliveredAt: text("delivered_at"),
  dismissedAt: text("dismissed_at"),

  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export type SystemMessage = typeof systemMessages.$inferSelect;
export type NewSystemMessage = typeof systemMessages.$inferInsert;

// ============================================================================
// System Message Deliveries - Channel-level audit trail and retry state (v0.6.1+)
// ============================================================================

export const systemMessageDeliveries = sqliteTable("system_message_deliveries", {
  id: text("id").primaryKey(), // UUID
  messageId: text("message_id")
    .notNull()
    .references(() => systemMessages.id, { onDelete: "cascade" }),

  channel: text("channel").notNull(), // 'in_app' | 'email' | 'push'
  status: text("status").notNull(), // 'queued' | 'sent' | 'failed' | 'bounced' | 'skipped'
  attemptNumber: integer("attempt_number").notNull(),

  scheduledFor: text("scheduled_for").notNull(),
  attemptedAt: text("attempted_at"),
  retryAfter: text("retry_after"),

  provider: text("provider"),
  providerMessageId: text("provider_message_id"),
  failureCode: text("failure_code"),
  failureMessage: text("failure_message"),
  rawResponse: text("raw_response", { mode: "json" }).$type<Record<string, unknown>>(),

  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export type SystemMessageDelivery = typeof systemMessageDeliveries.$inferSelect;
export type NewSystemMessageDelivery = typeof systemMessageDeliveries.$inferInsert;

// ============================================================================
// Push Subscriptions - Web Push subscription endpoints per device
// ============================================================================

export const pushSubscriptions = sqliteTable("push_subscriptions", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull().unique(), // Push service URL
  p256dh: text("p256dh").notNull(),              // Client public key (base64url)
  auth: text("auth").notNull(),                  // Auth secret (base64url)
  userAgent: text("user_agent"),                 // Informational only
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  lastUsedAt: text("last_used_at"),
  failureCount: integer("failure_count").notNull().default(0),
  disabledAt: text("disabled_at"), // Set after repeated 410 responses
});

export type PushSubscription = typeof pushSubscriptions.$inferSelect;
export type NewPushSubscription = typeof pushSubscriptions.$inferInsert;

// FCM device tokens (native Android / iOS via @capacitor/push-notifications).
// Separate from push_subscriptions (VAPID) — different protocol, different fields.
export const fcmTokens = sqliteTable("fcm_tokens", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  lastUsedAt: text("last_used_at"),
  failureCount: integer("failure_count").notNull().default(0),
  disabledAt: text("disabled_at"),
});

export type FcmToken = typeof fcmTokens.$inferSelect;
export type NewFcmToken = typeof fcmTokens.$inferInsert;

// ============================================================================
// Ourmoji Module — Dream Experiment Tables (013-ourmoji-module)
// ============================================================================
//
// Daily Ourmoji entries live in the existing `entries` table with type
// `ourmoji`. The tables below back the dream experiment orchestration:
// runs, participants, nightly assignments, morning submissions, and
// notification delivery audit. See docs/specs/013-ourmoji-module/data-model.md.
// ============================================================================

export type OurmojiExperimentStatus =
  | "scheduled"
  | "active"
  | "paused"
  | "completed";

export const ourmojiExperimentRuns = sqliteTable("ourmoji_experiment_runs", {
  id: text("id").primaryKey(), // UUID
  name: text("name").notNull(),
  status: text("status").$type<OurmojiExperimentStatus>().notNull().default("scheduled"),
  startDate: text("start_date").notNull(), // YYYY-MM-DD
  endDate: text("end_date").notNull(),     // YYYY-MM-DD
  earliestParticipantTimezone: text("earliest_participant_timezone").notNull(),
  // Normalised role weights summing to 1.0: { send, control, rest }
  roleWeights: text("role_weights", { mode: "json" })
    .$type<{ send: number; control: number; rest: number }>()
    .notNull(),
  randomizationSeed: text("randomization_seed").notNull(),
  createdBy: text("created_by")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const ourmojiExperimentParticipants = sqliteTable(
  "ourmoji_experiment_participants",
  {
    id: text("id").primaryKey(), // UUID
    experimentRunId: text("experiment_run_id")
      .notNull()
      .references(() => ourmojiExperimentRuns.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    anonymousLabel: text("anonymous_label").notNull(), // e.g. "participantA"
    timezoneAtJoin: text("timezone_at_join").notNull(),
    joinedAt: text("joined_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    leftAt: text("left_at"),
  },
);

export type OurmojiAssignmentRole =
  | "sender"
  | "receiver"
  | "control"
  | "rest";

export type OurmojiAssignmentCondition = "send" | "control" | "rest";

export const ourmojiNightAssignments = sqliteTable(
  "ourmoji_night_assignments",
  {
    id: text("id").primaryKey(), // UUID
    experimentRunId: text("experiment_run_id")
      .notNull()
      .references(() => ourmojiExperimentRuns.id, { onDelete: "cascade" }),
    nightDate: text("night_date").notNull(), // YYYY-MM-DD
    participantId: text("participant_id")
      .notNull()
      .references(() => ourmojiExperimentParticipants.id, {
        onDelete: "cascade",
      }),
    role: text("role").$type<OurmojiAssignmentRole>().notNull(),
    targetEmoji: text("target_emoji"), // Set only when condition = "send"
    condition: text("condition").$type<OurmojiAssignmentCondition>().notNull(),
    assignmentSeed: text("assignment_seed").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
);

export type OurmojiSubmissionState = "none" | "dream_locked" | "complete";

export const ourmojiSubmissions = sqliteTable("ourmoji_submissions", {
  id: text("id").primaryKey(), // UUID
  experimentRunId: text("experiment_run_id")
    .notNull()
    .references(() => ourmojiExperimentRuns.id, { onDelete: "cascade" }),
  assignmentId: text("assignment_id")
    .notNull()
    .unique()
    .references(() => ourmojiNightAssignments.id, { onDelete: "cascade" }),
  participantId: text("participant_id")
    .notNull()
    .references(() => ourmojiExperimentParticipants.id, {
      onDelete: "cascade",
    }),
  dreamText: text("dream_text"),
  guessEmoji: text("guess_emoji"),
  guessConfidence: integer("guess_confidence"), // 1..5
  submissionState: text("submission_state")
    .$type<OurmojiSubmissionState>()
    .notNull()
    .default("none"),
  isHit: integer("is_hit", { mode: "boolean" }),
  revealedAt: text("revealed_at"),
  dreamLockedAt: text("dream_locked_at"),
  guessLockedAt: text("guess_locked_at"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export type OurmojiDeliveryStatus = "queued" | "sent" | "failed";
export type OurmojiDeliveryChannel = "email" | "push";

export const ourmojiNotificationDeliveries = sqliteTable(
  "ourmoji_notification_deliveries",
  {
    id: text("id").primaryKey(), // UUID
    assignmentId: text("assignment_id")
      .notNull()
      .references(() => ourmojiNightAssignments.id, { onDelete: "cascade" }),
    channel: text("channel").$type<OurmojiDeliveryChannel>().notNull(),
    status: text("status")
      .$type<OurmojiDeliveryStatus>()
      .notNull()
      .default("queued"),
    attemptNumber: integer("attempt_number").notNull().default(1),
    scheduledFor: text("scheduled_for").notNull(),
    attemptedAt: text("attempted_at"),
    failureCode: text("failure_code"),
    failureMessage: text("failure_message"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
);

export type OurmojiInviteStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "cancelled";

export const ourmojiInvites = sqliteTable("ourmoji_invites", {
  id: text("id").primaryKey(), // UUID
  fromUserId: text("from_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  toUserId: text("to_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  startDate: text("start_date").notNull(), // YYYY-MM-DD
  endDate: text("end_date").notNull(),     // YYYY-MM-DD
  status: text("status")
    .$type<OurmojiInviteStatus>()
    .notNull()
    .default("pending"),
  runId: text("run_id").references(() => ourmojiExperimentRuns.id, {
    onDelete: "set null",
  }), // set when status = 'accepted'
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  respondedAt: text("responded_at"),
});

export type OurmojiExperimentRun = typeof ourmojiExperimentRuns.$inferSelect;
export type NewOurmojiExperimentRun = typeof ourmojiExperimentRuns.$inferInsert;
export type OurmojiExperimentParticipant =
  typeof ourmojiExperimentParticipants.$inferSelect;
export type NewOurmojiExperimentParticipant =
  typeof ourmojiExperimentParticipants.$inferInsert;
export type OurmojiNightAssignment =
  typeof ourmojiNightAssignments.$inferSelect;
export type NewOurmojiNightAssignment =
  typeof ourmojiNightAssignments.$inferInsert;
export type OurmojiSubmission = typeof ourmojiSubmissions.$inferSelect;
export type NewOurmojiSubmission = typeof ourmojiSubmissions.$inferInsert;
export type OurmojiNotificationDelivery =
  typeof ourmojiNotificationDeliveries.$inferSelect;
export type NewOurmojiNotificationDelivery =
  typeof ourmojiNotificationDeliveries.$inferInsert;
export type OurmojiInvite = typeof ourmojiInvites.$inferSelect;
export type NewOurmojiInvite = typeof ourmojiInvites.$inferInsert;
