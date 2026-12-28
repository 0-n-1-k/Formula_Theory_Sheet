import { useSyncExternalStore, type MouseEvent } from 'react';
import {
  computeRadialVeilMetrics,
  resolveNextThemeMode,
  resolveSweepOriginMetrics,
  shouldUseViewTransition,
  THEME_VEIL_BASE_DIAMETER_PX,
} from '../utils/themeTransition';

export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'buet_eee_theme_v1';

const THEME_VEIL_ID = 'themeVeilOverlay';
const VEIL_EXPAND_MS = 185;
const VEIL_FADE_MS = 165;
const VEIL_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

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
let pendingTheme: ThemeMode | null = null;
let activeTransition: ViewTransitionLike | null = null;
let activeVeilAnim: Animation | null = null;
let activeVeilRaf1: number | null = null;
let activeVeilRaf2: number | null = null;
let activeVeilRunId = 0;
const listeners = new Set<() => void>();

if (typeof document !== 'undefined') {
  applyThemeToDocument(currentTheme);
}

function emitThemeChange(): void {
  listeners.forEach((listener) => listener());
}

function getOrCreateVeilElement(): HTMLDivElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  let el = document.getElementById(THEME_VEIL_ID) as HTMLDivElement | null;
  if (!el) {
    el = document.createElement('div');
    el.id = THEME_VEIL_ID;
    el.className = 'theme-veil-overlay';
    el.setAttribute('aria-hidden', 'true');
    el.hidden = true;
    el.style.width = `${THEME_VEIL_BASE_DIAMETER_PX}px`;
    el.style.height = `${THEME_VEIL_BASE_DIAMETER_PX}px`;
    document.body.appendChild(el);
  }
  return el;
}

function cancelActiveVeil(keepSwitchingClass = false): void {
  activeVeilRunId += 1;
  pendingTheme = null;
  if (activeVeilRaf1 !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(activeVeilRaf1);
    activeVeilRaf1 = null;
  }
  if (activeVeilRaf2 !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(activeVeilRaf2);
    activeVeilRaf2 = null;
  }
  if (activeVeilAnim) {
    try {
      activeVeilAnim.cancel();
    } catch {
      // Ignore already-finished animation cancellation errors
    }
    activeVeilAnim = null;
  }
  if (typeof document !== 'undefined') {
    const el = document.getElementById(THEME_VEIL_ID);
    if (el) {
      el.hidden = true;
    }
    if (!keepSwitchingClass) {
      document.documentElement.classList.remove('is-theme-switching');
    }
  }
}

function applyThemeWithoutTransitionStorm(nextTheme: ThemeMode): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    setGlobalThemeMode(nextTheme);
    return;
  }
  const root = document.documentElement;
  root.classList.add('is-theme-switching');
  setGlobalThemeMode(nextTheme);
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      root.classList.remove('is-theme-switching');
    });
  });
}

function runGpuRadialVeilSweep(
  nextTheme: ThemeMode,
  targetRect: DOMRect | null
): void {
  const veil = getOrCreateVeilElement();
  if (!veil || typeof veil.animate !== 'function') {
    applyThemeWithoutTransitionStorm(nextTheme);
    return;
  }

  cancelActiveVeil(true);
  const runId = activeVeilRunId;
  pendingTheme = nextTheme;

  const root = document.documentElement;
  const { x, y, r } = resolveSweepOriginMetrics(
    window.innerWidth,
    window.innerHeight,
    targetRect
  );
  const { offsetX, offsetY, targetScale } = computeRadialVeilMetrics(
    x,
    y,
    r,
    THEME_VEIL_BASE_DIAMETER_PX
  );

  root.classList.add('is-theme-switching');
  veil.style.backgroundColor = nextTheme === 'light' ? '#f2f1ec' : '#030305';
  veil.hidden = false;

  const startTransform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(0.08)`;
  const endTransform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${targetScale})`;

  const expandAnim = veil.animate(
    [
      { transform: startTransform, opacity: 0.96 },
      { transform: endTransform, opacity: 1 },
    ],
    {
      duration: VEIL_EXPAND_MS,
      easing: VEIL_EASING,
      fill: 'forwards',
    }
  );
  activeVeilAnim = expandAnim;

  expandAnim.finished
    .then(() => {
      if (runId !== activeVeilRunId) return;
      // Viewport is cleanly covered by the matte veil -> flip theme in 1 frame with zero flash
      pendingTheme = null;
      setGlobalThemeMode(nextTheme);

      activeVeilRaf1 = window.requestAnimationFrame(() => {
        if (runId !== activeVeilRunId) return;
        activeVeilRaf1 = null;
        activeVeilRaf2 = window.requestAnimationFrame(() => {
          if (runId !== activeVeilRunId) return;
          activeVeilRaf2 = null;
          const fadeAnim = veil.animate(
            [
              { transform: endTransform, opacity: 1 },
              { transform: endTransform, opacity: 0 },
            ],
            {
              duration: VEIL_FADE_MS,
              easing: VEIL_EASING,
              fill: 'forwards',
            }
          );
          activeVeilAnim = fadeAnim;
          fadeAnim.finished
            .catch(() => {
              // Ignore aborted fade on rapid re-toggle
            })
            .finally(() => {
              if (runId !== activeVeilRunId) return;
              try {
                expandAnim.cancel();
                fadeAnim.cancel();
              } catch {
                // Ignore cancellation cleanup errors
              }
              activeVeilAnim = null;
              veil.hidden = true;
              root.classList.remove('is-theme-switching');
            });
        });
      });
    })
    .catch(() => {
      // Aborted by a subsequent rapid tap; newer run owns cleanup
    });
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
  const nextTheme: ThemeMode = resolveNextThemeMode(currentTheme, pendingTheme);

  if (typeof document === 'undefined' || typeof window === 'undefined') {
    setGlobalThemeMode(nextTheme);
    return;
  }

  const reducedMotion = prefersReducedMotion();
  if (reducedMotion) {
    cancelActiveVeil();
    applyThemeWithoutTransitionStorm(nextTheme);
    return;
  }

  const targetEl =
    event?.currentTarget || document.getElementById('themeToggleBtn');
  const targetRect =
    targetEl && typeof targetEl.getBoundingClientRect === 'function'
      ? targetEl.getBoundingClientRect()
      : null;

  const doc = document as DocumentWithViewTransition;
  const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithMemory) : undefined;
  const allowViewTransition = shouldUseViewTransition({
    hasStartViewTransition: typeof doc.startViewTransition === 'function',
    prefersReducedMotion: reducedMotion,
    isCoarsePointer: isCoarsePointerDevice(),
    viewportWidth: window.innerWidth,
    hardwareConcurrency: nav?.hardwareConcurrency,
    deviceMemoryGb: nav?.deviceMemory,
    renderedCardCount: countRenderedCards(),
  });

  if (!allowViewTransition) {
    // Pure GPU compositor radial veil sweep (120x120px circle scaled via transform + opacity):
    // Zero full-page bitmap capture, zero flushSync, zero multi-frame CSS transition storm.
    runGpuRadialVeilSweep(nextTheme, targetRect);
    return;
  }

  cancelActiveVeil();

  const root = document.documentElement;
  if (activeTransition) {
    activeTransition.skipTransition?.();
    activeTransition = null;
  }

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
    runGpuRadialVeilSweep(nextTheme, targetRect);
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

