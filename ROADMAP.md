# Ta-Da! Roadmap

What's coming next. For what shipped, see [CHANGELOG.md](../CHANGELOG.md) and the individual release notes.

**Current:** v0.6.1 web (March 2026) | **In progress:** v0.7.x — Native Android (v0.7.5), pending Google Play closed testing

---

## Now — v0.7.0: Native Android + PWA Hardening

**Why now:** Session bells don't fire reliably when the phone is locked or the app is backgrounded. This is the UX blocker for any marketing push, and the gap that separates Ta-Da! from Insight Timer / Calm on the meditation flow.

**Two halves, sharing most of the codebase:**

1. **PWA hardening** — service-worker-scheduled bell notifications, recovery UX on visibility change, screen-off mode toggle. Benefits all users immediately.
2. **Capacitor Android** — wraps the existing Nuxt frontend; adds local notifications + foreground service for sessions; ships to Google Play and F-Droid.

**Status (Nov 2026, v0.7.5):** Built and release-signed via CI. FCM and offline sync working. v0.7.5 fixes double/late bells (native notification + in-page audio both rang) and Android voice capture (Web Speech fought MediaRecorder for the mic; Android now records → Whisper). Next: Google Play closed testing — follow [`docs/dev/play-console-beta-guide.md`](../docs/dev/play-console-beta-guide.md).

**Still open for v0.7.x:** foreground service for sessions (Phase 4.2, not built — FGS permissions removed from manifest until it is); privacy policy must name Groq + Firebase before Play review; decide whether to hide Stripe upgrade on Android (Play Billing policy).

**Explicit non-goals for v0.7.0:**
- iOS native (waiting on revenue to cover $99/yr Apple developer cost)
- Full offline entry sync (separate problem; defer to v0.8.0+)
- Tablet UI / Wear OS

**Full plan:** [`docs/archive/plans/native-android.md`](docs/archive/plans/native-android.md) — see [`docs/dev/android-build-handover.md`](docs/dev/android-build-handover.md)

---

## Next — v0.8.0: Features & Integrations

Target: 2026 Q3–Q4. Theme TBD — prioritise from candidates below once v0.7.0 is in closed testing.

### Candidate features (not committed)

Surfaced from the May 2026 product/positioning review. Promote into a versioned theme when prioritised.

- **Random-interval pings (Reporter-style).** Opt-in mode that prompts "what are you doing?" at random intervals to surface entries you'd otherwise miss. Philosophically aligned with "noticing your life as you live it." Was blocked behind reliable notifications — now unblocked.
- **Apple Health / Health Connect integration (minimal).** Meditation minutes, both directions. Plum Village does this; lowers friction. Unblocked since we have the native Android wrapper.
- **Lead with Wins on the homepage.** The `/tada` voice-first wins flow is the strongest unique entry point and the one that demos the moat. Current homepage emphasises generic timer screens. UX/copy work, not a versioned theme.
- **Sign-up → first win in <60 seconds.** Most life-logger churn happens at the empty state. Pre-seed an example win that gracefully replaces itself. Onboarding work.
- **Full offline-first entry queue.** Today the PWA is "offline-resilient" — cached pages render, a running timer keeps ticking — but creating, editing, or syncing entries requires the network. Doing this properly means IndexedDB-backed entry queueing, background sync, optimistic-update UI, and conflict handling on reconnect. Not a quick win — schedule as its own theme.
- **Tailwind v4 upgrade.** Deferred from v0.5.0 — @nuxtjs/tailwindcss module was not yet compatible. Revisit.

---

## Later — v0.9.0+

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
- Apple Health / Google Fit (meditation minutes) — see v0.8.0 candidate above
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

_Last updated: June 2026_
