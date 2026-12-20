<p align="center">
  <img src="https://raw.githubusercontent.com/InfantLab/tada/main/app/public/icons/tada-logotype.png" alt="TA-DA" width="300" />
</p>

# ⚡ Ta-da!

**Track Activities, Discover Achievements** — A personal lifelogger for meditation, rhythms, dreams, and accomplishments.

Ta-Da! is an open-source Progressive Web App (PWA) that helps you notice and celebrate your life. Rather than prescribing what you _should_ do, Ta-Da! helps you observe what you actually _did_ — swapping the anxiety-inducing todo list into a celebration of accomplishment.

> _"We don't want to tell people what they should be doing. We want to help them notice what they actually did, and help them feel good about it."_

<p align="center">
  <img src="design/screens/tada-screens.png" alt="Ta-Da! app screens" width="800" />
</p>

## Philosophy

Ta-Da! inverts the traditional productivity mindset:

- **Noticing, not tracking** — Observe your life without judgment
- **Celebration, not obligation** — Turn todos into "Ta-Da!"s
- **Identity over streaks** — You're a meditator, not a streak maintainer
- **Graceful chains** — Missing a day isn't failure
- **Data ownership** — Your life data belongs to you, always exportable

Read more: [design/philosophy.md](design/philosophy.md)

## Modules

Ta-Da! is built around a **modular architecture** — each feature is a self-contained module that registers itself with a central registry. This makes the system extensible: add new entry types, importers, exporters, or sync providers without touching core code.

See [docs/modules/](docs/modules/README.md) for in-depth documentation of each module, or [MODULES.md](MODULES.md) for the developer guide on creating new modules.

---

### [Timeline](docs/modules/timeline.md)

<img src="design/screens/tada-screen-timeline.png" alt="Timeline view" width="280" align="right" />

Your life at a glance. The home screen opens with a **rolling 7-day glance** (toggle live between an organic Tidepool emoji cloud and 7 stacked daily timeline strips), an **actionable Rhythms deck** with one-tap `▶` launch, and a chronological feed with interactive 24-hour day strips and clear time-passage chapters.

Filters, text search, and Day/Week/Month/Year zoom levels tuck cleanly behind a single button in the header.

**Key features:** Rolling 7-day Cloud/Strips glance, Home Rhythms deck, interactive daily strips, time-passage chapters & gap dividers, photo thumbnails, honest offline indicator

<br clear="right"/>

---

### [Ta-Da! Wins](docs/modules/tada.md)

<img src="design/screens/Tada-screen-tada.png" alt="Ta-Da! wins" width="280" align="right" />

Celebrate accomplishments as they happen on one clean screen. Every Ta-Da! defaults to `⚡` so wins stand out immediately on your timeline, with optional emoji customisation, collapsible Category · Type & Details controls, and up to 4 photo attachments.

Capture wins by typing (one per line for multi-Ta-Da mode) or speaking naturally — voice input extracts and structures multiple ta-das from a single sentence.

**Module:** `app/modules/entry-types/tada/` · **Type:** `tada`

<br clear="right"/>

---

### [Moments](docs/modules/moments.md)

<img src="design/screens/tada-screen-moments.png" alt="Moments journal" width="280" align="right" />

A calm space for dreams, magic, gratitude, and reflections. Pick from four emoji-first flavours (Journal, Magic, Dream with vividness & lucid markers, or Gratitude), attach up to 4 photos (including photo-only moments) with full-screen lightbox viewing, or speak naturally with voice input that can also pull out ta-das from your reflections.

**Module:** `app/modules/entry-types/moment/` · **Type:** `moment`

<br clear="right"/>

---

### [Sessions](docs/modules/sessions.md)

<img src="design/screens/tada-screen-timer.png" alt="Sessions timer" width="280" align="right" />

A timer for meditation and focused practices. Pick a favourite from the responsive **visual Preset Dock**, start counting up from your true wall-clock start time, and adjust category, type, cadence, or interval bells in the preset-owned settings drawer below the timer.

Supports unlimited and timed blocks, warm-up countdown, bell previews, practice links, and quiet freeze/background recovery so you never lose a session.

**Module:** `app/modules/entry-types/timed/` · **Type:** `timed`

<br clear="right"/>

---

### [Tally](docs/modules/tally.md)

<img src="design/screens/tada-screen-tally.png" alt="Tally counter" width="280" align="right" />

