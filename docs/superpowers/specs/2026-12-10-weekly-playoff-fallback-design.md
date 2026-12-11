# Available weekly playoff projections

User selected “Show Week 14 projections and odds” on December 10, 2026,
revising the earlier missing-future-projections presentation. Implement this
website-only correction without changing the extension or autoplay behavior.

## Display and scoring

Keep the actual two-week matchup score and its week range. When full-matchup
projections are incomplete in the first week, retain ESPN's available live
projection (including the existing current-week optimizer delta) as a separately
scoped weekly projection. Show those projections and weekly win probabilities,
explicitly labeled “Week 14 only” (using the current week dynamically).

Choose projection scope for each entire matchup: never compare one team's full
two-week projection against its opponent's weekly projection. If either full
projection is unavailable, use weekly projections for both sides. Missing weekly
inputs still show a dash. Canonical full-matchup projections stay unavailable,
so unrelated calculations cannot mistake a weekly projection for a full total.

In week two, the existing cumulative live projection already includes week
one's actuals and no future week remains, so retain full-matchup probabilities.
Similarly use full-matchup projections when all future-week data becomes
available. Do not invent or extrapolate next week's scores. Preserve ordinary
single-week and Knockout behavior, all real matchups, and weekly player details.

## Verification

Cover numeric weekly fallback, coherent scope when only one full projection is
missing, no fake totals when baseline is missing, switch to full scope when
future projections arrive, and week-two carryover without double counting.
Verify scope labeling and compact 110px/spotlight fit in Chrome. Run focused
and full tests plus build, review, commit/push main, await deployment, and verify
the actual Chrome tab. Preserve unrelated extension/screenshot.png.

## Self-review

The user has explicitly chosen the display behavior. No new probability model
or extension work is needed. First-week fallback uses only observed weekly
data and leaves the canonical full-matchup model intact.
