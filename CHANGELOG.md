# Changelog

All notable changes to Tada will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.8.3] - 2026-12-30

### Added

- **Continue with Google** on the login and register pages. Existing users can connect Google from Settings → Account, or while logging in, so nobody ends up with a second, empty account. People who join with Google can set a password later. It stays hidden until the server has Google keys.

### Fixed

- **Signing up saves your email.** Both sign-up forms now ask for one, and the server keeps it and sends a verification link. Before, the email was dropped, so new accounts couldn't sign in with it or reset a forgotten password. Android apps up to 0.8.2 can still sign up without one.
- **Buttons on the password reset and email verification pages** can be seen in dark mode. They were dark purple on dark purple.
- Page titles and the web app name say **Ta-Da!**, not "Tada", so home-screen shortcuts made from the site get the right label.

## [0.8.2] - 2026-12-29

### Changed

- **Session settings** now read from top to bottom in the order a session happens: time to settle in, the opening bell, then each block with the bell that ends it. Each bell says when it rings ("Block 1 ends, block 2 begins"). Tap the minutes to type a number; the row of preset lengths is gone. Category and activity fold into one line.
- **Privacy page and data processing agreement** describe how backups and account deletion work now. They no longer say the live database is encrypted on disk, because it isn't.

- **Ourmoji scheduler** sleeps until an experiment is due, instead of checking every 15 minutes.

### Fixed

- Choosing **Silent** for one block no longer silences every block in the session.

## [0.8.1] - 2026-12-28

### Added

- **Starter sessions**: new accounts begin with six session presets: Bell sit (open-ended, bell every 6 minutes), Silent sit (open-ended, no bells), Zazen (25 minutes sitting, 5 walking), Two sits (25 sitting, 5 walking, 25 sitting), Short sit (10 minutes) and Focus (25 minutes).
- **Bells that ring one to four times**, set separately for the start and for each block. A new **Inkin** sound, a small, bright hand bell, is used for zazen, which follows Rinzai practice: four to start, two for walking, one to end. The recordings come from `app/scripts/make-bell-strikes.mjs`.
- **Sit and walk icons**: each block can have its own activity. The session icon shows the sequence (🧘🚶🧘), and the current activity while running.
- **iPhone install page** at `/install`, linked from Help and, on iPhones, from the login page.
- **No sound** as a celebration sound choice.

### Changed

- **Settings** is now six tap-to-open groups (Account, Look & sound, Reminders, Categories & presets, Your data, Advanced) that fit one phone screen, with each group in its own component. Removed controls that did nothing: voice and AI provider pickers, AI key boxes, the web push switch, moment-type editing and the newsletter box. Mood and reflection prompts stay in each session's own settings.
- **Privacy page, sub-processor list and voice notice** now name Groq, OpenAI, Firebase and photos.
- The Android app no longer offers the Stripe upgrade.
- New users no longer get the "What's New" pop-up. Login and sign-up pages drop the tab bar and "+" button, and the cookie notice no longer covers the Sign In button.

### Fixed

- **Export** includes every entry. It used to stop at the newest 100 without saying so.
- **Delete a category's entries** now counts and deletes by the entry's category; it used to match on the entry's name.
- **Custom types** added to a built-in category are saved.
- **Deleting an account** also deletes its photo files.
- **iPhone home screen icon**: the site pointed to icon files that didn't exist.
- **Timer bells on iPhones** play through one player unlocked by the Start tap, as iOS requires.
- **Forgot and reset password pages** open when logged out instead of bouncing to login.
- **Direct links and reloads** open the page asked for instead of Home.
- Session labels describe silent and multi-part sessions correctly.
- Test suite: `apiKeyEncryption.test.ts` restores the globals it replaces, which made date tests fail at random.
- **Login on phones**: usernames now match whatever their capitals or outer spaces, you can log in with your email address, and phone keyboards no longer capitalise the first letter. Sign-up refuses a username that differs from an existing one only by capitals.
- **Error messages**: a wrong password now says "Invalid username or password" instead of "Server Error". Other errors built with the shared API error helpers show their real reason too.

## [0.8.0] - 2026-12-20

### Theme: Look and Feel + Photos

Every main screen fits cleanly on a single phone screen, leads with big emoji tap targets instead of dropdowns and walls of numbers, and brings photo attachments across Moments, Ta-Da!, Tallies, and Timeline.

### Added

