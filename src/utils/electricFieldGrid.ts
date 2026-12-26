export interface FieldDot {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface ElectricFieldState {
  hovered: boolean;
  lastFrameMs: number;
  lastMoveMs: number;
  targetX: number;
  targetY: number;
  currX: number;
  currY: number;
  presence: number; // 0..1 overall hover fade-in/fade-out
  dwell: number; // 0..1 gradual stationary field expansion
}

export interface ElectricFieldStepResult {
  fieldRadiusPx: number;
  easedDwell: number;
  shouldStop: boolean;
  isSettled: boolean;
}

export const FIELD_GRID_SPACING_PX = 14;
export const FIELD_BASE_RADIUS_PX = 135;
export const FIELD_MAX_RADIUS_PX = 255;
export const FIELD_OVERSCAN_PX = FIELD_GRID_SPACING_PX * 3;

const SPRING_STIFFNESS = 28;
const SPRING_DAMPING = 9.5;
const SOFTENING_PX = 22;
const BASE_ATTRACT_STRENGTH = 540;
const DWELL_ATTRACT_BOOST = 220;

export function createInitialElectricFieldState(
  width: number,
  height: number
): ElectricFieldState {
  const cx = width * 0.5;
  const cy = height * 0.5;
  return {
    hovered: false,
    lastFrameMs: 0,
    lastMoveMs: 0,
    targetX: cx,
    targetY: cy,
    currX: cx,
    currY: cy,
    presence: 0,
    dwell: 0,
  };
}

/**
 * Generates an evenly spaced lattice of spring-tethered dots spanning `(width, height)`
 * plus `overscanPx` padding rings beyond all four edges so inward electrostatic pull
 * never exposes empty gaps along the container borders.
 */
export function createFieldLattice(
  width: number,
  height: number,
  spacing: number = FIELD_GRID_SPACING_PX,
  overscanPx: number = FIELD_OVERSCAN_PX
): FieldDot[] {
  if (width <= 0 || height <= 0 || spacing <= 0) return [];
  const dots: FieldDot[] = [];
  const offsetX = ((width % spacing) * 0.5) || spacing * 0.5;
  const offsetY = ((height % spacing) * 0.5) || spacing * 0.5;
  const padSteps = Math.max(0, Math.ceil(overscanPx / spacing));
  const padPx = padSteps * spacing;

  for (let y = offsetY - padPx; y < height + padPx; y += spacing) {
    for (let x = offsetX - padPx; x < width + padPx; x += spacing) {
      dots.push({
        homeX: x,
        homeY: y,
        x,
        y,
        vx: 0,
        vy: 0,
      });
    }
  }
  return dots;
}

/**
 * Advances the electrostatic field and every lattice dot by one frame.
 * Mutates `state` and `dots` in place for zero-allocation 60fps rendering.
 */
export function stepElectricField(
  state: ElectricFieldState,
  dots: FieldDot[],
  nowMs: number
): ElectricFieldStepResult {
  const dt = Math.min(0.05, Math.max(0.001, (nowMs - state.lastFrameMs) / 1000));
  state.lastFrameMs = nowMs;

  // Smooth exponential pointer tracking
  const posAlpha = 1 - Math.exp(-10 * dt);
  state.currX += (state.targetX - state.currX) * posAlpha;
  state.currY += (state.targetY - state.currY) * posAlpha;

  const pointerDist = Math.hypot(state.targetX - state.currX, state.targetY - state.currY);
  const idleMs = nowMs - state.lastMoveMs;

  if (state.hovered) {
    state.presence = Math.min(1, state.presence + dt * 4.2);
    if (idleMs > 90 || pointerDist < 2) {
      state.dwell = Math.min(1, state.dwell + dt * 0.45);
    } else if (pointerDist > 16) {
      state.dwell = Math.max(0, state.dwell - dt * 1.1);
    }
  } else {
    state.presence = Math.max(0, state.presence - dt * 3.0);
    state.dwell = Math.max(0, state.dwell - dt * 1.6);
  }

  const easedDwell = 1 - Math.pow(1 - state.dwell, 2.2);
  const fieldRadiusPx =
    FIELD_BASE_RADIUS_PX + easedDwell * (FIELD_MAX_RADIUS_PX - FIELD_BASE_RADIUS_PX);
  const radiusSq = fieldRadiusPx * fieldRadiusPx;
  const attractCoeff =
    (BASE_ATTRACT_STRENGTH + DWELL_ATTRACT_BOOST * easedDwell) * state.presence;

  let maxDisplacement = 0;
  let maxSpeed = 0;

  for (let i = 0; i < dots.length; i++) {
    const dot = dots[i];
    const homeDx = dot.homeX - dot.x;
    const homeDy = dot.homeY - dot.y;

    let ax = homeDx * SPRING_STIFFNESS - dot.vx * SPRING_DAMPING;
    let ay = homeDy * SPRING_STIFFNESS - dot.vy * SPRING_DAMPING;

    if (attractCoeff > 0.01) {
      const dx = state.currX - dot.x;
      const dy = state.currY - dot.y;
      const distSq = dx * dx + dy * dy;

      if (distSq < radiusSq) {
        const dist = Math.sqrt(distSq);
        const u = dist / fieldRadiusPx;
        const falloff = (1 - u) * (1 - u);
        const invDenom = 1 / (dist + SOFTENING_PX);
        const force = attractCoeff * falloff;
        ax += dx * invDenom * force;
        ay += dy * invDenom * force;
      }
    }

    // Skip integration for completely resting dots outside the field
    if (
      Math.abs(ax) < 0.001 &&
      Math.abs(ay) < 0.001 &&
      Math.abs(dot.vx) < 0.001 &&
      Math.abs(dot.vy) < 0.001
    ) {
      continue;
    }

    dot.vx += ax * dt;
    dot.vy += ay * dt;
    dot.x += dot.vx * dt;
    dot.y += dot.vy * dt;

    const disp = Math.hypot(dot.x - dot.homeX, dot.y - dot.homeY);
    const spd = Math.hypot(dot.vx, dot.vy);
    if (disp > maxDisplacement) maxDisplacement = disp;
    if (spd > maxSpeed) maxSpeed = spd;
  }

  const isSettled =
    !state.hovered &&
    state.presence <= 0.002 &&
    state.dwell <= 0.002 &&
    maxDisplacement < 0.05 &&
    maxSpeed < 0.15;

  if (isSettled) {
    state.presence = 0;
    state.dwell = 0;
    for (let i = 0; i < dots.length; i++) {
      const dot = dots[i];
      dot.x = dot.homeX;
      dot.y = dot.homeY;
      dot.vx = 0;
      dot.vy = 0;
    }
  }

  const isHoverFullyIdle =
    state.hovered &&
    state.presence >= 0.999 &&
    state.dwell >= 0.999 &&
    pointerDist < 0.08 &&
    maxSpeed < 0.15;

  return {
    fieldRadiusPx,
    easedDwell,
    shouldStop: isSettled || isHoverFullyIdle,
    isSettled,
  };
}
