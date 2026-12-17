import { useLayoutEffect, useRef } from "react";

interface ModalEntry {
  scope: HTMLElement;
  layer: HTMLElement;
  opener: HTMLElement | null;
  onEscape: () => void;
}

interface AccessibleModalOptions {
  enabled: boolean;
  onEscape: () => void;
  returnFocusTo?: HTMLElement | null;
}

const modalStack: ModalEntry[] = [];
const originalInertStates = new Map<HTMLElement, boolean>();
const tabbableSelector = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe",
  "summary",
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

let originalBodyOverflow: string | null = null;
let activationTrackingInstalled = false;
let lastActivation: { element: HTMLElement; at: number } | null = null;

function rememberPointerActivation(event: Event) {
  if (!(event.target instanceof Element)) return;
  const control = event.target.closest<HTMLElement>(
    'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])',
  );
  if (control) lastActivation = { element: control, at: Date.now() };
}

function rememberKeyboardActivation(event: KeyboardEvent) {
  if (event.key !== "Enter" && event.key !== " ") return;
  const activeElement = document.activeElement;
  if (activeElement instanceof HTMLElement) lastActivation = { element: activeElement, at: Date.now() };
}

function ensureActivationTracking() {
  if (activationTrackingInstalled || typeof document === "undefined") return;
  activationTrackingInstalled = true;
  document.addEventListener("pointerdown", rememberPointerActivation, true);
  document.addEventListener("keydown", rememberKeyboardActivation, true);
}

function topModal() {
  return modalStack[modalStack.length - 1];
}

function isTabbable(element: HTMLElement) {
  if (element.tabIndex < 0 || element.closest("[inert], [aria-hidden='true']")) return false;
  if (element.getClientRects().length === 0) return false;
  const style = window.getComputedStyle(element);
  return style.visibility !== "hidden" && style.display !== "none";
}

function getTabbableElements(scope: HTMLElement) {
  return Array.from(scope.querySelectorAll<HTMLElement>(tabbableSelector)).filter(isTabbable);
}

function focusEntry(entry: ModalEntry) {
  if (!entry.scope.isConnected) return;

  const preferred = entry.scope.querySelector<HTMLElement>("[data-modal-initial-focus], [autofocus]");
  if (preferred && isTabbable(preferred)) {
    preferred.focus({ preventScroll: true });
    return;
  }

  const first = getTabbableElements(entry.scope)[0];
  (first ?? entry.scope).focus({ preventScroll: true });
}

function restoreInertStates() {
  for (const [element, wasInert] of originalInertStates) element.inert = wasInert;
  originalInertStates.clear();
}

function markInert(element: HTMLElement) {
  if (!originalInertStates.has(element)) originalInertStates.set(element, element.inert);
  element.inert = true;
}

function syncModalEnvironment() {
  restoreInertStates();

  const active = topModal();
  if (!active) {
    if (originalBodyOverflow !== null) {
      document.body.style.overflow = originalBodyOverflow;
      originalBodyOverflow = null;
    }
    return;
  }

  document.body.style.overflow = "hidden";
  let pathNode: HTMLElement | null = active.layer;
  while (pathNode && pathNode !== document.body) {
    const parentElement: HTMLElement | null = pathNode.parentElement;
    if (!parentElement) break;
    for (const sibling of Array.from(parentElement.children)) {
      if (sibling !== pathNode && sibling instanceof HTMLElement) markInert(sibling);
    }
    pathNode = parentElement;
  }
}

function registerModal(entry: ModalEntry) {
  if (modalStack.length === 0) originalBodyOverflow = document.body.style.overflow;
  modalStack.push(entry);
  syncModalEnvironment();

  const onKeyDown = (event: KeyboardEvent) => {
    if (topModal() !== entry) return;

    if (event.key === "Escape" && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      entry.onEscape();
      return;
    }

    if (event.key !== "Tab") return;
    const tabbable = getTabbableElements(entry.scope);
    if (tabbable.length === 0) {
      event.preventDefault();
      entry.scope.focus({ preventScroll: true });
      return;
    }

    const first = tabbable[0];
    const last = tabbable[tabbable.length - 1];
    const activeElement = document.activeElement;
    if (event.shiftKey && (activeElement === first || activeElement === entry.scope || !entry.scope.contains(activeElement))) {
      event.preventDefault();
      last.focus({ preventScroll: true });
    } else if (!event.shiftKey && (activeElement === last || !entry.scope.contains(activeElement))) {
      event.preventDefault();
      first.focus({ preventScroll: true });
    }
  };

  const onFocusIn = (event: FocusEvent) => {
    if (topModal() !== entry || entry.scope.contains(event.target as Node)) return;
    focusEntry(entry);
  };

  window.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("focusin", onFocusIn, true);
  focusEntry(entry);

  return () => {
    window.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("focusin", onFocusIn, true);

    const wasTop = topModal() === entry;
    const index = modalStack.lastIndexOf(entry);
    if (index >= 0) modalStack.splice(index, 1);
    syncModalEnvironment();

    if (!wasTop) return;
    const next = topModal();
    if (entry.opener?.isConnected && !entry.opener.closest("[inert]")) {
      entry.opener.focus({ preventScroll: true });
    } else if (next) {
      focusEntry(next);
    }
  };
}

export function useAccessibleModal<T extends HTMLElement = HTMLElement>({
  enabled,
  onEscape,
  returnFocusTo,
}: AccessibleModalOptions) {
  ensureActivationTracking();
  const scopeRef = useRef<T>(null);
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;
  const wasEnabledRef = useRef(false);
  const openerRef = useRef<HTMLElement | null>(null);

  if (enabled && !wasEnabledRef.current && typeof document !== "undefined") {
    const activeElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const recentActivation = lastActivation && Date.now() - lastActivation.at < 2_000
      ? lastActivation.element
      : null;
    openerRef.current = returnFocusTo?.isConnected
      ? returnFocusTo
      : recentActivation?.isConnected
        ? recentActivation
        : activeElement;
  }
  wasEnabledRef.current = enabled;

  useLayoutEffect(() => {
    if (!enabled || !scopeRef.current) return;

    const scope = scopeRef.current;
    const layer = scope.closest<HTMLElement>("[data-modal-layer]") ?? scope;
    return registerModal({
      scope,
      layer,
      opener: openerRef.current,
      onEscape: () => onEscapeRef.current(),
    });
  }, [enabled]);

  return scopeRef;
}
