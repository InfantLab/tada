# Ta-Da! Roadmap

What's coming next. For what shipped, see [CHANGELOG.md](CHANGELOG.md) and the individual release notes.

**Current:** v0.8.1 (web + native Android, Dec 2026) | **Remaining v0.8.x polish:** `/categories` overhaul | **Then:** v0.9.0 — features & alpha testers

---

## Where we are — v0.7.5

Web app and release-signed Android build, both working. Bells fire reliably with the screen locked, FCM and voice capture work on Android, and there is an offline write queue: GETs fall back to an IndexedDB cache, and a failed `POST /api/entries` is queued and replayed when the network returns ("Synced N offline entries").

Six months of daily use say the plumbing is fine and the surface isn't. The home page's top half gets skipped, rhythms have quietly died because nothing on the front page mentions them, and setting up a session feels like homework. Coding models are also far better than when most of these screens were written. So the plan changed: **redesign first, then invite alpha testers**, rather than asking testers to judge screens we already mean to replace.

**Parked until after v0.8.1** (login polish, Settings audit, and privacy policy naming Groq + OpenAI + Firebase + photos shipped in v0.8.1): Google Play closed testing ([`docs/dev/play-console-beta-guide.md`](docs/dev/play-console-beta-guide.md)); hide the Stripe upgrade on Android (Play Billing policy); silence the two Play Console AAB warnings in `app/android/app/build.gradle` (`ndk.debugSymbolLevel = 'FULL'` for native debug symbols, and evaluate enabling R8/ProGuard `minifyEnabled true` + deobfuscation mapping); foreground service for sessions (not built; FGS permissions are out of the manifest until it is).

---

## Next — v0.8.0: Look and Feel

**Goal:** every main screen fits on one phone screen, leads with what you actually tap, and uses icons and emoji instead of dropdowns and numbers. Same data model; no new entry types. One new capability, photos, because it is what would make moments joyful.

### Foundations (do first — everything else is restyled on top)

- **Tailwind v4 — done (Dec 2026, unreleased).** Upgraded to `tailwindcss@4.3.5` + `@tailwindcss/vite`, dropped `@nuxtjs/tailwindcss` and `tailwind.config.ts`, migrated all Ta-Da! design tokens and class-based dark mode into `app/assets/css/main.css`, and added `@reference` to Vue `<style scoped>` blocks using `@apply`.
- **Session saved at the wrong time — fixed (Dec 2026, unreleased).** A 34-minute sit saved at 08:34 landed on the timeline at 08:34, not 08:00, because the timer sent no timestamp and the server defaulted to "now". The timer now sends the session's wall-clock start (kept through pause/resume and crash recovery). Same root cause, wider: any entry queued offline was stamped at *sync* time. `createEntry` now always stamps the time on the client.
- **Honest offline.** The queue exists; the UI doesn't say so. Needed: a quiet, persistent "offline" indicator in the layout; pages that fail to load say "you're offline, showing what's cached" instead of going blank or spinning; edits and deletes (not just creates) either queue or say plainly that they need a connection.
- **Better resume after a freeze.** The crash-recovery modal ("save 34 min and complete / resume / discard") works but is confusing when the app was merely backgrounded. Resume silently when the draft is recent and the session is plausibly still running; ask only when it is genuinely ambiguous.

### Timeline (home) — done (Dec 2026, unreleased)

The timeline itself — including each day's interactive `TimelineStrip` — works and stays. The section above it is now rebuilt (`RollingWeekGlance`, `RhythmDeck`, `TimelineFilterSheet`, and shared `timePassage.ts` chapter/gap dividers):

