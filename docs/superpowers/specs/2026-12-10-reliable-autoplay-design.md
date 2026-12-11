# Reliable extension autoplay

The user explicitly requested an extension update after the observed provider
reload interrupted the controller's single play request. Repair this existing
behavior on supported player hosts; do not broaden extension permissions.

Use a small per-video startup controller with readiness events and bounded
backoff retries. A new video or media load can start a fresh recovery cycle.
Serialize attempts, ignore stale promise results after replacement, and cancel
pending timers/listeners on replacement/removal or successful playback. Retry
transient AbortError failures, including readiness arriving before rejection.
Stop retries for browser policy rejection or unsupported media. Do not click
provider overlays, force muted playback, or override intentional pauses after
playback succeeds. Preserve existing audio-state application on playback events.

Compared with timer-only polling, readiness events respond promptly to provider
reloads; a bounded timer covers missed readiness races. Provider-specific play
button clicks are brittle and unnecessary for this media-load interruption.

Test delayed media, abort/reload races, bounded retry exhaustion, policy errors,
manual pauses, replacements/removal, stale completions, and mute state. Bump to
0.3.12, document reload instructions, and package only extension runtime files.
Update the installed unpacked extension if accessible in Chrome and verify
automatic playback on the actual supported stream. If the installed copy is
store-managed, report that distribution boundary accurately.

Self-review: scope is the existing controller startup/recovery path. No new
hosts, permissions, probability logic, or site features are needed. User request
authorizes implementation and repository update; no unresolved design choice.
