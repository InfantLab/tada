# Rhythms

<p align="center">
  <img src="../../design/screens/tada-screen-rhythm.png" alt="Rhythms tracker" width="300" />
</p>

**Graceful chains, not brittle streaks.**

Rhythms reimagines habit tracking. Instead of all-or-nothing streaks that snap on a single missed day, Rhythms tracks natural patterns with five flexible chain types — finding the rhythm that matches your real life.

## What it does

- **Condensed living-season overview** — Each rhythm shows a generous emoji tile, honest seasonal state (**In flow**, **Gentle nudge**, or **Resting**), a **14-day rolling pulse strip**, and a direct one-tap `▶` launch button
- **Resting drawer (14+ days quiet)** — Paused practices tuck quietly into a collapsed drawer at the bottom instead of showing empty zero-bar charts, ready whenever you return
- **One tap deeper (full archaeology)** — Expand any rhythm for its 28-day bar chart, interactive year heatmap with clickable day popover + backfill, five graceful chain types (Daily, 5×/Week, 3×/Week, 1×/Week, 4×/Month), journey stages (Beginning → Being), and identity encouragement
- **Shared Home `RhythmDeck`** — Uses the same `app/utils/rhythmState.ts` engine to surface up to 4 rhythms directly on the Home screen

## Philosophy

> "A chain that bends is stronger than one that snaps."

Traditional streak tracking creates a paradox: the longer your streak, the more anxious you become about breaking it. One missed day destroys weeks of progress, and many people quit entirely after a break.

Rhythms solves this with graceful chains. If you miss a day of your daily practice, your daily chain breaks — but your weekly chain might still be intact. You're still showing up 5 days a week. And if that slips, you're still managing 3 days. The system always finds something to celebrate.

The journey stages (Beginning → Building → Becoming → Being) reflect identity-based change from [Atomic Habits](https://jamesclear.com/atomic-habits). You don't just "do meditation" — you **become a meditator**. The language throughout Rhythms reinforces this identity shift.

## Code

| Path | Purpose |
|------|---------|
| `app/pages/rhythms.vue` | Rhythms overview & Resting drawer |
| `app/components/rhythms/RhythmCard.vue` | Condensed pulse card + drill-down panel |
| `app/utils/rhythmState.ts` | Shared living-season, emoji & launch helpers |
| `app/composables/useRhythms.ts` | Rhythm state & progress API helpers |

---

[Back to modules](./README.md)
