# Show the lineup used by the forecast

The user reports that the visible starter table still shows Ollie Gordon even
though STL Cookies' forecast uses Luther Burden. Update both paired matchup and
single-team roster tables to display the successful optimized assignment.

Derive a presentation-only roster from canonical ESPN roster data plus the
optimizer's selected player IDs and numeric slots. Selected players occupy their
projected slots; non-selected players remain visible as bench, with IR retained.
Do not mutate the canonical roster, player statistics, actual team score, lineup
algorithm or ESPN. Preserve live highlights, player links, and repeated slots.

Use a compact, per-team "Projected lineup" label so the display does not imply
that ESPN was changed. Missing/failed optimization uses the original roster and
an accurate ESPN-lineup label. Avoid a new switch or a second duplicate table.

Tests must prove Burden appears as a FLEX starter and Gordon as bench in both
table layouts, locked players/IR remain represented, each player appears once,
fallback preserves the actual roster, and input objects stay unchanged. Verify
the visible rows in Chrome before and after deployment, not just console logs.

Self-review: this is a presentation correction to the just-expanded optimizer.
It does not recalculate forecasts or submit roster changes.
