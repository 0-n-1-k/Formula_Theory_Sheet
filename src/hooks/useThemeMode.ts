import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';

export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'buet_eee_theme_v1';

interface ViewTransitionLike {
  finished: Promise<void>;
  skipTransition?: () => void;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => ViewTransitionLike;
};

function readInitialTheme(): ThemeMode {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.dataset.theme;
    if (attr === 'light' || attr === 'dark') return attr;
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    }
  } catch {
    // Ignore storage access errors in hardened browsers
  }
  return 'dark';
}

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = theme === 'light' ? '#f2f1ec' : '#030305';
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function resolveSweepOrigin(event?: MouseEvent<HTMLElement>): { x: number; y: number; r: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  let x = vw - 64;
  let y = 28;

  const targetEl =
    event?.currentTarget ||
    (typeof document !== 'undefined'
      ? document.getElementById('themeToggleBtn')
      : null);

  if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
    const rect = targetEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      x = Math.round(rect.left + rect.width / 2);
      y = Math.round(rect.top + rect.height / 2);
    }
  }

  const maxX = Math.max(x, vw - x);
  const maxY = Math.max(y, vh - y);
  const r = Math.ceil(Math.hypot(maxX, maxY));

  return { x, y, r };
}

export function useThemeMode() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(readInitialTheme);
  const activeTransitionRef = useRef<ViewTransitionLike | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    applyThemeToDocument(themeMode);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(THEME_STORAGE_KEY, themeMode);
      }
    } catch {
      // Ignore storage access errors
    }
  }, [themeMode]);

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(fallbackTimerRef.current);
      }
      if (typeof document !== 'undefined') {
        const root = document.documentElement;
        root.classList.remove('is-theme-vt', 'is-theme-fallback');
        root.style.removeProperty('--theme-vt-x');
        root.style.removeProperty('--theme-vt-y');
        root.style.removeProperty('--theme-vt-r');
      }
    };
  }, []);

  const toggleThemeMode = useCallback(
    (event?: MouseEvent<HTMLElement>) => {
      const nextTheme: ThemeMode = themeMode === 'light' ? 'dark' : 'light';

      if (typeof document === 'undefined' || prefersReducedMotion()) {
        setThemeMode(nextTheme);
        return;
      }

      const doc = document as DocumentWithViewTransition;
      const root = document.documentElement;

      if (typeof doc.startViewTransition === 'function') {
        if (activeTransitionRef.current) {
          activeTransitionRef.current.skipTransition?.();
          activeTransitionRef.current = null;
        }

        const { x, y, r } = resolveSweepOrigin(event);
        root.style.setProperty('--theme-vt-x', `${x}px`);
        root.style.setProperty('--theme-vt-y', `${y}px`);
        root.style.setProperty('--theme-vt-r', `${r}px`);
        root.classList.add('is-theme-vt');

        try {
          const transition = doc.startViewTransition(() => {
            applyThemeToDocument(nextTheme);
            flushSync(() => {
              setThemeMode(nextTheme);
            });
          });
          activeTransitionRef.current = transition;
          transition.finished
            .catch(() => {
              // Ignore aborted transition rejections on rapid toggles
            })
            .finally(() => {
              if (activeTransitionRef.current === transition) {
                activeTransitionRef.current = null;
                root.classList.remove('is-theme-vt');
                root.style.removeProperty('--theme-vt-x');
                root.style.removeProperty('--theme-vt-y');
                root.style.removeProperty('--theme-vt-r');
              }
            });
          return;
        } catch {
          root.classList.remove('is-theme-vt');
          root.style.removeProperty('--theme-vt-x');
          root.style.removeProperty('--theme-vt-y');
          root.style.removeProperty('--theme-vt-r');
        }
      }

      // Lightweight 6-surface fallback for browsers without View Transitions
      if (fallbackTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(fallbackTimerRef.current);
      }
      root.classList.add('is-theme-fallback');
      applyThemeToDocument(nextTheme);
      setThemeMode(nextTheme);
      if (typeof window !== 'undefined') {
        fallbackTimerRef.current = window.setTimeout(() => {
          root.classList.remove('is-theme-fallback');
          fallbackTimerRef.current = null;
        }, 240);
      }
    },
    [themeMode]
  );

  return {
    themeMode,
    setThemeMode,
    toggleThemeMode,
  };
}
