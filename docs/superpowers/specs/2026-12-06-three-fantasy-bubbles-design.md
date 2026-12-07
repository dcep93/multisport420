# Three temporary fantasy bubbles

Approved with `yesi` on December 6, 2026. This replaces the matchup strip;
it does not append cards. Every bubble includes a percentage.

## Behavior

For ESPN league 203836968, render exactly three bubbles, in this order:

1. Crystal Showers FC (team 2) and its current opponent.
2. Offensive Hairlines (team 7) and its current opponent.
3. Operation Epstein's Fury (team 10) versus Sunday Night Reffing (team 9),
   comparing season Points For through the end of the current week.

IDs and spelling were verified in Fantasy420's 2026 dataJson snapshot.
Select by ID and use live team names. Restrict the override to this league's
ordinary head-to-head format; other leagues and native Knockout keep their behavior.
Keep each requested matchup slot even if teams 2 and 7 play each other.

Reuse compact and spotlight cards, player detail, refresh, delay, and scrolling.
Keep the requested team first so the displayed percentage has a stable meaning.
For the third bubble label the percentage as Points For, not a weekly match win;
do not show hypothetical win/loss streaks for this synthetic comparison.
In spotlight all three bubbles show both managers' players. At the top of the
Points For player section, show each manager's Points For starting total from
previous weeks, labeled separately from this week's player scores.

## Data and probability

Sum each completed prior matchup period's score once from ESPN's schedule,
then add the current live score for actual season Points For and the current
projected score for projected season Points For. Exclude current and future
schedule totals from the historical sum to prevent double-counting. Missing
history or live values remain unavailable, never invented zeroes.

Use the existing head-to-head probability model on the cumulative actual and
projected totals. Historical totals shift the comparison without adding
uncertainty; uncertainty comes only from remaining points this week. Each
bubble shows its first team's percentage; unavailable inputs display a dash.
Missing target matchups retain a clearly labeled unavailable bubble so the
temporary strip still has exactly three bubbles.

## Verification and delivery

Cover ID selection independent of names, exactly three cards in both layouts,
all three percentage labels, prior/current/future scoring, zero/missing values,
duplicate schedule rows, finished totals, and other leagues. Run focused tests,
the app build, and browser layout checks. Commit task-owned changes on main
and push, preserving the existing unrelated extension/screenshot.png change.

## Self-review

The replacement count, ID mapping, order, percentage meaning, missing-data
behavior, and temporary league scope are explicit. No open design questions.

## Verification results

- All 160 scoreboard tests passed; after the reviewed missing-name fallback
  adjustment, all 15 affected calculation/selection tests passed.
- Production build passed after the final application change.
- Existing native-extension browser test passed.
- New compact/spotlight browser test passed: three cards, all percentages,
  player lists, and the Points For starting row before player rows.
- Authenticated ESPN data confirmed Week 1–12 starting totals of 1781.80 for
  team 10 and 1770.36 for team 9, matching their standings Points For.
- Specification and code-quality reviews passed.

## December 7 update

Removed the middle Offensive Hairlines matchup at the user’s request. The
temporary strip now contains exactly two bubbles: Crystal Showers FC’s
current matchup, then Epstein versus Reffing season Points For. Percentages,
spotlight rosters, and the previous-weeks starting totals remain unchanged.
