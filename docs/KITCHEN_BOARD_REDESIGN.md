# OpenWall kitchen board: implementation plan and roadmap

**Decision, December 16, 2026:** Keep the rail-free sage pinboard. Borrow organization from a task manager, not its visual language. Build for a shared iPad on a kitchen wall first, with a usable phone layout. No change to household sync is part of this work.

## The interaction rule

Only ask for an update when it changes what someone else needs to know or do. The wall is for reading and acting quickly, not recording every step. Give one card enough room to answer “What needs attention now?” Let quieter cards stay visible without giving them equal prominence. Keep the existing board arrangement and management paths available; adopt a new layout without silently erasing an arranged board.

| Kitchen moment | Default flow | Evidence |
| --- | --- | --- |
| Set the table | Read optional “plates, forks, cups”; do the work; return once to mark Done. | No Start or step taps required. |
| Move the laundry | Someone logs “move to dryer” and sets a follow-up time; it moves out of focus, then comes back when due. Another person can take it. | Wait survives reload and never reads as Done. |
| Dog needs to go out | Missing leash is a help request, not a failure. The wall surfaces it so someone can take over. | Current owner and next action are visible; previous activity is not lost. |
| Parent needs to verify a chore | The kid reports what was done. A protected parent check is separate, and “not verified” stays explicit. | Report time is not verification time; Stars remain distinct from chore status. |
| Field trip slip | A child can ask an adult to sign it; accepting the request does not mark it complete. | Verify the author, owner, due date and action stay clear throughout. |

## Version 0.4.0 scope

The kitchen pinboard is implemented on Today. The app keeps the arrangeable
canvas beneath it. An ordinary chore has one Done action, with optional
instructions. Wait timers, help requests, handoffs, and parent checks remain
local. “Ask a grown-up” records who requested the task and keeps acceptance
distinct from completion. A parent check releases any Stars held for that
chore; chores without that setting still use the original member reward rules.
A repeated task’s dated occurrence still works as before.

Not in this candidate: general repeat editing (“Just today” vs “Every time”),
step-by-step reopening, repeat outing logs, timestamp backfill, personal
phones as inputs, or push notifications. A paused browser can only put a
follow-up back in view once it resumes. Browser verification does not substitute for a physical iPad trial.

## Build sequence and release gates

1. **Guardrails and baseline.** Read the current checkout and preserve existing work. Keep local-first, no new account, sync, notification or payment dependency. Write the persistence and rollback decision before changing task data. Use fictional records and a separate browser profile for testing.
2. **Working kitchen-board upgrade.** Integrate the no-rail Pinboard Tiles appearance in Today, with one prominent next action, readable cards and responsive stacking. Ship this as one local candidate with optional chore instructions, timed follow-ups, help and handoffs, completion reporting and protected verification. Keep ordinary chores one-tap and preserve the legacy Stars path where verification is not configured. Use stable priority and retain access to cards that lose the focus slot. Do not imply the wall can tell whether the dog went out.
3. **Make daily management faster.** Reuse Quick Add for what, who and when, including “Ask a grown-up.” Extend repeating chores with “Just today” vs “Every time,” and add easier filtering in the existing history view and event-specific timestamps. Test old and new backup round trips; refine overflow with at least eight realistically different cards. Add only the management controls that save time: filters first, bulk editing only if repeatedly needed. Keep kid requests and parent acceptance separate from chores a parent has verified. Items already supported by the first candidate should be marked done only with evidence.
4. **Household trial, then optional release.** Run the four key kitchen moments at an actual iPad from normal reading distance. Check touch targets, glare, contrast, wake/resume, offline reopen and unchanged local records. Count return trips and unclear ownership; normal chore target is one return, urgent help is noticeable without anyone hunting for it, and a parent can see the next action without interpreting a grid full of equally prominent notes. Validate with a real household only after owner approval, and do not collect private data in logs. Release only on an explicit request after reviewing the candidate and the rollback path.
5. **Later, if earned.** Snoozable family heads-ups, repeat outing logs with approximate times, step-only reopening, release-ready history and rewards polish; consider off-wall capture and sync only after observed demand and separate security/privacy review. No leaderboards, grading, mandatory per-step tracking, or automatic assumptions about offline activity.

See [the local task workflow decision](decisions/0010-local-task-workflow.md) for backup and rollback boundaries.
