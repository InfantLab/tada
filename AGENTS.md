# Ta-Da! — Agent Instructions

> **Ta-Da!** is a personal lifelogger — celebrating what you've accomplished rather than dreading what remains. The name is an inversion of the todo list.

---

## 🧠 Project Context (READ FIRST)

### What Is Ta-Da!?

Ta-Da! unifies activity tracking, rhythm discovery, journaling, and accomplishment capture. It answers:

1. **"What have I done?"** — The accomplishment record
2. **"Who am I becoming?"** — The pattern recognition
3. **"What do I want to remember?"** — The memory keeper

**It's not about productivity — it's about noticing your own life while you're living it.**

### The Six Main Pages

| Page         | Route       | Purpose                                 | Entry Type |
| ------------ | ----------- | --------------------------------------- | ---------- |
| **Timeline** | `/`         | Chronological feed of all entries       | All        |
| **Ta-Da!**   | `/tada`     | Celebrate wins & accomplishments        | `tada`     |
| **Moments**  | `/moments`  | Dreams, reflections, magic moments      | `moment`   |
| **Sessions** | `/sessions` | Timed activities (meditation, practice) | `timed`    |
| **Tally**    | `/tally`    | Count-based (reps, glasses of water)    | `tally`    |
| **Rhythms**  | `/rhythms`  | Habit tracking with graceful chains     | Views      |

### Unified Entry Model

Everything is an `Entry` with flexible metadata:

- **Type** = capture behavior (`timed`, `tada`, `moment`, `tally`)
- **Category** = life domain (`mindfulness`, `accomplishment`, `creative`, `movement`)
- **Subcategory** = specific activity (`sitting`, `work`, `piano`, `push-ups`)
- **Data** = type-specific JSONB payload (open schema)

Types and categories are **open strings** — just use them, no enum changes needed.

### Key Design Principles

- **Timers count UP** — A UI detail, not a selling point: keep it out of marketing copy (see "Selling Ta-Da!" in design/STYLE_GUIDE.md)
- **Chains bend, not break** — Miss a day? Suggest easier tier, don't show broken streak
- **Minimize friction** — One tap starts recording, no confirmation dialogs
- **Identity over behavior** — "You're becoming a meditator" not "47 sessions logged"

### Design Documents (Read Before Major Changes)

| Document                                     | Purpose                                     |
| -------------------------------------------- | ------------------------------------------- |
| [design/SDR.md](design/SDR.md)               | Software requirements — THE source of truth |
| [design/philosophy.md](design/philosophy.md) | Vision, principles, tone                    |
| [design/ontology.md](design/ontology.md)     | Entry types, categories, emojis             |
| [ROADMAP.md](ROADMAP.md)       | Feature roadmap by version                  |

### Current Version: v0.8.0 (in progress, Tailwind CSS v4)

See [ROADMAP.md](ROADMAP.md) and [design/decisions.md](design/decisions.md) for full details. Key features:

- v0.8.0 look & feel: rolling 7-day Cloud/Strips glance, Home RhythmDeck, Filter sheet, responsive Sessions PresetDock & preset-owned settings drawer, visual Tally ActionDock & PlayfulCounter, single-screen Ta-Da! (`⚡` default), spruced-up Moments, and living-season Rhythms with 14-day pulse strips + Resting drawer
- Photo attachments across Moments, Ta-Da!, Tallies, Quick Entry, Entry Edit, and Timeline (`/data/uploads/<userId>/`, client-side resizing + thumbnails, lightbox)
- Unified time-passage chapters & `⏳` gap dividers across all chronological lists (`app/utils/timePassage.ts`)
- Voice input across all entry pages (Ta-Da!, Moments, Tally, Sessions) + Capacitor Android shell & offline queue

---

## 🚫 CRITICAL - NEVER DO THIS

- **❌ NEVER write large files in one go** — LLM output limits cause truncation. Break into sections: create file with first section, then append remaining sections with separate edits.
- **❌ NEVER run `bun run dev`** — The user controls the dev server. It runs on :3000. Don't start, restart, or modify it.
- **❌ NEVER run `bun run test`** — It blocks the terminal waiting for interactive quit. Use VS Code Test Explorer, `runTests` tool, or add `--run` flag for non-interactive mode.
- **❌ NEVER run `sqlite3`** — sqlite3 CLI is not installed. Use `bun run db:studio` for DB UI or inspect via drizzle migrations.
- **❌ NEVER commit automatically** — Wait for the user to explicitly say "commit" or "commit this" before running git commit.
- **❌ Create documentation sparingly** — Only create documentation when there are major changes in function. Strongly favour updating existing files in /docs folder.
- **❌ NEVER use interactive commands** — Always use `--run`, `--reporter=dot`, or similar flags to prevent commands from waiting for user input.

