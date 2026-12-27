---
paths:
  - "src/app/**/*.tsx"
  - "src/components/**/*.tsx"
---

# Interface

- Server Components by default. Add `"use client"` only to the part that is interactive.
- Scores and times use the `score` type classes with tabular numerals.
- The time of day always has 12 hours with AM or PM: `formatClock`, `formatDateTime` and `sayClock` in `src/lib/time.ts`, `DateTimeInput` in forms.
- Live is always `LiveBadge`, a filled plate. Never use `live` as a text colour. Gold means champion and is not decoration.
- Every sport has its own colours, set with `data-sport` or `data-page-sport`. Use `primary`, `sport` and `patterned`, never the colour of one sport by name. No coloured line along the top of a card, a page, the menu or the TV display.
- Lists of sports, competitions and live matches follow the order of `SPORTS`. Use `bySport` and `inOrder`.
- Write in sentence case. The `sporty` class sets titles, navigation and names on the scoreboard in capitals. No text smaller than 13 px, and no body text under 15 px.
- Touch targets in the admin area are at least 44 px. Score buttons are at least 56 px.
- Motion is CSS, and shows a change of state or that something is in play. A new score must not move the page. Everything must work with reduced motion.
- Use `QuickLink` for navigation. It loads a page when someone reaches for the link.
- Fields in the score desk follow the width of the panel (`@container`), not of the screen.
- Check a page at 320, 390, 834, 1024, 1440 and 1920 px before calling it finished.
