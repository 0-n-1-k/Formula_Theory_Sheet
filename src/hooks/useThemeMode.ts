import { useSyncExternalStore, type MouseEvent } from 'react';
import {
  resolveSweepOriginMetrics,
  shouldUseViewTransition,
} from '../utils/themeTransition';

export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'buet_eee_theme_v1';

interface ViewTransitionLike {
  finished: Promise<void>;
  skipTransition?: () => void;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => ViewTransitionLike;
};

type NavigatorWithMemory = Navigator & {
  deviceMemory?: number;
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
  if (document.documentElement.dataset.theme !== theme) {
    document.documentElement.dataset.theme = theme;
  }
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    const nextColor = theme === 'light' ? '#f2f1ec' : '#030305';
    if (meta.content !== nextColor) {
      meta.content = nextColor;
    }
  }
}

function persistTheme(theme: ThemeMode): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
  } catch {
    // Ignore storage access errors
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isCoarsePointerDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(hover: none), (pointer: coarse)').matches;
}

function countRenderedCards(): number {
  if (typeof document === 'undefined') return 0;
  return document.getElementsByClassName('fmi').length;
}

// Module-level store so theme toggles never force App.tsx or the formula tree to re-render
let currentTheme: ThemeMode = readInitialTheme();
let activeTransition: ViewTransitionLike | null = null;
const listeners = new Set<() => void>();

if (typeof document !== 'undefined') {
  applyThemeToDocument(currentTheme);
}

function emitThemeChange(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeThemeMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getThemeModeSnapshot(): ThemeMode {
  return currentTheme;
}

export function setGlobalThemeMode(nextTheme: ThemeMode): void {
  if (currentTheme === nextTheme) return;
  currentTheme = nextTheme;
  applyThemeToDocument(nextTheme);
  persistTheme(nextTheme);
  emitThemeChange();
}

export function toggleGlobalThemeMode(event?: MouseEvent<HTMLElement>): void {
  const nextTheme: ThemeMode = currentTheme === 'light' ? 'dark' : 'light';

  if (typeof document === 'undefined' || typeof window === 'undefined') {
    setGlobalThemeMode(nextTheme);
    return;
  }

  const doc = document as DocumentWithViewTransition;
  const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithMemory) : undefined;
  const allowViewTransition = shouldUseViewTransition({
    hasStartViewTransition: typeof doc.startViewTransition === 'function',
    prefersReducedMotion: prefersReducedMotion(),
    isCoarsePointer: isCoarsePointerDevice(),
    viewportWidth: window.innerWidth,
    hardwareConcurrency: nav?.hardwareConcurrency,
    deviceMemoryGb: nav?.deviceMemory,
    renderedCardCount: countRenderedCards(),
  });

  if (!allowViewTransition) {
    // Fast 1-frame polarity flip on phones, tablets, low-end hardware, or heavy open sheets.
    // Zero full-page bitmap capture, zero flushSync, zero multi-frame surface repaints.
    setGlobalThemeMode(nextTheme);
    return;
  }

  const root = document.documentElement;
  if (activeTransition) {
    activeTransition.skipTransition?.();
    activeTransition = null;
  }

  const targetEl =
    event?.currentTarget || document.getElementById('themeToggleBtn');
  const targetRect =
    targetEl && typeof targetEl.getBoundingClientRect === 'function'
      ? targetEl.getBoundingClientRect()
      : null;
  const { x, y, r } = resolveSweepOriginMetrics(
    window.innerWidth,
    window.innerHeight,
    targetRect
  );

  root.style.setProperty('--theme-vt-x', `${x}px`);
  root.style.setProperty('--theme-vt-y', `${y}px`);
  root.style.setProperty('--theme-vt-r', `${r}px`);
  root.classList.add('is-theme-vt');

  try {
    const transition = doc.startViewTransition!(() => {
      setGlobalThemeMode(nextTheme);
    });
    activeTransition = transition;
    transition.finished
      .catch(() => {
        // Ignore aborted transition rejections on rapid toggles
      })
      .finally(() => {
        if (activeTransition === transition) {
          activeTransition = null;
          root.classList.remove('is-theme-vt');
          root.style.removeProperty('--theme-vt-x');
          root.style.removeProperty('--theme-vt-y');
          root.style.removeProperty('--theme-vt-r');
        }
      });
  } catch {
    root.classList.remove('is-theme-vt');
    root.style.removeProperty('--theme-vt-x');
    root.style.removeProperty('--theme-vt-y');
    root.style.removeProperty('--theme-vt-r');
    setGlobalThemeMode(nextTheme);
  }
}

export function useThemeMode() {
  const themeMode = useSyncExternalStore(
    subscribeThemeMode,
    getThemeModeSnapshot,
    () => 'dark' as ThemeMode
  );

  return {
    themeMode,
    setThemeMode: setGlobalThemeMode,
    toggleThemeMode: toggleGlobalThemeMode,
  };
}
