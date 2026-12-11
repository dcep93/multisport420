# Optimize every projected lineup

The user explicitly requested optimization for everyone, replacing the existing
two-team allowlist. Apply the existing optimizer to every league/team processed
by the scoreboard. Retain safe null-input handling and all current validation,
lock, eligibility, IR, missing-data fallback, and projection-delta rules.

This affects forecast totals and probabilities only. Actual ESPN lineups, scores,
and displayed roster positions remain unchanged. Playoff forecasts retain prior
week carryover and apply the optimizer delta only to the current week.

Removing the allowlist directly meets the request. A larger allowlist would
leave future teams excluded; a new configuration switch adds unnecessary UI.
Keep the existing assignment algorithm and probability model.

Regression: STL Cookies/team 4 has unlocked FLEX Ollie Gordon II projected zero,
and eligible unlocked bench Luther Burden III projected 12.58480975. Its forecast
must use the better eligible player, while a locked bench player stays excluded.
Cover arbitrary league/team IDs, null inputs, actual-score preservation and
non-mutation. Run scoreboard/full tests and build, deploy and verify the live
projected-roster result for team 4 and all teams with complete metadata.

Self-review: this is a scope expansion of existing behavior, explicitly chosen
by the user; no new algorithm or unresolved product decision is needed.
