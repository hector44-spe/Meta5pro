"use client";

import { useEffect } from "react";

const KEYBOARD_THRESHOLD = 120;

// Let the browser manage ordinary page inputs. Only adjust the nearest
// scrollable pane inside a dialog when the field would actually be clipped.
function revealDialogField(field: HTMLElement) {
  const boundary = field.closest(
    '[role="dialog"], dialog, .project-edit-modal-overlay, .admin_edit_modal_overlay, .re_admin_modal_overlay, .signal-admin-modal, .request-card-modal-overlay, .dm-backdrop, .as-backdrop, .settings-drawer-panel, .cards-drawer-panel, [class*="modalBackdrop"], [class*="modalOverlay"], .dep_modal_backdrop'
  );
  if (!boundary) return;
  for (let pane = field.parentElement; pane && boundary.contains(pane); pane = pane.parentElement) {
    if (pane.scrollHeight <= pane.clientHeight || !/^(auto|scroll)$/.test(getComputedStyle(pane).overflowY)) continue;
    const bounds = pane.getBoundingClientRect();
    const header = pane.querySelector<HTMLElement>(
      ':scope > :is([class*="modalHead"], .admin_edit_modal_header, .re_admin_modal_header, .dm-header, [class*="modal_head"], [class*="modal-head"])'
    );
    const top = Math.max(bounds.top, header?.getBoundingClientRect().bottom ?? bounds.top) + 8;
    const bottom = bounds.bottom - 12;
    const rect = field.getBoundingClientRect();
    if (bottom <= top) return;
    if (rect.height > bottom - top) {
      // Keep a visible editing area without snapping a partly visible field.
      if (rect.top >= bottom || rect.bottom <= top) pane.scrollTop += rect.top - top;
      return;
    }
    if (rect.bottom > bottom) pane.scrollTop += rect.bottom - bottom;
    else if (rect.top < top) pane.scrollTop -= top - rect.top;
    return;
  }
}

function isEditableElement(element: Element | null): element is HTMLElement {
  return (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement ||
    (element instanceof HTMLElement && element.isContentEditable)
  );
}

/**
 * Publishes one viewport contract for every route. Mobile browsers resize the
 * visual viewport when the keyboard opens, but `vh` and layout viewport values
 * are inconsistent between Safari and Chromium. CSS consumes these properties
 * instead of guessing which viewport the browser currently exposes.
 */
export default function ViewportMetrics() {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let stableHeight = window.innerHeight;
    let stableWidth = window.innerWidth;
    let frame = 0;
    let revealField = false;

    const publish = (event?: Event) => {
      // Coalesce keyboard animation frames without fighting manual scrolling.
      if (event?.type === "focusin" || event?.type === "resize") revealField = true;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const visualHeight = Math.round(viewport?.height ?? window.innerHeight);
        const offsetTop = Math.round(viewport?.offsetTop ?? 0);
        const widthChanged = Math.abs(window.innerWidth - stableWidth) > 40;
        const activeInput = isEditableElement(document.activeElement);
        // Safari can pan the visual viewport while the keyboard stays open.
        // The pan changes the bottom offset, not how much height was lost.
        const referenceHeight = widthChanged ? window.innerHeight : stableHeight;
        const keyboardOpen = activeInput && referenceHeight - visualHeight >= KEYBOARD_THRESHOLD;

        if (widthChanged || (!keyboardOpen && visualHeight >= stableHeight - KEYBOARD_THRESHOLD)) {
          stableHeight = window.innerHeight;
          stableWidth = window.innerWidth;
        }

        const keyboardInset = keyboardOpen
          ? Math.max(0, stableHeight - visualHeight - offsetTop)
          : 0;
        // `interactive-widget=resizes-content` already places fixed elements
        // above the keyboard. Only add an offset on browsers that leave the
        // layout viewport at its original height (notably older iOS Safari).
        const layoutAlreadyResized = Math.abs(window.innerHeight - visualHeight) < 2;
        const fixedBottomOffset = layoutAlreadyResized ? 0 : keyboardInset;

        root.style.setProperty("--app-viewport-height", `${stableHeight}px`);
        root.style.setProperty("--visual-viewport-height", `${visualHeight}px`);
        root.style.setProperty("--visual-viewport-offset-top", `${offsetTop}px`);
        root.style.setProperty("--app-keyboard-inset", `${keyboardInset}px`);
        root.style.setProperty("--fixed-bottom-keyboard-offset", `${fixedBottomOffset}px`);
        // The dashboard is a bounded scroll pane. Reserve keyboard space only once.
        root.style.setProperty("--dashboard-viewport-height", `${visualHeight}px`);
        root.dataset.keyboardOpen = keyboardOpen ? "true" : "false";

        const field = document.activeElement;
        if (revealField && isEditableElement(field)) revealDialogField(field);
        revealField = false;
      });
    };

    publish();
    viewport?.addEventListener("resize", publish);
    viewport?.addEventListener("scroll", publish);
    window.addEventListener("resize", publish);
    window.addEventListener("orientationchange", publish);
    document.addEventListener("focusin", publish);
    document.addEventListener("focusout", publish);

    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", publish);
      viewport?.removeEventListener("scroll", publish);
      window.removeEventListener("resize", publish);
      window.removeEventListener("orientationchange", publish);
      document.removeEventListener("focusin", publish);
      document.removeEventListener("focusout", publish);
    };
  }, []);

  return null;
}
