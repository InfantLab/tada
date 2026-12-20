# Timeline

<p align="center">
  <img src="../../design/screens/tada-screen-timeline.png" alt="Timeline view" width="300" />
</p>

**Your life at a glance.**

The Timeline isn't a module — it's the home screen that ties everything together. Every entry from every module flows into a single chronological view.

## What it does

- **Rolling 7-day glance** — Toggle live between the organic Tidepool emoji cloud and 7 stacked daily timeline strips; tap any emoji or day row to filter
- **Actionable Rhythms deck** — Up to 4 rhythms right above the feed (gentle nudges first) with direct one-tap `▶` launch
- **Interactive daily strips & time chapters** — Each day keeps its 24-hour strip alongside clear time-passage chapters (`Today`, `Yesterday`, `March 2026`) and `⏳` gap dividers
- **Filter sheet & zoom views** — Day, week, month, and year zoom views, text search, and category/date filters tucked cleanly behind the top-right header icon
- **Photo thumbnails & honest offline** — Inline photo strips with lightbox viewing, plus a quiet offline pill when disconnected

## Philosophy

The Timeline embodies the "noticing" philosophy. It doesn't tell you what to do next — it shows you what you've already done. Patterns emerge naturally when you look back at your life without judgment.

## Code

| Path | Purpose |
|------|---------|
| `app/pages/index.vue` | Main timeline page |
| `app/components/home/RollingWeekGlance.vue` | Rolling 7-day Cloud / Strips glance |
| `app/components/home/RhythmDeck.vue` | Home actionable rhythms deck |
| `app/components/home/TimelineFilterSheet.vue` | Header filter & zoom sheet |
| `app/components/VirtualTimeline.vue` | Chronological feed with daily strips, time chapters & photo strips |

---

[Back to modules](./README.md)
