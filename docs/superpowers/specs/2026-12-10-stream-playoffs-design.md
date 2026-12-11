# Stream recovery and playoff scoreboard

Approved with `yesi` on December 10, 2026. Website only; do not modify or
package the extension. Preserve the unrelated extension/screenshot.png change.

## Stream recovery

Support the provider's new #stage[data-k][data-s] format alongside all existing
formats. Base64-decode the key and payload, XOR payload bytes with the repeating
key, then parse the resulting JSON array of URLs. Never execute remote scripts.
Accept HTTP(S) URLs only, retain source order, deduplicate, and use Stream 1,
Stream 2, etc. Existing explicit Watch-link traversal stays in place.
Invalid payloads fail safely and do not prevent recognized legacy sources.

## Scoreboard restoration

Remove the December 6/7 temporary selection and season Points For comparison,
including its special names and baseline rows. Show every real ESPN matchup
with the existing probability ordering, byes, roster details, streaks, and Mode
selector. Keep unrelated scoreboard behavior intact.

## Multiweek matchups

Use settings.scheduleSettings.matchupPeriods to distinguish the NFL scoring
week from the fantasy matchup. The authenticated league currently maps period
14 to weeks [14,15] and period 15 to [16,17]. Label the full range and Week 1/2
or Week 2/2 in both layouts. Player rows, leaders, and NFL status stay weekly.

Use ESPN's cumulative matchup actual totals: never add completed-week carryover
again. Authenticated 2025 finals confirm totalPointsLive 291.86 equals weekly
scores 124.56 + 167.30. Preserve the cumulative live projection baseline when
applying the current-week lineup optimization delta.
If future-week projections are absent, expose no full-matchup projection or win
percentage, with an explanatory status. Do not extrapolate by doubling this
week. Use supplied per-player future-week projections only if all occupied
starting slots have valid data; empty slots contribute zero, missing data does
not. Final-week probabilities incorporate the prior-week lead and remaining
current-week uncertainty. Preserve ordinary single-week and Knockout behavior.

## Verification and delivery

Test new and legacy stream formats, malformed payloads and unsafe URLs; normal
matchup restoration in compact and spotlight layouts; both playoff weeks,
carryover without duplication, missing projections, missing history, zero and
negative scores, and current-week player details. Run the app test suite and
production build, inspect the website in Chrome, commit task-owned changes on
main, push, await Firebase deployment, and verify production in Chrome.

## Self-review

Scope, missing-data behavior, extension exclusion, and delivery are explicit.
Authenticated ESPN confirms week 15 projections are not currently supplied in
the base roster response. The no-projection state is therefore expected today.

## Verification results

- All 513 application tests passed across 32 files; TypeScript/Vite build passed.
- Independent specification and code-quality reviews passed.
- Chrome with the existing extension played the actual Patriots/Vikings stream.
- Authenticated Chrome showed all five real matchup cards, current-week rosters,
  Weeks 14–15 / Week 1/2 labels, and the missing-week-15 projection explanation.
- Compact cards fit the 110px fixture; spotlight labels clear the team icons.
- The extension was not modified or packaged by this task.
