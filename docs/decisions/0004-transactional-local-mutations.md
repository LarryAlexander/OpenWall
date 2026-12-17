# ADR 0004: Atomic local household mutations and storage-failure feedback

- **Status:** Accepted and implemented
- **Date:** 2026-10-04
- **Scope:** Existing Dexie-backed local household writes
- **Depends on:** [Product implementation plan](../PAID_PRODUCT_IMPLEMENTATION_PLAN.md)

## Goal

Make user actions that update several household records all-or-nothing, and
show a clear error when the browser cannot commit the change. The app should
not show success or advance its in-memory snapshot before the corresponding
Dexie transaction commits.

## Non-goals

- No schema version, backup format, household data model, or export change.
- No request for persistent browser storage and no change to the existing
  best-effort storage boundary; that is separately proposed in ADR 0003.
- No Firebase, authentication, encryption, or sync work.
- No promise that IndexedDB survives browser cleanup, device loss, or storage
  eviction.

## Current source findings

- `DexieOpenWallRepository.replace()` writes the restored household in one
  transaction, and `deleteMember()` updates membership assignments in a
  transaction.
- Several composed actions in `src/App.tsx` call repository methods in
  sequence. Examples include schedule save followed by history (`saveEvent`),
  task completion followed by routine occurrence/reward/activity/history
  writes (`toggleTask`), list creation followed by grocery items
  (`addMealIngredients`), routine creation/update with occurrences, reward
  redemption with its Star deduction, and entity deletion followed by history.
- If a later write rejects, earlier writes may already be committed. Some UI
  handlers also have no shared persistence-failure message; the visible state
  can stay stale while the database contains part of the action.
- Existing repository tests cover normal persistence and complete-household
  replacement, but not rollback when a second write in a composite action
  fails.
- Before the board-editor recovery follow-up, board-layout changes saved
  through an effect after UI state changed. Countdown and sticky-note/meal
  editors closed before that write settled, so a storage failure could discard
  the editor draft and leave the in-memory board showing an uncommitted change.

## Decision

1. Move each multi-record household action into a repository operation that
   uses one Dexie `rw` transaction over every affected table.
2. Cover schedule/task save and deletion with history, startup and user-triggered
   routine occurrence creation/update, task completion with its
   occurrence/reward/activity/history records, reward and redemption side
   effects, grocery-list promotion, and list deletion with child items.
3. Keep React state changes and success notices after the repository operation
   resolves. On rejection, preserve the prior in-memory snapshot and keep
   recoverable editors or confirmations open.
   For explicit countdown, sticky-note, and meal editor saves, await the
   existing board-layout write before updating board state or closing; preserve
   the form draft and show the storage error in the open editor on rejection.
4. Use one plain-language error notice for a failed atomic commit. Avoid saying
   “nothing changed” until the transaction rollback tests prove that guarantee.
5. Keep `repository.replace()` and `deleteMember()` transaction behavior
   intact. Do not change localStorage-only appearance, Guide, or display
   preferences in this slice.

This should require no Dexie schema migration or new dependency. The exact
transaction groups should be checked against current tables and optional-table
compatibility before code changes.

## Alternatives

- **Catch exceptions only in the UI:** improves feedback but leaves partial
  multi-record writes possible; insufficient for the observed failure mode.
- **Retry failed writes automatically:** risks duplicate history or reward
  effects until each operation has stable idempotency keys; defer this to a
  separately designed sync/outbox protocol.
- **Replace the repository or schema:** broader than necessary and increases
  migration risk without addressing this slice more directly.

## Verification and rollback

- Inject a failure in the second table write and verify every affected table
  returns to its pre-action state.
- Verify the UI shows no success, keeps its prior snapshot, and presents the
  failure notice while retaining a safe retry path.
- Browser journeys inject quota failures into `boardLayouts` writes and verify
  sticky-note and countdown drafts remain in their editors, the prior layout
  remains displayed, and retry commits before closing. A separate task journey
  verifies the same recovery pattern for a task write.
- Run the repository lint, unit, build, browser, and changelog checks with
  fictional household data.
- Because this adds no schema version, rollback is to revert the repository
  operations and UI handlers. Existing household records remain readable.

## Approval

This change affects household persistence and data-integrity behavior. The
owner approved implementation with the instruction “Implement the plan” on
2026-10-05. No schema or backup changes were made. The implementation groups
multi-record writes through the repository transaction helper, advances the
React snapshot only after commit, and displays a dismissible error when local
persistence fails. Board-card editor changes now persist before advancing
board state or closing, with an accessible in-editor retry path. Redemption
approval and the Star deduction commit together. Dexie rollback and browser
failure/retry behavior are covered by tests.
