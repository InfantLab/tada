# Sessions

<p align="center">
  <img src="../../design/screens/tada-screen-timer.png" alt="Sessions timer" width="300" />
</p>

**A timer where every second counts.**

Sessions is a timer for meditation and focused practices. It counts up rather than down — a design choice that subtly changes the experience. Instead of watching time drain away, you see your practice accumulate. Every second is yours.

## What it does

- **Responsive Preset Dock** — Big emoji tiles for your regular practices (6 slots + More on phone; all presets visible on tablet and desktop)
- **Preset-owned settings drawer** — Sits cleanly below the timer with clearly separated Category tiles → nested `<Category> type` tray, visual bell track, warm-up, sound previews, and explicit Update / Save New actions
- **Count-up timer & true start time** — Records the wall-clock time you actually started and keeps counting up past target durations when you're in flow
- **Calm freeze & background recovery** — Silently resumes recent backgrounded sessions and asks only when ambiguous
- **Practice links & post-session voice reflection** — Auto-detects YouTube, Insight Timer, and Spotify links plus optional voice notes after finishing

## Philosophy

The timer counts up because every second of practice matters — whether that's 45 seconds before the baby wakes, or an hour of deep focus. There's no minimum duration and no failure state.

Counting up also encourages you to keep going. In fixed mode, when you reach your target and you're in a good state, you can simply carry on. The timer doesn't stop you — it just keeps counting. A six-minute target becomes ten minutes when you're in the right headspace, and that feels like a gift rather than an obligation.

Sessions doesn't have a minimum duration. If you sat for 45 seconds and then got interrupted — that still counts. You showed up.

## Module definition

| Field | Value |
|-------|-------|
| Type | `timed` |
| Label | Sessions |
| Emoji | ⏱️ |
| Requires | `duration` |
| Quick Add | Order 2, emerald |

## Code

| Path | Purpose |
|------|---------|
| `app/modules/entry-types/timed/index.ts` | Module definition & registration |
| `app/modules/entry-types/timed/TimedInput.vue` | Timer & input component |
| `app/pages/sessions.vue` | Convenience route |

---

[Back to modules](./README.md)
