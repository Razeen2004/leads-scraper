import { useEffect } from 'react';

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const visible = (el) => el.offsetParent !== null || el === document.activeElement;

// Gives every modal dialog (role="dialog" aria-modal="true") the standard keyboard behaviour: focus moves in when it
// opens, Tab stays inside, Escape presses its Close button, and focus goes back to what opened it. Pages need no changes.
export function useDialogA11y() {
  useEffect(() => {
    let current = null;
    let opener = null;
    const find = () => document.querySelector('[role="dialog"][aria-modal="true"]');
    const sync = () => {
      const d = find();
      if (d && d !== current) {
        opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : opener;
        current = d;
        if (!d.hasAttribute('tabindex')) d.setAttribute('tabindex', '-1');
        const first = [...d.querySelectorAll(FOCUSABLE)].find(visible);
        (first || d).focus({ preventScroll: true });
      } else if (!d && current) {
        current = null;
        if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
        opener = null;
      }
    };
    const obs = new MutationObserver(sync);
    obs.observe(document.body, { childList: true, subtree: true });
    const onKey = (e) => {
      const d = find();
      if (!d) return;
      if (e.key === 'Escape') {
        const close = [...d.querySelectorAll('button')].find((b) => /close/i.test(b.getAttribute('aria-label') || b.textContent || ''));
        if (close) { e.preventDefault(); close.click(); }
      } else if (e.key === 'Tab') {
        const items = [...d.querySelectorAll(FOCUSABLE)].filter(visible);
        if (!items.length) { e.preventDefault(); return; }
        const first = items[0], last = items[items.length - 1];
        if (!d.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { obs.disconnect(); document.removeEventListener('keydown', onKey); };
  }, []);
}