## 🔴 PRODUCTION DATA PROTECTION - READ BEFORE MODIFYING DOCKERFILE

**Changing these paths WILL cause permanent data loss in production:**

- **❌ NEVER change `DATABASE_URL`** in Dockerfile — Must be `file:/data/db.sqlite`
- **❌ NEVER change the data directory path** — Must be `/data`, not `/app/data` or anything else
- **❌ NEVER modify persistent volume paths** without checking `docs/DEPLOY_CAPROVER.md`

**Why `/data` and not `/app/data`?**

- CapRover mounts host directory `/var/lib/caprover/appsdata/tadata` to container path `/data`
- The `/app` directory is ephemeral (rebuilt on each deploy)
- The `/data` directory persists across container rebuilds

**Before ANY Dockerfile changes:**

1. Check `docs/DEPLOY_CAPROVER.md` for current production configuration
2. Verify the DATABASE_URL path matches CapRover's "Path in App" setting
3. If unsure, ASK the user before making changes

**If you accidentally change database paths:**

- Data may still exist on host at `/var/lib/caprover/appsdata/tadata/db.sqlite`
- Revert the path change and redeploy to recover

## Code Style

- **Quotes:** `"` not `'`
- **Semicolons:** Required
- **Types:** Never `any` (use `unknown` + guards)
- **`$fetch` calls:** Always use explicit type: `$fetch<Type>("/api/...")` — untyped calls cause CI failures
- **Strictness:** All code must pass TypeScript strict mode (no ts-ignore, proper null checks)
- **Logging:** `createLogger()` not `console.log`

## Don't

- ❌ Launch dev server (user has it on :3000)
- ❌ Use `any` type
- ❌ Use Bun APIs in server code (production is Node 20)
- ❌ Create test scripts in root - use `scripts/`
- ❌ Create excessive documentation
- ❌ Auto-commit changes (wait for explicit instruction)
- ❌ Create markdown summary files in root

## Project

- **Stack:** Nuxt 3 + Vue 3 + TypeScript + Bun + SQLite/Drizzle
- **Dir:** Always `cd app` before commands
- **Docs:** `design/SDR.md` (requirements), `design/ontology.md` (entry types)
- **New docs:** If explicitly requested, put in `docs/` folder, not root

### Key Files

| File                                | Purpose                                     |
| ----------------------------------- | ------------------------------------------- |
| `app/server/db/schema.ts`           | Database schema (entries, users, rhythms)   |
| `app/utils/categoryDefaults.ts`     | Ontology: categories, subcategories, emojis |
| `app/layouts/default.vue`           | Main layout with navigation                 |
| `app/composables/useEntryEngine.ts` | Entry CRUD operations                       |
| `app/composables/useEntrySave.ts`   | Voice/batch entry creation                  |

### Project Structure

```
tada/
├── app/                    # Nuxt 3 application
│   ├── pages/              # File-based routing
│   │   ├── index.vue       # Timeline (/)
│   │   ├── tada/           # Ta-Da! (/tada, /tada/history)
│   │   ├── moments.vue     # Moments (/moments)
│   │   ├── sessions.vue    # Sessions (/sessions)
│   │   ├── tally.vue       # Tally (/tally)
│   │   └── rhythms.vue     # Rhythms (/rhythms)
│   ├── components/         # Vue components
│   │   └── voice/          # Voice recording components
│   ├── composables/        # Vue composables (shared logic)
│   ├── server/             # Nitro server
│   │   ├── api/            # REST endpoints
│   │   └── db/             # Drizzle schema & migrations
│   └── utils/              # Client utilities
├── design/                 # Design documents (SDR, philosophy, ontology)
├── docs/                   # Developer documentation
└── docs/specs/             # Shipped feature specifications
```

## Commands (File-Scoped)

