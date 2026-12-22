---
paths:
  - "src/app/**/*.tsx"
  - "src/components/**/*.tsx"
---

# Interface

- Server Components by default. Add `"use client"` only to the part that is interactive.
- Scores and times use the `score` type classes with tabular numerals.
- Red means live. Gold means champion. Do not use either for decoration.
- Every sport has its own colour, set with `data-sport` or `data-page-sport`. Use `primary` and `sport`, never the colour of one sport by name.
- Sentence case everywhere. No text smaller than 13 px, and no body text under 15 px.
- Touch targets in the admin area are at least 44 px. Score buttons are at least 56 px.
- Motion shows a change of state. Everything must work with reduced motion.
- Check a page at 390, 834, 1440 and 1920 px before calling it finished.
