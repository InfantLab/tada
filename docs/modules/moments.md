# Moments

<p align="center">
  <img src="../../design/screens/tada-screen-moments.png" alt="Moments journal" width="300" />
</p>

**Capture the inner life.**

Dreams, ideas, gratitude, magic moments, reflections — the things worth remembering that don't fit neatly into categories. Moments is a journal that meets you where you are.

## What it does

- **Four emoji-first flavours** — Journal (`🪶`), Magic (`🪄`), Dream (`🌙`), and Gratitude (`🙏`), with optional custom emoji override on any moment
- **Photo attachments** — Attach up to 4 photos per moment (or save a photo-only moment) with client-side resizing, thumbnails, and full-screen lightbox
- **Dream details** — Vividness stars (1–5) and lucid toggle appear smoothly when `🌙 Dream` is selected
- **Voice input** — Speak your thoughts; AI transcribes and can pull out ta-das from your reflections
- **Time-passage history** — Recent moments grouped into clear time chapters with `⏳` gap dividers and inline photo strips

## Philosophy

Moments exists because not everything in life is an accomplishment or a timed session. Some of the most important things — a vivid dream, a moment of unexpected joy, a quick photo worth keeping — are worth noticing precisely because they're fleeting.

## Module definition

| Field | Value |
|-------|-------|
| Type | `moment` |
| Label | Moments |
| Emoji | ✨ |
| Requires | — |
| Quick Add | Order 4, purple |

## Code

| Path | Purpose |
|------|---------|
| `app/modules/entry-types/moment/index.ts` | Module definition & registration |
| `app/modules/entry-types/moment/MomentInput.vue` | Input component |
| `app/pages/moments.vue` | Convenience route |

---

[Back to modules](./README.md)
