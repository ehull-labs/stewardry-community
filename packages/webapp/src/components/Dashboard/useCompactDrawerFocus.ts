import { RefObject, useEffect } from 'react';

export function useCompactDrawerFocus(
  open: boolean,
  drawer: RefObject<HTMLDivElement>,
) {
  useEffect(() => {
    const root = drawer.current;
    if (!open || !root) return;
    const opener = document.activeElement as HTMLElement | null;
    const focusable = () =>
      Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex="0"]',
        ),
      ).filter(
        (el) =>
          !el.closest('[inert]') &&
          el.getClientRects().length > 0 &&
          getComputedStyle(el).visibility !== 'hidden',
      );
    // Allow the existing popover/dialog components to manage their own portals.
    const inPortal = (target: EventTarget | null) =>
      target instanceof Element && !!target.closest('.bp4-portal');
    const frame = requestAnimationFrame(() => (focusable()[0] || root).focus());
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || inPortal(event.target)) return;
      const items = focusable();
      const first = items[0] || root;
      const last = items[items.length - 1] || root;
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === root)
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !root.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    const onFocus = (event: FocusEvent) => {
      if (!root.contains(event.target as Node) && !inPortal(event.target))
        (focusable()[0] || root).focus();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocus);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocus);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open, drawer]);
}
