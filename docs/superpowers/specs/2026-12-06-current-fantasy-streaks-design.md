# Current fantasy streak emojis

Approved with `yesi` on December 6, 2026.

Replace hypothetical streak counts with current completed-result streaks.
Show one bean per consecutive loss and one crown per consecutive win,
independent of projected odds. A tie breaks either streak. Byes do not extend
or break it. Before any completed result, or when no reliable streak can be
determined, show no streak emoji. Finalized current-period results count once;
live/undecided and future results never count.

Preserve the existing spotlight location, compact percentage rows, Guillotine
risk display, three temporary bubbles, and Points For roster baseline. The
synthetic Points For comparison continues to omit weekly streak badges.
Accessible labels and tooltips describe current consecutive wins/losses and
remove conditional wording about this week's outcome.

Use one typed current-streak value rather than hypothetical win/loss fields.
Prefer complete schedule history; use validated ESPN standings if history is
incomplete and doing so cannot double-count a finalized current result.
Test both sides of a matchup, changing projections, ties, byes, duplicates,
finalized and undecided current results, missing history and record fallback.
Run the scoreboard tests, build, and existing native browser test; commit and
push task-owned changes on main, preserving the unrelated screenshot change.

Self-review: streak meaning, finalization, missing data, display scope, labels,
and verification are explicit. No unresolved design choices remain.

## Verification

All 177 scoreboard tests passed, including winning underdogs, losing favorites,
equal/missing probabilities, finalized results and missing-history handling.
Production build passed. Both the native-extension browser test and the
temporary three-bubble compact/spotlight browser test passed. Specification
and code-quality reviews passed; staged diff checks are clean.
