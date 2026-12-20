# Tally

<p align="center">
  <img src="../../design/screens/tada-screen-tally.png" alt="Tally counter" width="300" />
</p>

**Count anything.**

Some activities are better counted than timed. Push-ups, glasses of water, pages read, coffees consumed — Tally provides a simple tap-to-increment interface for any discrete activity.

## What it does

- **Visual Action Dock** — Big emoji tiles for your regular activities up top, plus an always-visible `＋ New` tile to add new actions with custom emojis, Category → Type selection, and inline `＋ Add type`
- **Playful Counter** — Single hero emoji above a tactile circular dial (tap `+1`, swipe left/right, hold `−`/`+`, smart quick-jump chips, or tap `✎` for an exact count)
- **Canonical name normalisation** — Keeps variants like `Press-ups` and `Press ups` unified across shortcuts and history
- **Photos & voice batching** — Attach optional notes or up to 4 photos, or speak batches like *"10 push-ups, 12 kettlebells, 30 squats"*
- **Time-passage history & one-tap repeat** — Recent tallies grouped into clear time chapters with `↺ Again` reload buttons

## Philosophy

Tally exists because not everything is about time. Reading 50 pages, doing 100 push-ups, drinking 8 glasses of water — these are accomplishments measured in counts, not minutes. Tally gives them first-class support without overcomplicating the interface.

## Module definition

| Field | Value |
|-------|-------|
| Type | `tally` |
| Label | Tally |
| Emoji | 🔢 |
| Requires | `count` |
| Quick Add | Order 3, amber |

## Code

| Path | Purpose |
|------|---------|
| `app/modules/entry-types/tally/index.ts` | Module definition & registration |
| `app/modules/entry-types/tally/TallyInput.vue` | Input component |
| `app/pages/tally.vue` | Convenience route |

---

[Back to modules](./README.md)
