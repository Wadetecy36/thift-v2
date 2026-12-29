import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

let activeScrollLocks = 0;
let savedBodyOverflow = '';

function acquireScrollLock() {
  if (activeScrollLocks === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  activeScrollLocks += 1;
}

function releaseScrollLock() {
  if (activeScrollLocks === 0) return;
  activeScrollLocks -= 1;
  if (activeScrollLocks === 0) {
    document.body.style.overflow = savedBodyOverflow;
    savedBodyOverflow = '';
  }
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.tabIndex < 0) return false;
    return el.getClientRects().length > 0;
  });
}

export interface UseFocusTrapOptions {
  /** Whether the dialog or sheet is currently open. */
  isOpen: boolean;
  /** Container element that bounds keyboard focus. */
  containerRef: RefObject<HTMLElement | null>;
  /** Optional element to focus first when opened. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Called when the user presses Escape while open. */
  onClose?: () => void;
  /** Locks document body scrolling while open. Defaults to true. */
  lockScroll?: boolean;
  /** Restores focus to the triggering element on close. Defaults to true. */
  restoreFocus?: boolean;
}

/**
 * Traps Tab/Shift+Tab focus inside an open modal, drawer, or sheet,
 * handles Escape dismissal, optionally locks body scroll, and restores
 * focus to the previously active element on close.
 */
export function useFocusTrap({
  isOpen,
  containerRef,
  initialFocusRef,
  onClose,
  lockScroll = true,
  restoreFocus = true,
}: UseFocusTrapOptions): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (lockScroll) {
      acquireScrollLock();
    }

    const focusTimer = window.setTimeout(() => {
      const container = containerRef.current;
      if (!container) return;

      const preferred = initialFocusRef?.current;
      if (preferred && container.contains(preferred) && preferred.getClientRects().length > 0) {
        preferred.focus();
        return;
      }

      if (container.contains(document.activeElement)) return;

      const focusables = getFocusableElements(container);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        if (!container.hasAttribute('tabindex')) {
          container.setAttribute('tabindex', '-1');
        }
        container.focus();
      }
    }, 20);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (onCloseRef.current) {
          event.preventDefault();
          event.stopPropagation();
          onCloseRef.current();
        }
        return;
      }

      if (event.key !== 'Tab') return;
      const container = containerRef.current;
      if (!container) return;

      const focusables = getFocusableElements(container);
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (!active || !container.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      if (lockScroll) {
        releaseScrollLock();
      }
      if (restoreFocus && previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [isOpen, containerRef, initialFocusRef, lockScroll, restoreFocus]);
}
