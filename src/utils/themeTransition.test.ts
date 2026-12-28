import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRadialVeilMetrics,
  resolveNextThemeMode,
  resolveSweepOriginMetrics,
  shouldUseViewTransition,
  THEME_VEIL_BASE_DIAMETER_PX,
  VIEW_TRANSITION_MAX_RENDERED_CARDS,
  type ThemeTransitionEnv,
} from './themeTransition';

const DESKTOP_FAST_ENV: ThemeTransitionEnv = {
  hasStartViewTransition: true,
  prefersReducedMotion: false,
  isCoarsePointer: false,
  viewportWidth: 1440,
  hardwareConcurrency: 8,
  deviceMemoryGb: 8,
  renderedCardCount: 12,
};

test('allows view transition on fast desktop with modest open card count', () => {
  assert.equal(shouldUseViewTransition(DESKTOP_FAST_ENV), true);
  assert.equal(
    shouldUseViewTransition({
      ...DESKTOP_FAST_ENV,
      hardwareConcurrency: undefined,
      deviceMemoryGb: undefined,
    }),
    true
  );
});

test('disables view transition on mobile viewports and coarse pointers', () => {
  assert.equal(
    shouldUseViewTransition({ ...DESKTOP_FAST_ENV, viewportWidth: 390 }),
    false
  );
  assert.equal(
    shouldUseViewTransition({ ...DESKTOP_FAST_ENV, viewportWidth: 900 }),
    false
  );
  assert.equal(
    shouldUseViewTransition({ ...DESKTOP_FAST_ENV, isCoarsePointer: true }),
    false
  );
});

test('disables view transition on low-core or low-memory devices', () => {
  assert.equal(
    shouldUseViewTransition({ ...DESKTOP_FAST_ENV, hardwareConcurrency: 4 }),
    false
  );
  assert.equal(
    shouldUseViewTransition({ ...DESKTOP_FAST_ENV, deviceMemoryGb: 4 }),
    false
  );
});

test('disables view transition when too many cards are hydrated in DOM', () => {
  assert.equal(
    shouldUseViewTransition({
      ...DESKTOP_FAST_ENV,
      renderedCardCount: VIEW_TRANSITION_MAX_RENDERED_CARDS,
    }),
    true
  );
  assert.equal(
    shouldUseViewTransition({
      ...DESKTOP_FAST_ENV,
      renderedCardCount: VIEW_TRANSITION_MAX_RENDERED_CARDS + 1,
    }),
    false
  );
});

test('disables view transition when unsupported or reduced motion is requested', () => {
  assert.equal(
    shouldUseViewTransition({ ...DESKTOP_FAST_ENV, hasStartViewTransition: false }),
    false
  );
  assert.equal(
    shouldUseViewTransition({ ...DESKTOP_FAST_ENV, prefersReducedMotion: true }),
    false
  );
});

test('computes sweep origin and maximum corner radius accurately', () => {
  const origin = resolveSweepOriginMetrics(1440, 900, {
    left: 1300,
    top: 10,
    width: 60,
    height: 36,
  });
  assert.equal(origin.x, 1330);
  assert.equal(origin.y, 28);
  assert.equal(origin.r, Math.ceil(Math.hypot(1330, 872)));
});

test('computes GPU radial veil offset and scale to cover farthest viewport corner', () => {
  const origin = resolveSweepOriginMetrics(390, 844, {
    left: 300,
    top: 7,
    width: 34,
    height: 34,
  });
  const veil = computeRadialVeilMetrics(origin.x, origin.y, origin.r);
  const baseRadius = THEME_VEIL_BASE_DIAMETER_PX / 2;

  assert.equal(veil.offsetX, origin.x - baseRadius);
  assert.equal(veil.offsetY, origin.y - baseRadius);
  assert.ok(veil.targetScale * baseRadius >= origin.r);
});

test('resolves next theme reliably during rapid double-tap transitions', () => {
  assert.equal(resolveNextThemeMode('dark', null), 'light');
  assert.equal(resolveNextThemeMode('light', null), 'dark');
  // While dark -> light veil is still expanding, a second tap reverses back to dark
  assert.equal(resolveNextThemeMode('dark', 'light'), 'dark');
  assert.equal(resolveNextThemeMode('light', 'dark'), 'light');
});