- **Keep the TA-DA! logo** top-left in a lean single-row header alongside the quiet offline pill (when disconnected) and a single search/filter icon.
- **Hide the filters.** Zoom toggle, category filter and search collapse behind that one button in the header. Default view is just the glance card, rhythms deck, and timeline.
- **Rolling last 7 days — two live-toggleable views** (replacing the journey badge's totals):
  - **Tidepool emoji cloud** — organic floating emoji sized by presence over the rolling last 7 days (tap an emoji to filter by practice) with a slim 7-day dot rail beneath.
  - **7 stacked daily `TimelineStrip` rows** — reuses the existing 24h bar-and-emoji strip across the last 7 days with subtle `6a · 12p · 6p` guides so your circadian pattern reads at a glance; tap a row to filter that day or an emoji to filter that practice.
- **Actionable rhythms deck.** One compact horizontal row (~76px) showing up to the top 4 rhythms (quiet rhythms needing a gentle nudge first, then most active), each with emoji, 7-day chain, gentle state ("3 days quiet"), and a direct one-tap ▶ launch button.
- **Keep each day's daily `TimelineStrip`** under every date heading in the feed, interactive (tap an emoji to highlight/jump to its entry card). Ourmoji banner and onboarding card stay as self-gating extras.

### Sessions — done (Dec 2026, unreleased)

Shipped with `PresetDock`, preset-owned `PresetSettingsDrawer` below the timer on both mobile and web, separated Category → Type selection, visual bell track, and quiet freeze recovery (`useSessionRecovery`).

- **Responsive preset dock on top.** Large icon tiles using each preset's real category/subcategory emoji (no more identical `⏱️`): 5 pinned favourites + `More` on phone, expanding to 8+ across on tablet and desktop.
- **Settings clearly belong to the chosen preset**: preset chosen first, its settings tucked beneath it as "<Preset> settings", collapsed by default on mobile (side-by-side on desktop), with an explicit "Update <preset> / Save new" bar when tweaked.
- **Less homework in the settings:** category and activity as emoji chips, open-ended vs. timed blocks with a tactile stepper + visual bell-track preview, and bells as tappable sound chips with audio preview.

### Tally — done (Dec 2026, unreleased)

Shipped with emoji-first `ActionDock`, circular `PlayfulCounter`, Category → nested Type tray with inline `＋ Add type`, canonical name normalisation, photo capture, and time-passage chapters.

- **Lead with your regular actions** as big tap targets (the shortcuts that exist now, made primary); typing a name or voice is the fallback.
- **A more playful counter** — big number with tap/hold/swipe to change, instead of a form field.
- **Inline subcategory creation** right inside Tally's new-type panel (people tally all kinds of things) + **canonical name normalisation** so punctuation/hyphen variants (`press-ups` vs `press ups`) don't split counts or duplicate shortcuts across history and rhythms.
- Photos (see below).

### Moments & Photos — photos done (Dec 2026, unreleased)

Already the nicest screen; keep it simple.

- **Photos across Moments, Tallies, Ta-Da!, Quick Entry, Entry Edit, and Timeline — done.** Client-side `<canvas>` resizing (1600px JPEG + 400px thumbnail), authenticated multipart upload/list/stream/delete routes (`/api/attachments`), persistent storage beside SQLite (`/data/uploads/<userId>/`), `PhotoPickerStrip`, and upgraded `AttachmentGallery` with lightbox and card strips.

### Rhythms — done (Dec 2026, unreleased)

- **Condensed living-season cards** (`RhythmCard` + shared `rhythmState.ts` with Home's `RhythmDeck`): generous emoji tile (custom → Type → Category → `⚡` for Ta-Da!), honest seasonal state (`In flow` / `Gentle nudge` / `Resting`), 14-day rolling pulse strip, and direct one-tap `▶` launch.
- **Resting drawer (14+ days quiet):** Dormant rhythms tuck quietly into a collapsed "Resting" section at the bottom instead of displaying empty zero-bar charts; tapping any rhythm opens the full archaeology drill-down (28-day bar chart, year heatmap + day popover/backfill, chain tabs, encouragement).

### Settings & Categories

- **Category & subcategory editing overhaul (`/categories`).** The current editor is clumsy and has a persistence bug (`customSubcategories` is dropped by `PUT /api/preferences`). Overhaul it to match the v0.8 Category → Type visual language, persist custom types cleanly via `customCategories`, and add canonical activity name deduplication/merging (e.g. merging `press-ups` and `press ups`).
- **Settings audit.** Largely fine; light audit. Group into fewer sections, move rarely-used ones under "Advanced", check every toggle still does something. Help is fine as is.

### Not in scope for v0.8.0

Ourmoji (a private feature for two people; leave alone). New entry types. Anything in "Candidates" below.

---

## Then — v0.9.0: Features, and alpha testers

Start Google Play closed testing and the parked v0.7.x items once v0.8.0 is in daily use. Candidate features, still uncommitted (honest note: none of them currently excite; re-rank after v0.8.0):

- **Random-interval pings (Reporter-style).** Opt-in prompts asking "what are you doing?" at random times. Unblocked by reliable notifications.
- **Health Connect / Apple Health (minimal).** Meditation minutes, both directions.
- **Lead with Wins on the landing page**, and **sign-up → first win in under 60 seconds** (pre-seeded example win). Matters once there are users other than Caspar.
- **Full offline-first sync.** Edits/deletes queued, optimistic UI, conflict handling on reconnect — the rest of what v0.8.0's "honest offline" starts.

---

## Later — v1.0+

### Daily Rituals (Plugin)

User-defined lightweight daily rituals inspired by Ourmoji and reflective journaling.

- Ritual template builder (name, cadence, prompt style, completion type)
- Prompt-driven rituals: morning pages, evening reflection, gratitude, intention setting
- "Fortune" ritual type (Ourmoji-style daily draw + short reflection prompt)
- Ritual cards on Home/Timeline with one-tap "begin" and "complete" actions
- Optional ritual reminders with quiet-hours support (opt-in only)
- Ritual history + streaks with graceful-chain framing (never punitive)
- Shareable ritual presets (private by default, import/export optional)

### AI Insights (Plugin, with Guardrails)

Private, opt-in AI analysis. All features off by default.

- Pattern recognition (weekly/monthly rhythms)
- Gentle observations: "You tend to meditate more on weekends"
- Correlation hints: "Sleep quality seems better after evening meditation"
- Identity reinforcement: "You've been consistent as a meditator this month"
- Granular opt-in per insight type

### Celestial Calendar (Plugin)

Optional "magic" layer, completely invisible to those who don't want it.

- Moon phase display and tracking
- Lunar calendar integration (new moon, full moon, quarters)
- Celestial data in entry metadata (moon phase when entry was created)
- Ritual timing suggestions (opt-in)

### External Integrations

Built on the sync provider framework (Obsidian integration already shipped):

- Strava sync provider (one-way ingest of runs/rides)
- Apple Health / Google Fit (meditation minutes) — see v0.9.0 candidate above
- Day One / journaling app sync
- IFTTT / Zapier webhooks
- Calendar integration (schedule ritual times)

### Notifications & Email

- Quiet hours and frequency controls for push notifications
- Journey milestone emails: "You've reached Building stage in Meditation!"
- Anniversary emails: "You've been with Ta-Da! for 1 year!"
- Dedicated support@tada.living email

### iOS

Waiting on revenue to cover the $99/yr Apple developer cost. The Capacitor architecture (v0.7.0) makes this straightforward once the cost is justified.

---

## Entry Type Ideas

The unified Entry model supports any `type` string. Adding new types needs no schema migration.

**Current core types:** `timed`, `tada`, `moment`, `tally`, `rhythm`

**Future candidates (as plugins):**

- `sync` — Synchronicity, meaningful coincidence
- `insight` — Sudden understanding, aha moment
- `exercise` — Workout, run, yoga
- `sleep` — Sleep log with quality rating
- `practice` — Music, art, skill practice
- `create` — Made something (art, code, writing)

---

## Ideas Parking Lot

- **Gamification** — Achievements, levels (careful: might conflict with philosophy)
- **Focus mode** — Block distractions during timer
- **Configurable Home Screen** — Widget-based dashboard layout
- **Practice Links** — "Return to this practice" quick-launch, frequency stats
- **Magic Moments** — Pattern view over time, timeline visualisation
- **Smarter Conflict Resolution** — Multi-select, category-aware, preview, merge
- **Blog posts** — "The Four Seasons of Practice", "Your Data, Your Practice", "Moments, Not Metrics"
- **Bug Reporter Enhancements** — Attach screenshot, automatic context (user ID, version, recent actions — with consent), status tracking UI

---

## Non-Goals

Things we're explicitly _not_ building:

- **Social network** — This is personal, not social
- **Rhythm prescriptions** — We don't tell you what to do
- **Countdown timers** — We count up, celebrating what you did
- **Streaks as punishment** — Missing a day isn't failure
- **Notifications spam** — Minimal, user-controlled only
- **Monetization dark patterns** — No ads, no selling data
- **Feature bloat** — Simple > comprehensive
- **Ourmoji external promotion** — Gated, experimental, tone-mismatched with the main pitch; keep as a feature-flagged subscriber curiosity only

---

_Last updated: 19 December 2026_
