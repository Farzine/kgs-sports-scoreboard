---
paths:
  - "src/sports/**/*.ts"
  - "src/tournament/**/*.ts"
---

# Sports logic

- Pure functions only. Pass the time in if it matters.
- Validate with the sport's Zod schema first, then check the rules in `evaluate()`. Return messages an organiser can act on.
- Never use one sport's scoring for another.
- Times are integer milliseconds. Do not store decimals or formatted strings.
- Every rule change needs a unit test beside it, including the losing and tied cases.
- `docs/SPORTS_SCORING_RULES.md` is what organisers read. Update it in the same change.
