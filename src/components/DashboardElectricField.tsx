import React, { memo, useEffect, useRef } from 'react';
import {
  FIELD_GRID_SPACING_PX,
  createFieldLattice,
  createInitialElectricFieldState,
  stepElectricField,
  type ElectricFieldState,
  type FieldDot,
} from '../utils/electricFieldGrid';

export interface DashboardElectricFieldProps {
  containerRef: React.RefObject<HTMLElement | null>;
  course: string;
}

function parseRgbColor(raw: string): [number, number, number] {
  const value = raw.trim();
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    if (hex.length === 3) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return [r, g, b];
      }
    } else if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return [r, g, b];
      }
    }
  }
  const rgbMatch = value.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  return [41, 151, 255];
}

function resolveDeckSignalRgb(el: HTMLElement): [number, number, number] {
  if (typeof window === 'undefined') return [41, 151, 255];
  const computed = window.getComputedStyle(el);
  const raw =
    computed.getPropertyValue('--course-signal').trim() ||
    computed.getPropertyValue('--accent').trim() ||
    '#2997ff';
  const [r, g, b] = parseRgbColor(raw);
  // Subtle lift toward white so dots stay legible on dark matte surfaces
  return [
    Math.round(r + (255 - r) * 0.14),
    Math.round(g + (255 - g) * 0.14),
    Math.round(b + (255 - b) * 0.14),
  ];
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

function isTouchOnlyDevice(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(hover: none), (pointer: coarse)').matches)
  );
}

export const DashboardElectricField = memo(function DashboardElectricField({
  containerRef,
  course,
}: DashboardElectricFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rgbRef = useRef<[number, number, number]>([41, 151, 255]);
  const triggerRedrawRef = useRef<(() => void) | null>(null);

  // Refresh the field tint whenever the active course accent changes
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    // Wait one micro-frame so data-course attribute CSS cascade has applied
    const rafId = window.requestAnimationFrame(() => {
      if (!container.isConnected) return;
      rgbRef.current = resolveDeckSignalRgb(container);
      triggerRedrawRef.current?.();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [containerRef, course]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || typeof window === 'undefined') return;
    if (isTouchOnlyDevice()) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let dots: FieldDot[] = [];
    let rafId: number | null = null;
    const state: ElectricFieldState = createInitialElectricFieldState(0, 0);

    rgbRef.current = resolveDeckSignalRgb(container);

    const drawDots = (fieldRadiusPx: number, staticMode: boolean) => {
      ctx.clearRect(0, 0, width, height);
      if (state.presence <= 0.002 || dots.length === 0) return;

      const [r, g, b] = rgbRef.current;
      const radiusSq = fieldRadiusPx * fieldRadiusPx;
      const maxCoreAlpha = 0.78 * state.presence;

      // Subtle ambient radial charge halo under the converging dots
      const haloGrad = ctx.createRadialGradient(
        state.currX,
        state.currY,
        0,
        state.currX,
        state.currY,
        fieldRadiusPx * 0.72
      );
      haloGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.09 * state.presence).toFixed(4)})`);
      haloGrad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${(0.03 * state.presence).toFixed(4)})`);
      haloGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = haloGrad;
      ctx.fillRect(0, 0, width, height);

      for (let i = 0; i < dots.length; i++) {
        const dot = dots[i];
        const drawX = staticMode ? dot.homeX : dot.x;
        const drawY = staticMode ? dot.homeY : dot.y;
        if (drawX < -4 || drawX > width + 4 || drawY < -4 || drawY > height + 4) continue;
        const dx = state.currX - drawX;
        const dy = state.currY - drawY;
        const distSq = dx * dx + dy * dy;
        if (distSq >= radiusSq) continue;

        const dist = Math.sqrt(distSq);
        const u = dist / fieldRadiusPx;
        const falloff = (1 - u) * (1 - u);
        const disp = staticMode ? 0 : Math.hypot(dot.x - dot.homeX, dot.y - dot.homeY);
        const pullBoost = Math.min(1, disp / 10);

        const alpha = Math.min(0.92, maxCoreAlpha * (0.28 + 0.72 * falloff) * (0.78 + 0.35 * pullBoost));
        if (alpha <= 0.01) continue;

        const dotRadius = 1.05 + falloff * 0.55 + pullBoost * 0.35;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(drawX, drawY, dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (nowMs: number) => {
      if (!container.isConnected) {
        stopLoop();
        return;
      }
      const res = stepElectricField(state, dots, nowMs);
      drawDots(res.fieldRadiusPx, false);

      if (res.shouldStop) {
        rafId = null;
        if (res.isSettled) {
          ctx.clearRect(0, 0, width, height);
        }
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (prefersReducedMotion()) {
        if (state.hovered) {
          state.presence = 0.55;
          drawDots(160, true);
        } else {
          state.presence = 0;
          ctx.clearRect(0, 0, width, height);
        }
        return;
      }
      if (rafId === null) {
        state.lastFrameMs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    triggerRedrawRef.current = () => {
      if (state.presence > 0.002 || state.hovered) {
        startLoop();
      }
    };

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const nextW = Math.max(0, Math.round(rect.width));
      const nextH = Math.max(0, Math.round(rect.height));
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      if (nextW === width && nextH === height && nextDpr === dpr) return;

      width = nextW;
      height = nextH;
      dpr = nextDpr;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dots = createFieldLattice(width, height, FIELD_GRID_SPACING_PX);

      if (state.presence > 0.002 || state.hovered) {
        startLoop();
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    const updatePointer = (e: PointerEvent, isEnter: boolean) => {
      if (e.pointerType === 'touch') return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
      state.targetX = x;
      state.targetY = y;
      if (isEnter && state.presence < 0.05) {
        state.currX = x;
        state.currY = y;
      }
      state.hovered = true;
      state.lastMoveMs = performance.now();
      startLoop();
    };

    const handlePointerEnter = (e: PointerEvent) => updatePointer(e, true);
    const handlePointerMove = (e: PointerEvent) => updatePointer(e, false);
    const handlePointerLeave = () => {
      state.hovered = false;
      startLoop();
    };

    syncCanvasSize();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(syncCanvasSize);
      resizeObserver.observe(container);
    } else {
      window.addEventListener('resize', syncCanvasSize);
    }

    container.addEventListener('pointerenter', handlePointerEnter);
    container.addEventListener('pointermove', handlePointerMove, { passive: true });
    container.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      stopLoop();
      triggerRedrawRef.current = null;
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', syncCanvasSize);
      }
      container.removeEventListener('pointerenter', handlePointerEnter);
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [containerRef]);

  return (
    <canvas
      ref={canvasRef}
      className="command-deck-field-canvas"
      aria-hidden="true"
    />
  );
});