Visual-first counting for anything discrete — press-ups, kettlebells, glasses of water, pages read. Lead with your regular actions in the emoji **Action Dock**, dial counts with the **Playful Counter** (tap, swipe, hold, quick-jump, or exact edit), add custom types inline, attach optional photos, or capture batches by voice.

**Module:** `app/modules/entry-types/tally/` · **Type:** `tally`

<br clear="right"/>

---

### [Rhythms](docs/modules/rhythms.md)

<img src="design/screens/tada-screen-rhythm.png" alt="Rhythms tracker" width="280" align="right" />

Graceful chains that celebrate consistency without punishing breaks. Overview cards show a **14-day rolling pulse strip**, living seasonal state (**In flow**, **Gentle nudge**, or tucked into a collapsed **Resting** drawer after 14+ quiet days), and a direct `▶` launch button.

Tap any rhythm to drill into its 28-day bar chart, interactive year heatmap with day backfill, five graceful chain types (Daily, 5×/Week, 3×/Week, 1×/Week, 4×/Month), journey stages (Beginning → Being), and identity encouragement.

**Module:** `app/pages/rhythms.vue` · `app/utils/rhythmState.ts`

<br clear="right"/>

---

## More Features

- **📷 Photo Attachments** — Attach up to 4 photos to Moments, Ta-Da! wins, Tallies, and Quick Entries with automatic resizing, thumbnails, and lightbox
- **🎤 Voice Input** — Speak naturally; AI extracts and structures entries automatically
- **📥 CSV Import** — Import from Insight Timer and other apps with custom field mapping
- **📤 Multi-Format Export** — JSON, CSV, Markdown, Obsidian (daily/weekly/monthly)
- **🔄 Sync Providers** — Bidirectional sync with Obsidian vaults (extensible to other services)
- **❓ Help System** — Searchable FAQ and contextual help panels
- **📰 Blog** — Philosophy articles on mindful tracking
- **📱 PWA & Android** — Installable PWA + Capacitor Android shell, honest offline queue, native bell alarms
- **🔒 Self-Hosted** — Your data stays yours; Docker / CapRover one-liner deployment

### REST API v1

- **🔌 24 Endpoints** across 7 user stories
- **🔑 API Key Management** with granular permissions
- **🪝 Webhooks** with HMAC-SHA256 signing and auto-retry
- **🔍 Pattern Discovery** — Automated correlation detection with statistical analysis
- **⚡ Rate Limiting** with configurable limits

See [docs/tada-api/API-SPECIFICATION.md](docs/tada-api/API-SPECIFICATION.md) for the complete API reference.

## Architecture

Ta-Da! uses a **unified Entry model** — everything is an entry. No separate tables for meditations, dreams, or wins — just one flexible `entries` table with type, category, and subcategory fields. Rhythms are aggregation queries over entries, not separate data.

**Why?** Simplicity. One data model, one API, infinite flexibility. Add new activity types without schema migrations.

### Module System

The architecture follows a **self-registering module pattern**:

```
app/
  types/           # Interfaces (EntryTypeDefinition, DataImporter, DataExporter, SyncProvider)
  registry/        # Central registries (entry types, importers, exporters, sync providers)
  modules/
    entry-types/   # One directory per type (tada, timed, tally, moment, ...)
    importers/     # CSV generic, Insight Timer, ...
    exporters/     # JSON, CSV, Markdown, Obsidian
    sync-providers/# Obsidian vault sync, ...
  plugins/
    modules.client.ts  # Auto-imports all modules
```

Each module defines its metadata and calls `registerEntryType()` / `registerImporter()` / etc. on import. Zero core code changes needed to add a new module.

See [MODULES.md](MODULES.md) for the developer guide and [design/modularity.md](design/modularity.md) for the design decision.

## Tech Stack

