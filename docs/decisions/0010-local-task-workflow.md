# 0010: Keep task workflow on the local task record

- Status: Accepted for the kitchen-board redesign, 2026-12-16
- Scope: Local PWA only; no changes to production sync, Firebase configuration, entitlements, or external reminders

## Decision

Extend task records additively with optional workflow metadata rather than introducing a new table, index, dependency, or sync protocol. Existing task records, completions, assignments, routines, Stars, and layouts retain their meaning. Unset verification is not verified: old and newly reported completions must not be shown as parent-verified by inference. Existing PIN protection authorizes parent-only checks; do not change PIN handling. Details that change who needs to do what or when (blocked, waiting, takeover, reported/verified) are distinct from instructions for a simple chore. A completed report and a reward approval are different actions, even if confirming a task is allowed to release an associated pending award.

Retain the existing local transaction and save-error handling when more than one record changes. Use a real date/time instant for a timed follow-up, and recalculate what is ready while the wall is visible and when it resumes. This is not a system notification or an assurance that the browser will wake. Do not claim to have detected that a physical task happened.

## Data protection and release gates

Validate optional workflow extensions at backup import, preserve them through a same-version round trip, and keep older exports importable without inferring state. The existing expiry, delete, and reset boundaries remain unchanged. If any emulator prototype cannot round-trip these fields, record that limitation and keep that prototype out of the acceptance gate for this local feature; do not widen the remote data scope here.

Before trying this with a real household, export a fresh backup on its current device; validate on an isolated browser profile first. To back out, reinstall/reopen the previous build without clearing the profile. Older builds do not understand new workflow metadata and their exports cannot be relied on to retain it; keep the current-build backup separately. Never instruct users to reset or restore over the only saved copy.

Verify old tasks, one-tap completion, wait and resume across reload, help and handoff, parent verification vs completion report, and same-version backup recovery with fictional data. Physical iPad behavior and unattended wake are not implied by browser testing.
