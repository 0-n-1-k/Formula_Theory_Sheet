import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIELD_BASE_RADIUS_PX,
  FIELD_MAX_RADIUS_PX,
  FIELD_OVERSCAN_PX,
  createFieldLattice,
  createInitialElectricFieldState,
  stepElectricField,
} from './electricFieldGrid.ts';

test('createFieldLattice generates evenly spaced home dots with overscan padding beyond all edges', () => {
  const interiorOnly = createFieldLattice(140, 70, 14, 0);
  assert.equal(interiorOnly.length, 50);
  for (const d of interiorOnly) {
    assert.ok(d.homeX > 0 && d.homeX < 140);
    assert.ok(d.homeY > 0 && d.homeY < 70);
    assert.equal(d.x, d.homeX);
    assert.equal(d.y, d.homeY);
  }

  const padded = createFieldLattice(140, 70, 14);
  assert.ok(padded.length > interiorOnly.length);
  const minX = Math.min(...padded.map((d) => d.homeX));
  const maxX = Math.max(...padded.map((d) => d.homeX));
  const minY = Math.min(...padded.map((d) => d.homeY));
  const maxY = Math.max(...padded.map((d) => d.homeY));
  assert.ok(minX <= -FIELD_OVERSCAN_PX + 14);
  assert.ok(maxX >= 140 + FIELD_OVERSCAN_PX - 14);
  assert.ok(minY <= -FIELD_OVERSCAN_PX + 14);
  assert.ok(maxY >= 70 + FIELD_OVERSCAN_PX - 14);
});

test('stepElectricField pulls overscan dots across the top edge to prevent border gaps', () => {
  const dots = createFieldLattice(600, 196, 14);
  const state = createInitialElectricFieldState(600, 196);
  state.hovered = true;
  state.targetX = 300;
  state.targetY = 56;
  state.currX = 300;
  state.currY = 56;
  state.lastFrameMs = 0;
  state.lastMoveMs = 0;

  for (let t = 16; t <= 2500; t += 16) {
    stepElectricField(state, dots, t);
  }

  const backfilledTopDots = dots.filter(
    (d) => d.homeY < 0 && d.y > 0 && Math.abs(d.x - 300) < 60
  );
  assert.ok(
    backfilledTopDots.length > 0,
    'Expected overscan dots from above the top edge to pull into the visible top strip'
  );
  const topmostVisibleY = Math.min(
    ...dots
      .filter((d) => d.y >= 0 && Math.abs(d.x - 300) < 20)
      .map((d) => d.y)
  );
  assert.ok(
    topmostVisibleY < 14,
    `Expected no top-edge gap wider than one lattice spacing (got ${topmostVisibleY.toFixed(2)}px)`
  );
});

test('stepElectricField pulls nearby dots toward the pointer while distant dots stay at home', () => {
  const dots = createFieldLattice(600, 200, 14);
  const state = createInitialElectricFieldState(600, 200);
  state.hovered = true;
  state.targetX = 120;
  state.targetY = 100;
  state.currX = 120;
  state.currY = 100;
  state.lastFrameMs = 0;
  state.lastMoveMs = 0;

  // Pick a dot ~40px away from the pointer and one far outside the field (>400px away)
  const nearDot = dots.find(
    (d) => Math.hypot(d.homeX - 120, d.homeY - 100) >= 35 && Math.hypot(d.homeX - 120, d.homeY - 100) <= 50
  );
  const farDot = dots.find((d) => Math.hypot(d.homeX - 120, d.homeY - 100) > 400);
  assert.ok(nearDot, 'Expected a nearby lattice dot');
  assert.ok(farDot, 'Expected a distant lattice dot');

  const initialNearDist = Math.hypot(nearDot.homeX - 120, nearDot.homeY - 100);

  for (let t = 16; t <= 800; t += 16) {
    stepElectricField(state, dots, t);
  }

  const afterNearDist = Math.hypot(nearDot.x - 120, nearDot.y - 100);
  assert.ok(
    afterNearDist < initialNearDist - 2,
    `Expected nearby dot to converge toward pointer (${afterNearDist.toFixed(2)} < ${initialNearDist.toFixed(2)})`
  );
  assert.equal(farDot.x, farDot.homeX, 'Distant dot outside field radius must remain at home X');
  assert.equal(farDot.y, farDot.homeY, 'Distant dot outside field radius must remain at home Y');
});

test('stepElectricField expands field radius monotonically on stationary dwell and stops when idle', () => {
  const dots = createFieldLattice(300, 160, 14);
  const state = createInitialElectricFieldState(300, 160);
  state.hovered = true;
  state.targetX = 150;
  state.targetY = 80;
  state.currX = 150;
  state.currY = 80;

  let prevRadius = FIELD_BASE_RADIUS_PX;
  let stopped = false;

  for (let t = 16; t <= 5000; t += 16) {
    const res = stepElectricField(state, dots, t);
    assert.ok(res.fieldRadiusPx >= prevRadius - 0.001, 'Field radius should grow monotonically during dwell');
    prevRadius = res.fieldRadiusPx;
    if (res.shouldStop) {
      stopped = true;
      break;
    }
  }

  assert.equal(stopped, true, 'Loop must pause once pointer is stationary and dots reach equilibrium');
  assert.ok(Math.abs(prevRadius - FIELD_MAX_RADIUS_PX) < 0.5);
});

test('stepElectricField springs dots back to home and settles cleanly after pointer leaves', () => {
  const dots = createFieldLattice(300, 160, 14);
  const state = createInitialElectricFieldState(300, 160);
  state.hovered = true;
  state.targetX = 150;
  state.targetY = 80;
  state.currX = 150;
  state.currY = 80;

  for (let t = 16; t <= 800; t += 16) {
    stepElectricField(state, dots, t);
  }

  state.hovered = false;
  let settled = false;
  for (let t = 816; t <= 5000; t += 16) {
    const res = stepElectricField(state, dots, t);
    if (res.shouldStop) {
      settled = res.isSettled;
      break;
    }
  }

  assert.equal(settled, true, 'Field must settle completely after pointer leaves');
  assert.equal(state.presence, 0);
  for (const d of dots) {
    assert.equal(d.x, d.homeX);
    assert.equal(d.y, d.homeY);
  }
});
