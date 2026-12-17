# ADR 0003: Browser storage protection

- **Status:** Accepted and implemented
- **Date:** 2026-10-04
- **Scope:** Browser-profile persistence for the local-first PWA

## Context

OpenWall stores household records, photos, and board layout in IndexedDB. The
app estimates origin storage use and shows a warning at 85% of the reported
quota, but it does not query whether browser storage is persistent or request
persistent storage. Best-effort browser storage can be evicted under storage
pressure. The existing local backup remains the recovery path.

`StorageManager.persisted()` can report the current storage mode, and
`StorageManager.persist()` requests persistent storage. The browser may grant
or deny that request according to browser-specific rules; it may do so without
showing a prompt. A grant protects against automatic eviction, not user-cleared
site data, private-browsing cleanup, device loss, or hardware failure.

## Decision

Add a browser-storage status and an explicit request action in Settings only.
Do not request persistent storage automatically during setup or app startup.

- Keep app-shell offline readiness separate from household storage protection.
- Read the current state with `navigator.storage.persisted()` when available.
- If storage is not persistent and `navigator.storage.persist()` is available,
  offer an explicit button to request it. Report the returned result without
  assuming that the browser displayed a permission dialog.
- Show clear states for protected, not protected, unavailable, and request
  failure. Keep backup export prominent in every state.
- Do not change Dexie tables, backup format, local data, or network behavior.
- Never claim that a persistent grant makes data permanent or prevents the
  user from clearing browser data.

## Alternatives considered

1. Keep the existing warning and backup flow only. This avoids a browser
   storage grant but leaves users unable to see whether their current data is
   protected from automatic eviction.
2. Request persistence automatically after setup. This avoids an extra action
   but makes a storage request without a clear user gesture or explanation.
3. Show status and request only from Settings. This keeps the request
   deliberate, near backup and storage guidance, and separate from offline
   app-shell readiness. **Recommended.**

## Tradeoffs and consequences

- Browsers can deny or silently decide the request, so the UI must not promise
  that a prompt will appear or that protection will be granted.
- A grant changes the browser's eviction policy for this origin. The app
  cannot revoke it; the user manages origin storage through browser settings.
- Persistent storage does not replace export, and the app remains subject to
  user deletion, private-browsing behavior, device loss, and hardware failure.
- Unsupported browsers retain today's behavior and backup path.

## Implementation

`src/install.ts` now exposes typed status and request helpers with explicit
unavailable and error outcomes. Settings checks status when opened and offers
the request only after an adult selects the Settings action. It refreshes the
status afterward and keeps the backup guidance visible. The copy explains that
a grant only reduces automatic eviction risk; it does not prevent manual
site-data cleanup, private-browsing cleanup, device loss, or hardware failure.
Unit tests exercise granted, denied, unavailable, and failed API outcomes. The
browser test covers the explicit successful request and confirms household
data remains available afterward.

Owner approval: the owner instructed Codex to “Implement the plan” on
2026-10-05, which authorizes this Settings-only request. No automatic request,
schema change, or local-data mutation was added. Physical-device and
assistive-technology permission behavior still needs manual verification.

## Rollback

Remove the status panel and request helper while leaving existing backups,
quota warnings, and offline-shell behavior intact. Any grant already made is a
browser-managed origin setting and cannot be revoked by application rollback.

## Remaining verification

This decision is accepted and implemented. Physical-device and
assistive-technology checks of browser-specific permission behavior remain
part of local-product validation.