```bash
# Always start here
cd app

# Check/fix single file (fast!)
bun run lint:fix path/to/file.ts
eslint --fix path/to/file.vue

# Project-wide (only when needed)
bun run lint:fix          # All files
bun run db:generate       # After schema change
bun run db:migrate        # Apply migrations
bun run db:studio         # DB UI on :4983

# ⚠️ TYPECHECK STRATEGY (slow - use sparingly!)
# Full typecheck takes 30-60 seconds. Use this strategy:
#
# 1. RELY ON DEV SERVER: The running Nuxt dev server shows type errors in terminal
# 2. USE VS CODE: Red squiggles show errors in real-time
# 3. USE get_errors TOOL: Check specific files for errors without running typecheck
# 4. BATCH TYPECHECKS: Run once per phase/commit, not after every file
#
# When to run full typecheck:
# - Before committing (required)
# - After schema.ts changes
# - After creating new API endpoints
# - When VS Code errors seem stale
#
# DO NOT run typecheck:
# - After every file edit
# - Multiple times in a row
# - Just to "verify" - trust VS Code and dev server

# ⚠️ IMPORTANT: Never run `bun run test` in CLI - it blocks terminal!
# Use VS Code Test Explorer or runTests tool with limits instead
```

## Error Management

The VS Code Problems panel has been configured for clarity:

- **Errors** (❌) block compilation - fix these first
- **Warnings** (⚠️) are suggestions - fix when convenient
- **Info** (ℹ️) are hints - optional improvements

**Filtering noise:**

- `skipLibCheck: true` suppresses third-party module errors
- PWA modules have type stubs in `types/pwa-icons.d.ts`
- Node modules excluded from diagnostics

**Using the Problems panel:**

- Click error to jump to location
- Right-click → "Copy" to copy error text
- Right-click → "Copy Message" for just the message
- Filter by severity using the toolbar icons
- Use search box to filter by keyword
- `Cmd/Ctrl+Shift+M` to toggle panel

**When errors are overwhelming:**

1. Run `bun run typecheck` to see actual TS errors
2. Fix errors in production code first (not node_modules)
3. Use `// @ts-expect-error` with explanation for unavoidable issues

## Testing

**Current status:** 361+ unit tests passing. Integration tests with @nuxt/test-utils/e2e in `tests/api/` and `tests/integration/`. Full auth/import integration tests planned for v0.4.0.

- Unit tests: Co-locate with source (`utils/*.test.ts`)
- Integration tests: `tests/api/*.test.ts` (use @nuxt/test-utils/e2e)
- Never create test scripts in root
- See `app/tests/README.md` for examples

### Running Tests

```bash
cd app
bun run test                    # Run all tests
bun run test --watch            # Watch mode
bun run test:ui                 # Visual UI
bun run test:coverage           # Coverage report
```

### Test File Patterns

- **Unit tests:** `*.test.ts` co-located with source
- **E2E tests:** `tests/e2e/*.spec.ts`

Example locations:

- `server/api/entries.get.test.ts` — API endpoint tests
- `composables/useTimer.test.ts` — Composable logic tests
- `tests/e2e/timer-flow.spec.ts` — Full user flows

### Testing Philosophy

- **80%+ coverage target** for unit tests
- **Test critical user flows** with E2E (timer, entry creation)
- **Co-locate tests** with implementation when possible
- **Test behavior, not implementation** details

### Running Tests in CI

The CI pipeline runs in `.github/workflows/ci.yml`:

1. `bun install --frozen-lockfile` — Reproducible installs
2. `bun run lint` — Must pass
3. `bunx nuxt prepare` — Generate types (critical!)
4. `bun run typecheck` — Must pass
5. `mkdir -p data` — Create SQLite directory
6. `bun run test:run` — Non-interactive test run
7. `bun run build` — Must succeed

### ⚠️ CI vs Local Differences (READ THIS)

**Why CI fails when local passes:**

1. **Missing `.nuxt/` types** — Local dev server runs `nuxt prepare` automatically. CI starts fresh.
   - Fix: CI runs `bunx nuxt prepare` before typecheck

2. **Missing `data/` directory** — SQLite can't create test.db if parent directory doesn't exist.
   - Fix: CI runs `mkdir -p data` before tests

3. **`$fetch` type inference** — Nuxt infers route types, causing "excessive stack depth" errors.
   - Fix: Always use explicit types: `$fetch<ResponseType>("/api/...")` or `$fetch<unknown>(...)` for fire-and-forget

**To test like CI locally:**

```bash
cd app
rm -rf .nuxt node_modules
bun install --frozen-lockfile
bunx nuxt prepare
bun run lint && bun run typecheck && bun run test:run
```