- **Home 7-day Glance & Rhythms Deck**: rolling last-7-days card toggling live between an organic Tidepool emoji cloud and 7 stacked daily `TimelineStrip` rows; horizontal actionable `RhythmDeck` (up to 4 rhythms, gentle nudges first, one-tap `▶` launch); single-button `TimelineFilterSheet` in the header; quiet `Offline` indicator pill.
- **Photo attachments everywhere**: attach up to 4 photos to Moments, Ta-Da! wins, Tallies, Quick Entry, and Entry Edit (including photo-only Moments and Ta-Da! wins). Client-side `<canvas>` resizing (1600px JPEG + 400px thumbnail), persistent storage beside SQLite (`/data/uploads/<userId>/`), authenticated `/api/attachments` upload/list/stream/delete routes with magic-byte validation, and upgraded `AttachmentGallery` with lightbox and inline card strips.
- **Sessions Preset Dock & preset-owned settings**: responsive visual emoji dock (6 slots + More on phone, all presets on tablet/desktop), collapsible `<Preset> settings` drawer sitting cleanly below the timer with separated Category → nested Type selection, visual bell track, sound previews, and calm freeze/background recovery.
- **Tally Action Dock & Playful Counter**: emoji-first `ActionDock` with `＋ New` and Manage drawer, circular `PlayfulCounter` (tap `+1`, swipe left/right, hold `−`/`+`, quick-jump chips, exact edit), inline `＋ Add type` subcategory creation persisted via `user_preferences.custom_categories`, and canonical activity key normalisation (`press-ups` / `press ups`).
- **Single-screen Ta-Da! & spruced-up Moments**: Ta-Da! always defaults to `⚡` (customisation optional) with collapsible Category · Type & Details, card-corner green mic button, and full inline history + `Total Accomplishments` splash (`/tada/history` redirects to `/tada`). Moments gets 4 emoji-first flavour tiles, optional custom emoji, and dream badge fixes.
- **Living-season Rhythms**: condensed `RhythmCard` strip with 14-day rolling pulse bars, `In flow` / `Gentle nudge` / collapsed `Resting` drawer (14+ days quiet), one-tap `▶` launch, and full charts/heatmaps one tap deeper; `GET /api/rhythms` returns `recentDays` and `daysSinceLastActivity` in a single call.
- **Unified time-passage cues**: shared `app/utils/timePassage.ts` chapter headings (`Today`, `Yesterday`, `March 2026`), `⏳` gap dividers across 4+ day jumps, and subtle archive recede across Timeline, Tally, Moments, and Ta-Da!.

### Changed

- **Tailwind CSS v4**: migrated from `@nuxtjs/tailwindcss` v3 to `tailwindcss@4.3.5` + `@tailwindcss/vite`, moving all Ta-Da! design tokens and dark-mode variants into `app/assets/css/main.css`.
- **Faster Windows dev startup**: `@nuxt/devtools` disabled by default (opt-in via `NUXT_DEVTOOLS=true`) and `android/` + `.output/` excluded from dev watchers.
- **Help, docs & screenshots**: updated `help.vue`, `ContextualHelpPanel.vue`, `WhatsNewOverlay.vue`, `README.md`, `AGENTS.md`, `docs/modules/*.md`, and captured fresh dark-mode v0.8 screenshots.
- Docs reorganised: one product roadmap at `ROADMAP.md`, release notes in `docs/releases/`, shipped feature specs in `docs/specs/`, old plans and reports in `docs/archive/`.

### Fixed

- **Wall-clock session start times**: timed sessions (and offline-queued entries) now stamp their true start time on the client rather than when Stop or Sync runs.
- **Dream voice capture on Android**: the app now records first and transcribes with Whisper afterwards, instead of running live speech recognition at the same time (Android lets only one thing hold the microphone, which broke the capture). The "too short" check now compares milliseconds correctly.
- **Session bells ring once**: when the phone's scheduled notifications own the bells, the page no longer plays them as well.
- **Invisible buttons on touch screens**: the day-timeline style switch (which silently flipped every strip to the minimal style when tapped by accident) now only appears on devices with a mouse; the remove-attachment and remove-subcategory buttons are now always visible on touch screens instead of invisible but tappable.

### Removed

- Personal import data (`old_data/`) and local Claude Code settings files are no longer tracked in the repository. A broken `.gitignore` line that let the settings in is fixed.

## [0.7.5] - 2026-12-17

### Removed

