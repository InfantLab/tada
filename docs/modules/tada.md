# Ta-Da! Wins

<p align="center">
  <img src="../../design/screens/Tada-screen-tada.png" alt="Ta-Da! wins" width="300" />
</p>

**Celebrate accomplishments as they happen.**

The namesake module. Ta-Da! inverts the todo list — instead of anxiety about what you haven't done, it celebrates what you have. Every win, from "finished the painting" to "called mom", deserves a moment of recognition.

## What it does

- **Single-screen capture** — Big `⚡` hero emoji (default for all Ta-Da! wins so they stay unmistakable on the timeline; optional customisation via picker), headline input, and Solar Gold `Ta-Da!` button above the fold
- **Collapsible Category · Type & Details** — Category tiles → nested `<Category> type` tray with inline `＋ Add type`, tucked behind a compact pill until needed
- **Multi-line & voice batching** — Enter one accomplishment per line or speak naturally to create multiple ta-das at once
- **Photo attachments** — Attach up to 4 photos (including photo-only Ta-Da! wins) with full-screen lightbox viewing
- **Celebration effects** — Confetti animation, optional sound effects, and time-bucketed recent Ta-Da! history

## Philosophy

> "We don't want to tell people what they should be doing. We want to help them notice what they actually did, and help them feel good about it."

The Ta-Da! module is the purest expression of the app's philosophy. It takes the most anxiety-inducing concept in productivity (the todo list) and flips it into celebration.

## Module definition

| Field | Value |
|-------|-------|
| Type | `tada` |
| Label | Ta-Da! |
| Emoji | ⚡ |
| Requires | — |
| Quick Add | Order 1, amber |

## Code

| Path | Purpose |
|------|---------|
| `app/modules/entry-types/tada/index.ts` | Module definition & registration |
| `app/modules/entry-types/tada/TadaInput.vue` | Input component |
| `app/pages/tada/index.vue` | Convenience route |

---

[Back to modules](./README.md)