**Golden rule:** If adding new `$fetch` calls, always add explicit type parameter.

## PR Instructions

### Commit Message Format

Use **conventional commits:**

```
feat: add entry CRUD API endpoints
fix: handle null timestamps
docs: update testing guide
```

## Design Docs (Read Before Major Changes)

- `design/SDR.md` — Software requirements (THE source of truth)
- `design/philosophy.md` — Vision and principles
- `design/decisions.md` — Technical decisions
- `ROADMAP.md` — Feature roadmap

## Voice Input System (v0.3.0)

Voice input enables friction-free entry creation across all main pages.

### Voice by Page

| Page         | Voice Feature                                        | Component            |
| ------------ | ---------------------------------------------------- | -------------------- |
| **Ta-Da!**   | Speak accomplishments → LLM extracts multiple ta-das | `VoiceRecorder`      |
| **Moments**  | Quick voice capture for reflections                  | `VoiceRecorder`      |
| **Tally**    | Speak counts: "10 push-ups, 12 squats"               | `VoiceTallyRecorder` |
| **Sessions** | Post-session voice reflection                        | `VoiceRecorder`      |

### Voice Architecture

```
components/voice/
├── VoiceRecorder.vue       # Main recording UI (green mic → red stop)
├── VoiceTallyRecorder.vue  # Tally-specific wrapper

composables/
├── useVoiceCapture.ts      # MediaRecorder + audio levels
├── useTranscription.ts     # Web Speech API + Whisper fallback
├── useLLMStructure.ts      # Extract structured data from text
└── useVoiceSettings.ts     # API keys, preferences
```

### Voice API Endpoints

```
POST /api/voice/transcribe   # Whisper transcription (uses GROQ_API_KEY)
POST /api/structure/tadas    # LLM extraction of ta-das from text
POST /api/voice/validate-key # Validate user-provided API keys
```

### Voice UX Pattern (Consistent Across Pages)

1. **Green mic button** in header (hidden when recording)
2. **Click** → Shows voice panel AND starts recording (red stop button)
3. **Stop** → Transcription + LLM processing
4. **Review** → Edit extracted data before saving

## CSV Import Feature (v0.2.0+)

**Status:** 73% complete. See [`docs/archive/reports/CSV_IMPORT_COMPLETION_REVIEW.md`](docs/archive/reports/CSV_IMPORT_COMPLETION_REVIEW.md) for detailed analysis.

**Quick Reference:**

- **User Entry:** Visit `/import` or Settings → Import Data
- **Built-in Recipe:** Insight Timer automatically configured, just upload your CSV export
- **Custom Recipe:** Save your column mappings to reuse on future imports
- **Workflow:** File Upload → Column Mapping → Data Validation → Import

**API Endpoints:**

```
POST   /api/import/entries               # Perform bulk import (rate limited)
GET    /api/import/recipes               # List recipes (auto-creates Insight Timer)
POST   /api/import/recipes               # Save new recipe
GET    /api/import/recipes/[id]          # Get recipe details
DELETE /api/import/recipes/[id]          # Delete recipe
POST   /api/import/recipes/[id]/restore  # Restore previous version
GET    /api/import/logs                  # Import audit trail
```

**Parser Utilities:**

- `csvParser.ts`: parseCSV, detectDateFormat, parseDuration, parseDateTime, generateExternalId
- `columnDetection.ts`: Auto-detect entry fields with confidence scoring

**Database Tables:**

- `import_recipes` (id, userId, name, columnMapping, isBuiltIn, previousVersions)
- `import_logs` (id, userId, recipeId, status, totalRows, successfulRows, errors)

**Known Limitations:**

- ⚠️ Task 3.5: Timezone/date format selector UI not yet implemented (backend ready)
- ⚠️ Task 4.4: Recipe rollback UI controls missing (backend supports it)
- ⚠️ Task 5.4: E2E tests not yet written (recommend `@nuxt/test-utils`)

## Trust the Instructions

**New API endpoint:** Create `app/server/api/path.{get|post}.ts`, import `createLogger`, use types from `~/server/db/schema`

**New page:** Create `app/pages/name.vue` (route auto-generated)

**Schema change:** Edit `schema.ts` → `bun run db:generate` → `bun run db:migrate` → commit both

**New entry type:** Just use it! Types are open strings. Put type-specific data in `data` field.