- **Unused foreground-service permissions** (`FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `FOREGROUND_SERVICE_SPECIAL_USE`) dropped from the Android manifest. No foreground service exists (session bells use exact alarms), and Google Play requires a justification and demo video for every declared type. Add them back only alongside a real `<service>`.

## [0.7.0] - 2026-06-22

### Theme: Native Android

Ta-Da! ships as a native Android app via Capacitor, with reliable background session bells and native push notifications. Full details in [RELEASE_NOTES_v0.7.0.md](RELEASE_NOTES_v0.7.0.md).

### Added

- **Native Android app** wrapping the existing Nuxt frontend — same codebase across web, PWA, and native Android
- **Session bells fire reliably in the background**: OS-level local notifications via `@capacitor/local-notifications` (`allowWhileIdle: true`), surviving Doze mode and locked screens. One notification channel per bell sound (bell, chime, cymbal, gong, gong2, twinkle) so the right sound always plays.
- **Native push notifications (FCM)**: weekly rhythm celebrations and encouragements now reach Android as system notifications, not just in-app banners or email. Zero-dependency JWT-based FCM v1 implementation (no `firebase-admin`).
- **In-app text size control**: Settings → Appearance, four steps (Compact → X-Large), persists across sessions
- New `fcm_tokens` table and `POST`/`DELETE /api/push/fcm-token` endpoints

### Fixed

- **FCM push notifications couldn't be re-enabled after being toggled off**: `subscribe()` attached fresh native listeners on every call instead of once, and `unsubscribe()` discarded the cached device token — so re-subscribing waited indefinitely on a native `registration` event that FCM doesn't reliably refire for an already-registered device. Listeners are now a module-level singleton; a known token is reused instead.
- **Push notification errors failed silently**: the Settings toggle gave no feedback when registration failed. Errors now surface as a toast.
- **Missing notification icon**: both the FCM payload and local-notification config referenced `ic_stat_icon_config_sample`, a Capacitor documentation placeholder that was never actually created. Replaced with a real status-bar icon derived from the app mark.
- **App version display was stale**: `package.json` version and the Android `versionCode`/`versionName` had drifted out of sync with actual commits, so the version shown in Settings didn't reliably indicate what was actually installed. Both now move together.
- **Airplane-mode / offline cold-open bug**: a connectivity failure was treated the same as "logged out," bouncing users to the login page even when the offline IndexedDB cache had their data. Offline writes (e.g. finishing a meditation session) also silently failed instead of queueing. Auth now trusts the last confirmed session state on a network error; writes queue in IndexedDB and replay FIFO on reconnect.

## [0.6.4] - 2026-04-21

### Added

- **Ourmoji pairing invites**: replaces the raw-user-id field on the experiments page with a username-based invite flow. The inviter picks a partner from a dropdown of ourmoji-enabled users, sets dates, and sends. The invitee sees the invite in an "Incoming invitations" section and accepts or declines. On accept, the experiment run is created automatically via the existing service.
- New endpoints: `GET /api/ourmoji/partners`, `GET /api/ourmoji/invites`, `POST /api/ourmoji/invites`, and `POST /api/ourmoji/invites/:id/{accept,decline,cancel}`.
- New `ourmoji_invites` table (migration `0024_ourmoji_invites.sql`).

## [0.6.3] - 2026-04-20

### Added

- **Ourmoji → Experiments** link on the daily page header so operators can reach `/ourmoji/experiments` from the app without typing the URL.
- **Admin CLI** (`bun run admin …`) for `users list`, `users get`, and `modules set <userId> <flag>=<bool>`. Authenticates with session cookie from prod login; credentials loaded via `--env-file=.env.admin`. Template at `app/.env.admin.example`.

### Fixed

- **Mobile bottom nav overflow**: column count now follows the number of visible tabs, so the Ourmoji tab stays on the primary row instead of wrapping beneath the FAB.
- **`/ourmoji/experiments` 404 / wrong content**: `pages/ourmoji.vue` was acting as an (empty) parent route wrapper, so nested routes rendered nothing. Flattened to `pages/ourmoji/index.vue` so child routes resolve.
- **Tally input layout**: decrement/increment buttons no longer shrink when the number field is wide; `flex-shrink-0` on buttons and `min-w-0` on the input keep the three-up layout stable.

### Changed

- **Quick-add menu order** tightened: Moment moved up to position 2, Timed → 3, Tally → 4. Exercise no longer appears in the quick-add menu (still reachable via `/create/exercise`).

## [0.6.2] - 2026-04-20

### Added

- **Ourmoji module** (restricted / feature-flagged): daily emoji oracle + multi-night dream-telepathy experiment runs, nightly role assignments, morning dream capture with voice or text, reveal flow, and experiment-run management page. Hidden unless the user has the `ourmoji` feature flag.
- **Admin module-toggle endpoint**: `PATCH /api/v1/admin/users/:id/modules` merges per-user feature flags (e.g. `{ "ourmoji": true }`) into `user_preferences.enabled_modules`. Requires `admin:users:write`.

## [0.6.1] - 2026-03-29

### Theme: PWA, Push Notifications & Accessibility (WCAG 2.2 AA)

Progressive web app glow-up, web push notifications for weekly rhythms, a three-phase accessibility audit targeting WCAG 2.2 AA across 50+ files, and several bug fixes.

### Added

- **Web Push Notifications**: weekly celebration and encouragement messages via push notification (requires VAPID keys)
- **PWA improvements**: maskable icon fix, app identity pinning (`id: "/"`), app shortcuts (New Entry, Record Dream, New Tally), offline fallback page, screen wake lock during voice recording
- **Accessibility — Screen reader support (Phase 1+2)**:
  - Skip-to-main-content link on every page
  - `role="dialog"` + `aria-modal` + `aria-labelledby` on all 5 modals (QuickEntryModal, EmojiPicker, RhythmCreateModal, ContextualHelpPanel, WelcomeOverlay)
  - Form labels wired to inputs via `for`/`id` in CategorySubcategoryPicker, ActivityAutocomplete, DurationPicker, QuickEntryModal
  - `aria-pressed` on CategoryFilter and ZoomToggle buttons
  - `aria-hidden="true"` on decorative nav SVGs
  - `aria-label` on TimelineStrip toggle button
  - `role="radiogroup"` + `aria-checked` on RhythmCreateModal button groups
- **Accessibility — Keyboard navigation (Phase 1+2)**:
  - Focus moves into modals on open, restores to trigger on close
  - Rhythm expand/collapse panels now keyboard-accessible (`<button aria-expanded>`)
- **Accessibility — Touch targets (Phase 1)**: chart navigation buttons enlarged from ~28px to ~36px; modal close button enlarged
- **Accessibility — Focus traps (Phase 3)**: new `useFocusTrap` composable confines Tab/Shift+Tab within open modals; applied to QuickAddMenu and all dialog components
- **Accessibility — Reduced motion (Phase 3)**: new `useReducedMotion` composable; `@media (prefers-reduced-motion: reduce)` suppresses confetti, celebration, and overlay animations in CelebrationOverlay
- **Accessibility — Colourblind-safe heatmaps (Phase 3)**: green → violet sequential scale in RhythmYearTracker and RhythmMonthCalendar; legend labels (None/Low/Medium/High/Very High) added as tooltips and `aria-label`
- **Accessibility — Year tracker keyboard grid (Phase 3)**: `role="grid"` with arrow key navigation, roving tabindex, Enter/Space to select days, Home/End to jump, `aria-label` on every day cell
- **Accessibility — Screen reader live region (Phase 3)**: VirtualTimeline announces filter results via `aria-live="polite"` region
- **Accessibility — Toggle semantics (Phase 3)**: Settings page toggles now use `role="switch"` + `aria-checked` for proper screen reader announcement
- **Version number** now displayed on Help/FAQ page (was missing)
- **Accessibility design doc** at `design/accessibility.md` covering all three phases

### Fixed

- **Registration error messages** (#10): frontend now surfaces backend validation messages; added 3-character username minimum on both frontend and backend
- **Android PWA mic noise** (#5): disabled echoCancellation/noiseSuppression/autoGainControl to prevent Android audio routing issues
- **Colour contrast (WCAG AA)**: `text-tada-600` → `text-tada-700` on light backgrounds; `text-stone-400` → `text-stone-500` for light-mode informational text; hardcoded `#9ca3af` → `#6b7280` in chart scoped styles
- **Category colour contrast (Phase 3)**: darkened Creative (#D97706→#B45309), Social (#F43F5E→#BE123C), Life Admin (#78716C→#57534E), and Events (#EC4899→#BE185D) to meet 3:1 minimum contrast on white backgrounds
- **Button text contrast (Phase 3)**: `text-white` → `text-stone-900` on `bg-tada-600` buttons across Settings (email save, password change, BYOK save, manage categories) for WCAG AA compliance
- **Version number legibility**: upgraded from `text-xs text-stone-500` to `text-sm text-stone-600 dark:text-stone-300` on Settings, About, and Help pages
- **What's New overlay**: "Yes, turn it on!" now navigates to `/settings#section-rhythms` instead of top of settings

## [0.6.0] - 2026-03-27

### Theme: Weekly Rhythms, Daily Timelines & Polish

Weekly review features that celebrate what you've done — never guilt what you haven't. Colourful daily timeline bars bring your day to life at a glance. Plus a round of UX polish across moments, help, and onboarding.

### Added

- **Daily Timeline Bar** ([Spec 010](specs/010-daily-timelines/spec.md)):
  - Per-card timeline indicator on each activity card in day view showing when the activity happened on a 24-hour line
  - Combined day strip above the card list showing all activities for the day overlaid on a single timeline
  - Category colour coding using the existing palette — consistent across cards, strip, and filter chips
  - Percentage-based positioning future-proofed for week/month/year zoom levels
  - Semi-transparent layering for overlapping timed entries, z-ordering for emoji markers
  - Responsive from 320px mobile to wide desktop — no charting library, pure CSS
  - Short entries (<5 min) and instant entries (ta-das, moments, tallies) display as dots

- **What's New popup**: first-time overlay for returning users when a new version is detected — highlights Weekly Celebrations and prompts opt-in with one tap

- **New-user defaults**: first-time users get sensible out-of-the-box settings so the app feels welcoming without configuration

- **Help page section subtitles**: each section now shows a visible one-line description beneath its heading (the "What is X?" answer), so users can scan the page without expanding accordions

- **Weekly Celebration Pipeline** ([Spec 009](specs/009-weekly-rhythms/spec.md)):
  - 4-tier celebration system: Stats Only, Private AI, Cloud AI Factual, Cloud AI Creative
  - Monday celebration generation (default 3:33am) with email delivery (default 8:08am)
  - Per-user timezone-aware scheduling for both generation and delivery
  - Weekly data aggregation: entry counts by type, session durations by category, week-over-week comparisons, personal records
  - Per-rhythm chain status (maintained, extended, bending, broken) and all-time milestone tracking
  - Celebrations adapt to users with 0 to N active rhythms

- **Thursday Mid-Week Encouragement**:
  - In-app dismissible banner with general progress encouragement and rhythm-specific stretch goals
  - Default delivery at Thursday 3:03pm in user's local timezone
  - Activity comparison against rolling 4-week averages
  - Optional push notification and email delivery
  - Positive, guilt-free messaging — quiet weeks acknowledged gently, never shamed

- **Email Delivery Infrastructure**:
  - HTML and plain text email rendering
  - Retry with exponential backoff on delivery failure
  - One-click unsubscribe link in every email
  - Bounce tracking with auto-disable after 3 consecutive failures
  - In-app-only delivery as alternative to email

- **Weekly Rhythms Settings UI**:
  - Settings panel with tier picker and plain-language privacy notices for cloud AI tiers
  - Independent toggles for Thursday encouragement and Monday celebration
  - Email address configuration with in-app-only option
  - All features off by default (opt-in only)

- **Components**:
  - `WeeklyRhythmsSettings.vue` — settings panel for weekly rhythm preferences
  - `WeeklyCelebrationCard.vue` — in-app celebration summary display
  - `WeeklyEncouragementBanner.vue` — dismissible Thursday encouragement banner
  - `WeeklyRhythmsCard.vue` — weekly rhythms overview card
  - `WeeklyTierPicker.vue` — tier selection with privacy descriptions
  - `useWeeklyRhythms` composable for client-side state management

- **API Endpoints**:
  - `GET /api/weekly-rhythms/current` — current week's celebration/encouragement
  - `GET /api/weekly-rhythms/history` — past celebrations
  - `POST /api/weekly-rhythms/messages/:id/dismiss` — dismiss in-app message
  - `POST /api/weekly-rhythms/preview` — preview celebration for current data
  - `GET /api/weekly-rhythms/settings` — get weekly rhythm preferences
  - `PUT /api/weekly-rhythms/settings` — update weekly rhythm preferences
  - `GET /api/weekly-rhythms/unsubscribe/:token` — one-click email unsubscribe

- **Database**: `weekly_rhythms` tables for settings, celebrations, encouragements, and email delivery tracking

- **80 new tests** covering celebration pipeline, encouragement generation, delivery service, cloud AI providers, stats aggregation, and message templates

### Fixed

- **Moments list false empty state**: entries saved as `type="moment"` were excluded by the initial page-load filter, causing "No moments yet" even when moments existed; unified the filter across load and refresh paths and bumped the API fetch limit to 100 to reduce pagination-related misses
- **Celebration quality**: milestone labels, active-day highlighting, record labels, and card UX sharpened based on real-world feedback
- **Rate limit handling**: improved error responses to surface wait time clearly

## [0.5.0] - 2026-03-10

### Theme: Housekeeping — Security, Testing, Infrastructure

A comprehensive housekeeping release. No new user-facing features — instead, a full security audit, dependency modernization, test coverage expansion, and infrastructure hardening across 33 audit items.

### Added

- **Admin API** ([Spec 008](specs/008-admin-api/spec.md)):
  - `GET /api/v1/admin/users` — list and search users with pagination
  - `GET /api/v1/admin/users/:id` — user detail with entry counts and last activity
  - `PATCH /api/v1/admin/users/:id` — update user roles and status
  - `GET /api/v1/admin/stats` — instance-wide statistics (users, entries, storage)
  - `GET /api/v1/admin/health` — detailed health check (DB, memory, uptime)
  - `GET /api/v1/admin/activity` — recent activity feed across all users
  - `GET /api/v1/admin/feedback` — view and manage user-submitted feedback
  - Role-based access control with `admin` role requirement

- **Sync API & Provider Framework** ([Spec 007](specs/007-sync-api/spec.md)):
  - `SyncProvider` interface — fourth module type for extensible integrations
  - `sync_mappings` table for tracking per-provider external IDs and sync state
  - Sync provider registry (`registerSyncProvider` / `getSyncProvider`)
  - Sync engine with pull/push orchestration and last-write-wins conflict resolution
  - `updated_since` and `include_deleted` query parameters on `GET /api/v1/entries`
  - `contentHash` computed field on entry API responses for cheap change detection
  - `GET /api/v1/sync/status` endpoint — server time, entry counts, per-provider stats
  - `POST /api/v1/sync/trigger` endpoint — trigger sync for a specific provider
  - `GET /api/v1/sync/mappings` endpoint — list/manage sync mappings
  - `sync:manage` API permission for sync operations
  - **Obsidian sync provider** — bidirectional sync of entries with Obsidian vault markdown files
  - `scripts/sync-obsidian.ts` CLI script for cron-based or manual vault sync
  - `.tada-sync.json` config file support for Obsidian sync

- **Screenshot carousel** on landing page with visual module documentation
- **CONTRIBUTING.md** — setup, workflow, conventions, and testing guide
- **Admin API documentation** added to API-SPECIFICATION.md
- **Playwright E2E tests** — 4 smoke tests with Playwright setup
- **Component tests** — 47 tests for login, forgot-password, reset-password pages

### Security

- **Lucia auth removed** — deprecated library replaced with ~160 lines of direct session management (removed `lucia`, `@lucia-auth/adapter-drizzle`, `oslo`)
- Session cookie `sameSite` set to `lax` and `httpOnly: true` (CSRF + XSS mitigation)
- **Security headers middleware**: CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, HSTS
- **SSRF protection** in link-preview endpoint (private IPv4/IPv6 blocking, metadata endpoint blocking)
- **Error response sanitization** — generic messages in production, detailed logs server-side only
- Increased password minimum from 6 to 8 characters
- CSV import size limits (5 MB / 50,000 rows)
- **Persistent rate limiting** — SQLite-backed via `rateLimits` table (survives restarts)

### Changed (Dependencies)

- **Nuxt** 3.15.1 → 4.4.2 (full Nuxt 4 migration)
- **Stripe** 17.5.0 → 20.4.1
- **TypeScript** 5.7.2 → 5.9.3
- **@libsql/client** 0.14.0 → 0.17.0
- **Zod** 3.23.8 → 4.3.6
- **@nuxt/test-utils** upgraded to 4.0
- **@vite-pwa/nuxt** upgraded to 1.1.1
- **@nuxt/eslint** upgraded to 1.15.2
- Removed `@nuxt/devtools` (bundled in Nuxt 4)

### Improved

- **Unified error response format** — all 73+ API endpoints now return structured `{ error: { code, message, details? } }` responses via shared helpers (`apiError`, `unauthorized`, `notFound`, `validationError`, etc.)
- **Structured logging** — request IDs on every request, `console.error` migrated to logger in server code
- **Test coverage** — 209 new tests: auth (38), entries (33), admin (26), sync engine (25), billing/Stripe (40), components (47)
- Fixed 7 previously failing logger tests
- Fixed Zod v4 `z.record()` calls across 7 files (now requires key schema argument)
- Replaced `db: any` with proper `Database` type in entryEngine.ts
- Cleaned up debug `console.log` statements from `useTranscription.ts` and `VoiceRecorder.vue`
- Updated all version references to v0.5.0
- Marked specs 001–005 as Completed
- Documentation updates across AGENTS.md, DEVELOPER_GUIDE, and docs/README

## [0.4.2] - 2026-03-05

### Added

- **Automated backup scripts** for CapRover (scheduled + on-demand)
- **Live-import script:** pull/push via `docker cp` (container-aware)
- **Fuzzy import deduplication** and API key management UI
- **Session recovery** for interrupted timed entries
- **Timeline search:** free-text date parsing ("march 2024", "march 4, 2024", "yesterday")
- **H3 event context type augmentation** (`types/h3.d.ts`) for typed `event.context.auth`

### Fixed

- **294 TypeScript and ESLint errors resolved** across 73 files while keeping `strict: true`:
  - Refactored API error helpers to return H3-compatible types (fixed 80 TS2345 errors)
  - Added proper type declarations for event context auth (fixed 45 TS4111 errors)
  - Fixed schema field mismatches in insight cache queries (actual bugs: `createdAt` → `computedAt`, `cacheKey` → `id`)
  - Fixed wrong `AuthEventType` value (`email_update` → `email_change`)
  - Removed reference to non-existent webhook `lastDeliveredAt` field
  - Replaced all `no-explicit-any` with proper types, removed unused vars
- **Voice journal mode:** Saving a journal entry from voice input now works (was calling a missing `createVoiceEntry` method)
- **Voice journal entries now set `category: "moments"`** with correct subcategory (dream/gratitude/journal/magic), fixing entries that previously had no category
- **Health endpoint:** `db.execute` → `db.run` fix
- **Ta-da save:** navigate to timeline after celebration (was staying on entry screen)
- **Rhythm chain cache:** invalidate on historical entry inserts (was only checking latest timestamp)
- **Production crash** from readonly runtimeConfig assignment
- **Server-side transcription** with hallucination filter and diagnostics
- **DevBanner** checks `window.location` instead of runtimeConfig

### Improved

- **Voice LLM extraction accuracy:**
  - Switched from single user-message to proper system + user message separation for all LLM providers
  - Added few-shot examples to guide the LLM on ambiguous input (including when to return empty tadas for non-accomplishment content)
  - LLM now extracts subcategories (e.g., "yoga" for movement, "cleaning" for life_admin)
  - Updated Anthropic provider to Claude Haiku 4.5 (from 3 Haiku)
- **Category alignment:** Rule-based fallback extractor now uses the correct 10-category ontology (was using legacy categories like "home", "fitness", "errands" that don't exist in the app)
- **Rhythm heatmap day popover:**
  - Clicking a day with entries now shows a list of all matching entries with emoji, name, duration, and links to edit each one (previously just showed "Activity logged")
  - "Add entry" button now opens the QuickEntryModal with the correct entry type for the rhythm (timed/tally/moment/tada) and date pre-filled (previously linked to generic /sessions page)
  - "Add entry" is now available on both empty and active days
- **BYOK settings UI** clarified — clearer what keys are needed and where to get them
- **Rhythm gap discovery:** tappable heatmap cells + gap hint text

### Removed

- Unused `EXTRACTION_PROMPT` constant from tadaExtractor (dead code; actual prompt lives in server endpoint)

## [0.4.0] - 2026-02-18

### Added

- **Cloud Platform (tada.living):**
  - Cloud mode detection (`TADA_CLOUD_MODE` env var or Stripe keys presence)
  - Stripe integration with checkout, webhooks, and customer portal
  - Subscription management with pay-what-you-want tiers (£12/year suggested)
  - Usage limits with 1-year rolling window for free tier
  - Email verification flow for cloud users
  - Account page (`/account`) for subscription and data management
  - Graceful archive notices for free tier users approaching limits

- **Expanded Ontology (10 categories):**
  - Added **Health** (💚): sleep, nutrition, hydration, medical, mental, recovery, self care
  - Added **Work** (💼): project, meeting, deadline, win, growth
  - Added **Social** (👥): family, friends, community, connection
  - Added **Life Admin** (🏠): cleaning, laundry, cooking, errands, finances, maintenance, admin
  - Renamed "Journal" → **Moments** (💭) with magic subcategory
  - Removed "Accomplishment" category (ta-das are entries, not a category)

- **Gentle Onboarding:**
  - Welcome overlay for first-time visitors
  - Getting Started card on home page for new users (first week)
  - Settings tour when visiting Settings page for the first time
  - Feature hints that appear contextually as users explore
  - First-time celebration messages (timer completion, dream logged, etc.)

- **Help & Support System:**
  - Help page (`/help`) with searchable FAQ across 6 categories
  - Contextual help panels (slide-in from `?` icon in header)
  - Page-specific help content for all major features
  - Bug report tool (`/feedback`) with optional system info
  - Feedback storage in database with status tracking
  - HelpLink component for direct links from relevant pages

- **Legal & Compliance (GDPR):**
  - Privacy policy page (`/privacy`)
  - Terms of service page (`/terms`)
  - Data Processing Agreement page (`/dpa`)
  - Cookie consent banner (cloud mode only)
  - Account deletion workflow with Stripe subscription cancellation
  - "Danger Zone" in account settings with confirmation dialog

- **Marketing & Content:**
  - Philosophy-driven landing page with value proposition
  - Blog foundation (`/blog`) with category filtering
  - Three philosophy articles: "Counting Up", "Identity Over Streaks", "Graceful Rhythms"
  - Newsletter signup with database storage
  - SEO optimization (OG tags, Twitter cards, canonical URLs)
  - Dedicated registration page (`/register`)

- **Developer Experience:**
  - Dev environment banner (prevents production data confusion)
  - Account management section in Settings page
  - Health check endpoint at `/api/health`

### Changed

- Updated app version to 0.4.0
- Updated Creative category emoji: 🎵 → 🎨
- Contact emails updated to infantologist@gmail.com
- Auth middleware updated for new public pages (blog, help, legal)

### Fixed

- Stripe billing checkout (correct price ID env var mapping for pay-what-you-want tiers)
- Stripe webhook processing (use `constructEventAsync` for Bun runtime compatibility)
- Stripe API 2026-01-28 compatibility (`current_period_end` field relocation)
- Newsletter subscribe endpoint (correct database import)
- Supporter welcome email now personal and warm, signed by Caspar
- All subscription lifecycle emails have personal sign-offs
- Email reply-to set to Caspar's address for direct replies
- Health endpoint version updated to 0.4.0
- Dockerfile COPY command no longer includes .git directory
- Various TypeScript strict mode improvements

### Removed

- Deprecated `/add` page (replaced by inline capture on each entry type page)
- Unused composables and components from v0.2.0 refactoring

## [0.3.0] - 2026-01-27

### Added

- **Voice Input Across All Entry Pages:**
  - Voice recording with automatic transcription (Web Speech API + Whisper fallback)
  - Voice input on Ta-Da!, Moments, Tally, and Sessions pages
  - Server-side Whisper transcription via Groq API
  - LLM structure extraction for ta-das (Groq/OpenAI/Anthropic)
  - Rate limiting (1 request/10 seconds) with helpful wait time messages
  - VoiceRecorder component with autostart capability
  - VoiceTallyRecorder for count-based voice input
  - Pending review panel for voice-extracted entries

- **Magic Moments:**
  - New "magic" subcategory for moments
  - Smart text splitting (title/notes) from voice transcription
  - LLM-based journal type detection
  - Celebration overlay with sound and confetti
  - Per-item subcategory selectors

- **Sessions Improvements:**
  - Voice reflection capture post-session (green mic button with autostart)
  - Bell sound preview when selecting chimes
  - Last-used preset remembered (saved to localStorage)
  - Preset repeats now saved and loaded correctly
  - Save options modal for overtime sessions (fixed vs total time)
  - Skip button now properly discards sessions without saving
  - Clockwise circle animation (finally fixed!)

- **Tally Voice Input:**
  - Voice-to-tally extraction ("10 push-ups, 12 squats")
  - Pending review panel with per-item category selectors
  - Rule-based extraction with LLM fallback

- **Database Stability:**
  - Database moved outside watched directory (dev: `/workspaces/tada/data/`)
  - Fixed EINVAL errors and server crashes from SQLite journal file watcher conflicts
  - Enhanced Vite/Nitro watcher configuration
  - Database retry logic for transient errors
  - Graceful error handling utilities

- **Reusable Components:**
  - `CelebrationOverlay.vue` - Celebration UI with sound and confetti
  - `VoiceRecorder.vue` - Voice recording with progress and transcription
  - `VoiceTallyRecorder.vue` - Tally-specific voice input

### Changed

- Timer circle animation now fills/empties clockwise (used Vue :key for proper resets)
- Voice recorder UX simplified (green button + autostart, no toggle)
- Rate limit messages now show seconds remaining
- All pages updated with consistent error handling
- Improved subcategory guessing from voice input

### Fixed

- Timer circle no longer animates backwards between intervals
- Skip button on sessions no longer saves the session
- Save duration now uses actual elapsed time instead of preset target
- Preset API endpoint corrected (`/api/presets` not `/api/timer-presets`)
- Voice transcription handles network errors gracefully
- Database watcher conflicts resolved (moved outside app/ directory)

### Developer Experience

- Added comprehensive error handling utilities (`utils/errorHandling.ts`)
- Added database management layer (`server/db/manager.ts`, `operations.ts`)
- Migration script for database location change
- Dev container improvements (zsh, starship, fzf, ripgrep)
- 18+ new unit tests for error handling
- Documentation: DATABASE_LOCATION_MIGRATION.md, ERROR_HANDLING.md

## [0.2.0] - 2026-01-22

### Added

- **Graceful Rhythms System:**
  - New `/rhythms` page for tracking natural patterns and chains
  - Multiple chain types: Daily, Weekly High (5+ days), Weekly Low (3+ days), Weekly Target, Monthly Target
  - `RhythmChainTabs` component for viewing all chain types with tab navigation
  - `RhythmBarChart` with 28-day histogram and historical navigation
  - `RhythmYearTracker` GitHub-style heatmap with year navigation
  - `RhythmMonthCalendar` for monthly view
  - `RhythmEncouragement` with journey stages and motivational messages
  - Journey stages based on total hours: Starting (<10h) → Building (10-100h) → Becoming (100-1000h) → Being (1000h+)
  - Tier system: Starting → Steady (3 days) → Strong (5 days) → Daily (7 days)
  - Chain caching for efficient progress calculations
  - Encouragement messages table with context-aware selection

- **Timer Presets:**
  - Save and load timer configurations (category, subcategory, duration, bells)
  - Interval info displayed in preset summaries (e.g., "6m bells")
  - Low-friction duplicate handling: replace existing preset with confirmation
  - Settings page preset management with rename and delete

- **Timer Improvements:**
  - Unified interval system with configurable duration, repeats (including "forever"), and bell sounds
  - Mode auto-derived from intervals (Forever = unlimited, otherwise = fixed)
  - Removed Mode selector UI (simplified)
  - Shows "Unlimited" instead of "Open-ended" for forever presets
  - Collapsible accordion UI for interval configuration
  - Warm-up countdown with "settling in" text
  - Post-session modal for mood and reflection capture
  - Bell rings counter during session

- **Ta-Da! Celebration**: Post-save celebration page with confetti, sound effects, streaks
- **Universal Entry Editing**: Edit any entry type from entry detail page
- **Custom Emojis**: Personalize category and subcategory icons in Settings
- **Entry Type Visibility**: Show/hide entry types from journal
- **Hide Categories**: Toggle visibility of timer categories
- **Undo Support**: "Undo" action in deletion toast with 5-15 second window
- **Delete Category Data**: Bulk delete all entries in a category
- **Toast Notifications**: App-wide toast system with action buttons

- **Timeline Scaling & Multi-Zoom Views:**
  - Zoom toggle with Day/Week/Month/Year views
  - YearView, MonthView, WeekView summary components
  - VirtualTimeline: Infinite-scrolling paginated entry list
  - JourneyBadge: Zoom-aware stats celebration
  - Stats API and Summary API for period-based data

- **CSV Import System:**
  - Import wizard with column mapping and preview
  - Built-in Insight Timer recipe
  - Custom recipe saving with version history
  - Batch imports (1000 rows at a time)
  - Auto-deduplication with external IDs

- **Schema Simplification:**
  - Single `timestamp` field as canonical timeline position
  - Removed redundant date columns

- **Test Suite:**
  - 133+ unit tests passing
  - Tests for categoryDefaults, logging, error tracking
  - Vitest infrastructure with CI integration

### Changed

- Timer defaults to "Unlimited" count-up mode
- Timer Mode is now auto-derived from interval configuration
- Journey stage calculation now based on total practice hours (not weeks)
- Chain statistics cached and invalidated on new entries
- GitHub CI runs full test suite

### Fixed

- Timer preset 600 minutes bug (was using raw targetMinutes instead of calculating from intervals)
- TypeScript strict mode issues with ChainUnit import and array guards
- Duplicate preset names now handled gracefully with replace confirmation

### Removed

- Mode selector from timer settings (auto-derived from intervals)
- Deprecated timer defaults from Settings page

## [0.1.0] - 2026-01-11

### Added

**Core Infrastructure:**

- Nuxt 3 + Vue 3 + TypeScript project scaffolding
- SQLite database with Drizzle ORM
- Lucia Auth authentication system with password-based login
- Database migrations system
- PWA configuration with offline support
- Docker setup with production and development profiles
- Structured logging system (`createLogger`)
- Error handling middleware

**Entry Ontology System:**

- Three-level entry classification (type → category → subcategory)
- Seven default categories with emojis and colors:
  - 🧘 Mindfulness (purple)
  - 🏃 Movement (green)
  - 🎵 Creative (amber)
  - 📚 Learning (blue)
  - 📝 Journal (indigo)
  - ⚡ Accomplishment (yellow)
  - 🎭 Events (pink)
- Category defaults configuration (`app/utils/categoryDefaults.ts`)
- Entry emoji customization with full system emoji picker
- Reusable `EmojiPicker` component using emoji-picker-element

**API Endpoints:**

- `GET /api/entries` - List all entries
- `POST /api/entries` - Create entry with category/subcategory/emoji
- `GET /api/entries/[id]` - Get single entry
- `PATCH /api/entries/[id]` - Update entry (including emoji)
- `DELETE /api/entries/[id]` - Delete entry
- `GET /api/health` - Health check
- Authentication endpoints (login, register, logout, session)

**User Interface:**

- **Timeline** (`/`) - Chronological entry feed with emoji badges and category colors
- **Timer** (`/timer`) - Meditation/activity timer with:
  - Category and subcategory selection
  - Countdown and unlimited modes
  - Configurable start and end bells (5 sound options)
  - Wake Lock API support (keeps screen on)
  - Settings persistence in localStorage
  - Loop/repeat functionality
  - Large emoji display during session
- **Add Entry** (`/add`) - Quick capture for:
  - ⚡ Tada accomplishments (with subcategory picker)
  - 🌙 Dreams
  - 📝 Notes
  - 🙏 Gratitude
- **Journal** (`/journal`) - Filtered view of journal-type entries with emoji editing
- **Rhythms** (`/rhythms`) - Placeholder page for v0.2.0
- **Settings** (`/settings`) - JSON data export, bell configuration, authentication
- **Login/Register** (`/login`) - User authentication

**Data Export:**

- JSON export of all user entries
- Downloadable via Settings page

### Technical Details

**Stack:**

- Nuxt 3.15.1
- Vue 3
- TypeScript (strict mode)
- Bun 1.3.5
- SQLite + Drizzle ORM
- Tailwind CSS
- Lucia Auth v3

**Database Schema:**

- `users` - User accounts
- `sessions` - Authentication sessions
- `entries` - Unified entry model with type/category/subcategory/emoji
- `rhythms` - Rhythm definitions (placeholder for v0.2.0)
- `timer_presets` - Saved timer configurations
- `category_settings` - User category customization (schema ready, UI in v0.2.0)
- `attachments` - Entry attachments (placeholder for v0.2.0)

**Development Features:**

- ESLint with strict TypeScript rules
- Automated code formatting
- Drizzle Studio for database inspection
- Dev container support
- Hot module reloading
- Git SSH agent forwarding in dev container

### Design & Documentation

- Complete software design requirements (SDR.md)
- Design philosophy document
- Technical decision records
- Detailed ontology documentation
- Visual design guidelines
- Comprehensive roadmap (v0.1.0 - v0.3.0+)
- Developer guide with troubleshooting
- Agent instructions for AI-assisted development
- Project structure documentation

### Known Limitations

- Rhythm tracking UI is placeholder only (coming in v0.2.0)
- No offline sync (PWA works but doesn't cache data locally)
- Single-user per instance (no multi-tenant support)
- Error messages use `alert()` dialogs (toast system in v0.2.0)
- No automatic backfill of category/subcategory for pre-v0.1.0 entries
- Subcategory collision in flat lookup (e.g., "walking" appears in multiple categories)

### Security

- Password-based authentication with Lucia Auth
- Session-based authorization
- SQLite database with per-user data isolation
- CSRF protection via session tokens

---

See [design/roadmap.md](design/roadmap.md) for full roadmap.