- **Framework:** [Nuxt 3.15.1](https://nuxt.com/) + Vue 3 + TypeScript
- **Database:** SQLite via [Drizzle ORM](https://orm.drizzle.team/)
- **Authentication:** [Lucia Auth v3](https://lucia-auth.com/)
- **PWA:** [@vite-pwa/nuxt](https://vite-pwa-org.netlify.app/frameworks/nuxt.html)
- **Styling:** [Tailwind CSS](https://tailwindcss.com/)
- **Runtime:** [Bun 1.3.5](https://bun.sh/)
- **Container:** Docker with Alpine Linux

**Why these choices?** See [design/decisions.md](design/decisions.md)

## Entry Ontology

A flexible three-level classification system for all life activities:

```
Type (behavior)  →  Category (domain)  →  Subcategory (specific)
    ↓                     ↓                        ↓
  "timed"          "mindfulness"              "sitting"
  "tada"           "accomplishment"              "work"
  "tally"          "movement"                 "push-ups"
  "moment"         "journal"                  "dream"
```

Types define behavior (how it's recorded), categories enable grouping (life domains), subcategories provide specificity. All are open strings — add your own without touching code.

Read more: [design/ontology.md](design/ontology.md)

## Quick Start

### For Users

**Docker (Recommended):**

```bash
docker compose up -d
```

Visit `http://localhost:3000`, create an account, and start logging!

**Data Location:** `/data/db.sqlite` in container (mount as volume for persistence)

### For Developers

```bash
git clone https://github.com/InfantLab/Ta-Da!.git
cd Ta-Da!/app
bun install
bun run dev
```

Development server runs on `http://localhost:3000` with hot reload.

See [docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md) for complete setup and [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md) for architecture overview.

## Development

**Commands:**

```bash
bun run dev          # Start dev server (:3000)
bun run lint:fix     # Auto-fix code style
bun run typecheck    # Type check
bun run db:generate  # Generate migrations
bun run db:migrate   # Apply migrations
bun run db:studio    # Database UI (:4983)
```

**CI/CD:**

- ✅ ESLint + TypeScript checks on every push
- ✅ Automated tests (when written)
- ✅ Docker image build and push to GHCR on merge to `main`

See [docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md) for full development workflow.

## Roadmap

**Current:** v0.4.0 (Cloud Platform) ✅ — Shipped February 2026!
- Cloud service at [tada.living](https://tada.living)
- Expanded ontology (10 categories)
- Gentle onboarding and help system
- GDPR compliance (privacy, terms, DPA, data deletion)
- Philosophy blog and newsletter

**Next:** v0.5.0 (Q4 2026) — Rituals, celestial events, AI insights

**Future:** v0.6.0+ — Integrations (Obsidian, Apple Health, Zapier)

See [ROADMAP.md](ROADMAP.md) and [CHANGELOG.md](CHANGELOG.md) for details.

## Resources

### Documentation

- **📚 [Documentation Index](docs/README.md)** — Complete docs overview
- **🚀 [Deployment Guide](docs/DEPLOYMENT.md)** — Deploy to CapRover, Docker, or manual
- **🔌 [REST API v1](docs/tada-api/API-SPECIFICATION.md)** — Complete API reference (24 endpoints)
- **📖 [Developer Guide](docs/DEVELOPER_GUIDE.md)** — Development setup
- **🧪 [Testing Guide](docs/testing/TESTING.md)** — Testing best practices
- **🏗️ [Architecture](docs/PROJECT_STRUCTURE.md)** — Codebase structure
- **🧩 [Module Guide](MODULES.md)** — Creating new modules

### Design

- **🎯 [Philosophy](design/philosophy.md)** — Design principles
- **🎨 [Visual Design](design/visual%20design.md)** — UI/UX guidelines
- **📊 [Ontology](design/ontology.md)** — Entry type system
- **🧩 [Modularity](design/modularity.md)** — Module architecture decision
- **🗺️ [Roadmap](ROADMAP.md)** — Future plans

### Other

- **🤖 [AI Agent Guide](AGENTS.md)** — For AI assistants
- **📝 [Changelog](CHANGELOG.md)** — Version history
- **📦 [Repository](https://github.com/InfantLab/Ta-Da!)** — Source code

## Contributing

We welcome contributions! Quick checklist:

1. ✅ Read [design/philosophy.md](design/philosophy.md) — Understand the "why"
2. ✅ Check [ROADMAP.md](ROADMAP.md) — See what's planned
3. ✅ Read [MODULES.md](MODULES.md) — Understand the module system
4. ✅ Follow conventional commits — `feat:`, `fix:`, `docs:`, etc.
5. ✅ Update docs if changing behavior
6. ✅ Open an issue first for major changes

See [docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md) for detailed contribution guidelines.

## License

[AGPL-3.0](LICENSE) — Free to use, modify, and self-host. Contributions welcome!

---

_Ta-Da! is an anagram of "data" — your life's data belongs to you._ ⚡