**CSV import (v0.2.0+):** See `docs/archive/reports/CSV_IMPORT_COMPLETION_REVIEW.md` for full feature status. Quick facts:

- Page: `/import` with recipe selector and wizard
- Built-in Insight Timer recipe auto-created on first access
- Custom recipes saved with version history (up to 3 rollbacks)
- API: `POST /api/import/entries` with batching (500 rows/txn)
- Limits: 50MB files, 1 import/10 seconds per user, auto-deduplication
- Auto-detection: Date formats, durations, column mapping with confidence scoring
- Database: `import_recipes` and `import_logs` tables for recipes and audit trail
- See Task 3.5 status: Timezone/format selectors UI still needed

## Android (Capacitor)

The Android shell (`app/android/`) wraps the static Nuxt bundle. The devcontainer has **no Android SDK** — Gradle runs on the Windows host.

### Build cycle

```bash
# devcontainer
cd app && bun run android:sync    # nuxt generate + cap sync android

# Windows PowerShell
cd app\android && .\gradlew installDebug
```

### Capacitor fetch architecture — CRITICAL

The WebView origin is `https://app.tada.living`; the API server is `https://tada.living`. These are cross-origin.

**❌ NEVER set a global `baseURL` on `$fetch.create()`.**

Setting `$fetch.create({ baseURL: "https://tada.living" })` routes ALL `$fetch` calls — including Nuxt-internal `/_nuxt/builds/meta/` manifest checks — to `tada.living`. Once CORS on those paths works, the manifest returns a different build ID than the baked bundle and **Nuxt enters a reload loop that freezes the UI** (buttons grey on press but navigation never fires).

**✅ The correct pattern** — `api-client.client.ts` uses `onRequest` to scope `baseURL` to `/api/` paths only:

```ts
$fetch.create({
  onRequest({ request, options }) {
    const url = typeof request === "string" ? request : String(request);
    if (apiBase && url.startsWith("/api/")) {
      options.baseURL = apiBase;        // only API calls go to tada.living
      options.credentials = "include";  // cross-origin session cookie
    }
    // /_nuxt/* stays same-origin → app.tada.living (the local bundle)
  },
})
```

**❌ Never `await cachePut(...)`** inside an `onResponse` interceptor. `IDBTransaction.oncomplete` silently hangs on some Android WebView versions, causing `$fetch` to never resolve. Always fire-and-forget: `void cachePut(...).catch(() => {})`.

**`experimental.appManifest: false`** is set in `nuxt.config.ts` — the manifest check is meaningless for a baked bundle and was the original trigger for the reload loop. Do not re-enable it.

### WebView details

- Origin: `https://app.tada.living` — hostname in `capacitor.config.ts`
- API target: `https://tada.living` — set at `nuxt generate` time via `NUXT_PUBLIC_API_BASE_URL`
- Cookies: `SameSite=None; Secure` + `credentials:"include"` fetch + `Access-Control-Allow-Credentials: true`
- `setAcceptThirdPartyCookies(true)` in `MainActivity.java`

### JS logging from the WebView

```powershell
# Windows — stream JS console to terminal + repo-root android-js.log
cd app\scripts && .\android-log.ps1 -Clear
```

```bash
# devcontainer — read the same stream
tail -f /workspaces/tada/android-js.log
```

### Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Buttons grey on press but no navigation | Nuxt reload loop from global `baseURL` on `$fetch` | Check `api-client.client.ts` — `baseURL` must only apply inside `onRequest` for `/api/` paths |
| Spinner (`✨`) on index never clears | `await cachePut()` hangs in `onResponse` | Make all IndexedDB writes fire-and-forget |
| CORS errors for `/_nuxt/builds/meta/` | Same global `baseURL` issue | See above — or check `appManifest: false` in `nuxt.config.ts` |
| No JS logs in `android-log.ps1` | Old build — predates `TadaJS` WebChromeClient in `MainActivity.java` | Rebuild: `android:sync` + `gradlew installDebug` |

---

## Quick Troubleshooting

- **Module errors:** `bun install`
- **DB errors:** `bun run db:migrate` or delete `app/data/db.sqlite*`
- **Type errors:** `bun run typecheck`
- **Lint errors:** `bun run lint:fix`

## When Stuck

- Ask a clarifying question with specific context
- Propose a short plan before making large changes
- Open discussion rather than making speculative changes
- Check `design/` docs for architectural guidance
