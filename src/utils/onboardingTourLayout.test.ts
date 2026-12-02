import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSpotlightCutoutPath,
  chooseTourDockPosition,
  clampSpotlightToDockClearance,
  interpolateSpotlightRect,
  isSpotlightSettled,
} from './onboardingTourLayout';

test('buildSpotlightCutoutPath returns outer viewport rectangle when rect is null', () => {
  const path = buildSpotlightCutoutPath(1440, 900, null);
  assert.equal(path, 'M0 0 H1440 V900 H0 Z');
});

test('buildSpotlightCutoutPath punches out a rounded inner rectangle', () => {
  const path = buildSpotlightCutoutPath(
    1440,
    900,
    { top: 100, left: 200, width: 320, height: 80 },
    12
  );
  assert.ok(path.startsWith('M0 0 H1440 V900 H0 Z M212.00 100.00'));
  assert.ok(path.includes('A12.00 12.00 0 0 1'));
  assert.ok(path.endsWith('Z'));
});

test('interpolateSpotlightRect and isSpotlightSettled converge cleanly', () => {
  let curr = { top: 0, left: 0, width: 100, height: 40 };
  const target = { top: 200, left: 300, width: 400, height: 120 };
  assert.equal(isSpotlightSettled(curr, target), false);

  for (let i = 0; i < 60; i++) {
    curr = interpolateSpotlightRect(curr, target, 0.25);
  }
  assert.equal(isSpotlightSettled(curr, target, 0.5), true);
});

test('chooseTourDockPosition defaults to bottom and flips to top when target sits at bottom', () => {
  // Target near top -> stay docked at bottom
  assert.equal(
    chooseTourDockPosition({ top: 80, left: 100, width: 500, height: 120 }, 130, 900),
    'bottom'
  );
  // Target near bottom edge -> flip dock to top
  assert.equal(
    chooseTourDockPosition({ top: 760, left: 100, width: 500, height: 90 }, 130, 900),
    'top'
  );
  // Very tall target spanning screen -> keep steady at bottom
  assert.equal(
    chooseTourDockPosition({ top: 40, left: 100, width: 500, height: 820 }, 130, 900),
    'bottom'
  );
});

test('clampSpotlightToDockClearance prevents tall mobile targets from running behind the tour dock', () => {
  // Tall dashboard on 375x667 iPhone SE with 170px bottom dock
  const clamped = clampSpotlightToDockClearance(
    { top: 18, left: 6, width: 363, height: 600 },
    'bottom',
    170,
    667,
    12,
    12,
    10
  );
  assert.ok(clamped);
  // maxBottom = 667 - 170 - 12 - 10 = 475 -> height = 475 - 18 = 457
  assert.equal(clamped.top, 18);
  assert.equal(clamped.top + clamped.height, 475);

  // Target that clears the dock remains unchanged
  const untouched = clampSpotlightToDockClearance(
    { top: 44, left: 8, width: 359, height: 48 },
    'bottom',
    170,
    667,
    12,
    12,
    10
  );
  assert.deepEqual(untouched, { top: 44, left: 8, width: 359, height: 48 });

  // Top-docked bar trims top edge of a tall element cleanly
  const topClamped = clampSpotlightToDockClearance(
    { top: 100, left: 8, width: 359, height: 500 },
    'top',
    160,
    667,
    12,
    12,
    10
  );
  assert.ok(topClamped);
  // minTop = 12 + 160 + 10 = 182
  assert.equal(topClamped.top, 182);
  assert.equal(topClamped.top + topClamped.height, 600);
});
