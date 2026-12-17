# ADR 0007: Non-drag board arrangement controls

- **Status:** Accepted
- **Date:** 2026-10-05
- **Scope:** Accessible card movement on the existing local corkboard

## Context

The board can currently be repositioned with pointer dragging on wall-sized
layouts and reordered with pointer dragging on stacked layouts. Resizing,
locking, and removal already have direct controls, but card movement has no
keyboard or single-pointer alternative. The existing layout record persists
card coordinates, dimensions, and array order through the repository layer.

## Decision

Keep the existing drag handle and add a per-card movement-controls group.
Wall-sized layouts expose bounded up, down, left, and right actions; stacked
layouts expose one-step earlier and later actions. The controls are buttons
usable by keyboard and pointer, expose their open state, close with Escape,
return focus to the trigger, and announce the resulting position or order.
Locked cards cannot be repositioned.

Movement writes the same `BoardWidget.x`, `BoardWidget.y`, and array order
already used by dragging. It continues through the existing board-layout save
path. No IndexedDB schema, versioned backup, or migration changes are needed.

## Consequences and rollback

This closes the source-audit drag-only movement gap while retaining the quick
pointer workflow. The actions remain local and work offline. Browser journeys
must verify keyboard activation, boundary behavior, layout persistence after
reload, and both wall and stacked layouts; this does not replace a full
assistive-technology review.

Rollback can remove the movement-controls UI and its copy. Existing persisted
coordinates and order remain compatible with the prior drag controls, so no
data migration or cleanup is required.
