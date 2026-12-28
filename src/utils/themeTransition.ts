export interface ThemeTransitionEnv {
  hasStartViewTransition: boolean;
  prefersReducedMotion: boolean;
  isCoarsePointer: boolean;
  viewportWidth: number;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
  renderedCardCount: number;
}

export const VIEW_TRANSITION_MIN_VIEWPORT_WIDTH = 901;
export const VIEW_TRANSITION_MIN_CORES = 5;
export const VIEW_TRANSITION_MIN_MEMORY_GB = 5;
export const VIEW_TRANSITION_MAX_RENDERED_CARDS = 24;

/**
 * Decides whether a full-screen View Transition radial sweep is safe and smooth.
 * On mobile/tablet viewports, coarse touch pointers, low-core/low-memory phones,
 * or pages with many hydrated KaTeX cards, full-page bitmap capture + clip-path
 * masking stalls the compositor for 1-4+ seconds, so we flip polarity in 1 frame.
 */
export function shouldUseViewTransition(env: ThemeTransitionEnv): boolean {
  if (!env.hasStartViewTransition) return false;
  if (env.prefersReducedMotion) return false;
  if (env.isCoarsePointer) return false;
  if (env.viewportWidth < VIEW_TRANSITION_MIN_VIEWPORT_WIDTH) return false;
  if (
    typeof env.hardwareConcurrency === 'number' &&
    env.hardwareConcurrency > 0 &&
    env.hardwareConcurrency < VIEW_TRANSITION_MIN_CORES
  ) {
    return false;
  }
  if (
    typeof env.deviceMemoryGb === 'number' &&
    env.deviceMemoryGb > 0 &&
    env.deviceMemoryGb < VIEW_TRANSITION_MIN_MEMORY_GB
  ) {
    return false;
  }
  if (env.renderedCardCount > VIEW_TRANSITION_MAX_RENDERED_CARDS) {
    return false;
  }
  return true;
}

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function resolveSweepOriginMetrics(
  viewportWidth: number,
  viewportHeight: number,
  targetRect?: RectLike | null
): { x: number; y: number; r: number } {
  const vw = Math.max(1, viewportWidth);
  const vh = Math.max(1, viewportHeight);

  let x = vw - 64;
  let y = 28;

  if (targetRect && targetRect.width > 0 && targetRect.height > 0) {
    x = Math.round(targetRect.left + targetRect.width / 2);
    y = Math.round(targetRect.top + targetRect.height / 2);
  }

  const maxX = Math.max(x, vw - x);
  const maxY = Math.max(y, vh - y);
  const r = Math.ceil(Math.hypot(maxX, maxY));

  return { x, y, r };
}

export const THEME_VEIL_BASE_DIAMETER_PX = 120;

export interface RadialVeilMetrics {
  offsetX: number;
  offsetY: number;
  targetScale: number;
}

/**
 * Computes GPU compositor transform parameters for a lightweight 120x120 circular veil
 * centered at (x, y) that scales cleanly to cover the farthest viewport corner.
 */
export function computeRadialVeilMetrics(
  x: number,
  y: number,
  radiusPx: number,
  baseDiameterPx: number = THEME_VEIL_BASE_DIAMETER_PX
): RadialVeilMetrics {
  const safeDiameter = Math.max(16, baseDiameterPx);
  const baseRadius = safeDiameter / 2;
  const safeRadius = Math.max(baseRadius, radiusPx);
  const targetScale = Number(((safeRadius * 1.06) / baseRadius).toFixed(3));

  return {
    offsetX: Math.round(x - baseRadius),
    offsetY: Math.round(y - baseRadius),
    targetScale: Math.max(1, targetScale),
  };
}

export function resolveNextThemeMode<T extends 'dark' | 'light'>(
  currentTheme: T,
  pendingTheme: T | null
): 'dark' | 'light' {
  const effectiveTheme = pendingTheme ?? currentTheme;
  return effectiveTheme === 'light' ? 'dark' : 'light';
}

