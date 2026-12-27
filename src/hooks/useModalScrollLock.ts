import { useEffect } from 'react';

let activeModalLocks = 0;

function syncScrollLock(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (activeModalLocks > 0) {
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
  } else {
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  }
}

/**
 * Reference-counted background scroll lock while any modal dialog is open.
 * Safe across overlapping modals and Vite HMR reloads (never gets stuck at overflow: hidden).
 */
export function useModalScrollLock(open: boolean): void {
  useEffect(() => {
    if (!open) {
      if (activeModalLocks === 0) {
        syncScrollLock();
      }
      return;
    }

    activeModalLocks += 1;
    syncScrollLock();

    return () => {
      activeModalLocks = Math.max(0, activeModalLocks - 1);
      syncScrollLock();
    };
  }, [open]);
}
