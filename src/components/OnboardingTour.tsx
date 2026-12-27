import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildSpotlightCutoutPath,
  chooseTourDockPosition,
  clampSpotlightToDockClearance,
  interpolateSpotlightRect,
  isSpotlightSettled,
  type SpotlightRect,
  type TourDockPosition,
} from '../utils/onboardingTourLayout';

export const TOUR_STORAGE_KEY = 'buet_eee_tour_seen_v1';

export interface TourStep {
  id: string;
  tag: string;
  title: string;
  body: string;
  selectors: readonly string[];
  combineSelectors?: boolean;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'term-switcher',
    tag: 'SEMESTER',
    title: 'Switch Semesters',
    body: 'Switch between L1-T1, L1-T2, and upcoming term archives without losing your saved progress.',
    selectors: ['#termSwitcherBtn', '.sb-phone-term-btn'],
  },
  {
    id: 'modes',
    tag: 'STUDY MODES',
    title: 'Formulas, Theory & Practice',
    body: 'Switch between Formula Sheets, Theorems & Definitions, and Past-Paper Practice.',
    selectors: ['.tabs'],
  },
  {
    id: 'dashboard',
    tag: 'DASHBOARD',
    title: 'Study Dashboard',
    body: 'Filter by course, Priority Topics, or Priority Unlearned. Launch Self-Test Blur, Random Flashcards, or Fold/Open All Topics here.',
    selectors: ['#commandDeck'],
  },
  {
    id: 'search',
    tag: 'SMART SEARCH',
    title: 'Search by Name, Symbol or Idea',
    body: 'Press / or Ctrl+K to search by equation name, LaTeX symbol, or a rough concept to jump straight to matching cards.',
    selectors: ['#fmq'],
  },
  {
    id: 'index',
    tag: 'TOPIC INDEX',
    title: 'Chapter Navigation',
    body: 'Open the slide-over index from anywhere to track chapter progress and jump straight to any topic.',
    selectors: ['#sbBtn', '#sbDetachedTab'],
  },
  {
    id: 'topic-actions',
    tag: 'TOPIC ACTIONS',
    title: 'Exam Frequency & Quick Actions',
    body: 'Check 1/5 to 5/5 exam frequency or LEGACY badges. Right-click a topic header (or press and hold on mobile) to bulk-mark, quiz, copy, or print it.',
    selectors: [
      'main:not([hidden]) details.fmt:not(.hidden) > summary',
      'details.fmt:not(.hidden) > summary',
    ],
  },
  {
    id: 'cards',
    tag: 'FOCUS READER',
    title: 'Interactive Cards & Focus Reader',
    body: 'Click any card to open the Focus Reader popup with clean numbered lists. Expand Note or Steps inline, scroll long equations with your wheel, or add personal notes.',
    selectors: [
      'main:not([hidden]) details.fmt[open] .fmi:not(.hidden)',
      'main:not([hidden]) details.fmt:not(.hidden)',
      'details.fmt:not(.hidden)',
      '.fmi:not(.hidden)',
    ],
  },
  {
    id: 'controls',
    tag: 'TOOLS & PRINT',
    title: 'Exam Countdown & Settings',
    body: 'Set your exam countdown date, print A4 sheets, export or import your progress, and replay this walkthrough anytime.',
    selectors: ['#goalToggleBtn', '#settingsBtn'],
    combineSelectors: true,
  },
  {
    id: 'practice',
    tag: 'PRACTICE HUD',
    title: 'Fullscreen PDF Practice',
    body: 'Read past-paper PDFs fullscreen while searching and pinning formula cards right on top of the page.',
    selectors: ['#tabPrac'],
  },
];

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}

function getViewportMetrics(svgEl: SVGSVGElement | null): { vw: number; vh: number; isMobile: boolean } {
  const vw = svgEl?.clientWidth || document.documentElement.clientWidth || window.innerWidth;
  const vh = svgEl?.clientHeight || window.visualViewport?.height || window.innerHeight;
  return { vw, vh, isMobile: vw <= 600 };
}

function getTopSafeOffset(isMobile: boolean): number {
  const chromeEl = document.querySelector<HTMLElement>('.top-chrome');
  if (chromeEl) {
    const pos = window.getComputedStyle(chromeEl).position;
    if (pos === 'sticky' || pos === 'fixed') {
      return Math.round(chromeEl.getBoundingClientRect().height) + 12;
    }
  }
  return isMobile ? 12 : 16;
}

function isElementVisible(el: Element | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.hidden) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function resolveStepElements(step: TourStep): HTMLElement[] {
  if (step.combineSelectors) {
    const found: HTMLElement[] = [];
    for (const sel of step.selectors) {
      const el = document.querySelector(sel);
      if (isElementVisible(el)) found.push(el);
    }
    return found;
  }
  for (const sel of step.selectors) {
    const el = document.querySelector(sel);
    if (isElementVisible(el)) return [el];
  }
  return [];
}

function measureCombinedRect(
  elements: HTMLElement[],
  vw: number,
  vh: number
): SpotlightRect | null {
  if (elements.length === 0) return null;
  let minTop = Infinity;
  let minLeft = Infinity;
  let maxBottom = -Infinity;
  let maxRight = -Infinity;

  for (const el of elements) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    minTop = Math.min(minTop, r.top);
    minLeft = Math.min(minLeft, r.left);
    maxBottom = Math.max(maxBottom, r.bottom);
    maxRight = Math.max(maxRight, r.right);
  }

  if (!Number.isFinite(minTop)) return null;

  const pad = vw <= 600 ? 5 : 6;
  const edgePad = 4;
  const top = Math.max(edgePad, minTop - pad);
  const left = Math.max(edgePad, minLeft - pad);
  const right = Math.min(vw - edgePad, maxRight + pad);
  const bottom = Math.min(vh - edgePad, maxBottom + pad);
  const width = right - left;
  const height = bottom - top;

  if (width < 12 || height < 12 || bottom < 0 || top > vh || right < 0 || left > vw) {
    return null;
  }

  return { top, left, width, height };
}

function readTargetCourseSignal(elements: HTMLElement[]): string {
  for (const el of elements) {
    try {
      const sig = window.getComputedStyle(el).getPropertyValue('--course-signal').trim();
      if (sig) return sig;
    } catch {
      // ignore
    }
  }
  return '';
}

export function markOnboardingTourSeen(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TOUR_STORAGE_KEY, '1');
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

export function clearOnboardingTourSeen(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(TOUR_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

export function hasSeenOnboardingTour(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(TOUR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export interface OnboardingTourProps {
  open: boolean;
  onClose: () => void;
  onStepEnter?: (stepId: string) => void;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  open,
  onClose,
  onStepEnter,
}) => {
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [dockPos, setDockPos] = useState<TourDockPosition>('bottom');
  const [dockOffsetY, setDockOffsetY] = useState<number>(0);
  const [accentSignal, setAccentSignal] = useState<string>('');

  const dockRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const scrimPathRef = useRef<SVGPathElement | null>(null);
  const reticleRectRef = useRef<SVGRectElement | null>(null);

  const currentRectRef = useRef<SpotlightRect | null>(null);
  const targetRectRef = useRef<SpotlightRect | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastFrameMsRef = useRef<number>(0);
  const activeScrollUntilRef = useRef<number>(0);
  const dockPosRef = useRef<TourDockPosition>('bottom');

  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];
  const totalSteps = TOUR_STEPS.length;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === totalSteps - 1;

  const finishTour = useCallback(() => {
    markOnboardingTourSeen();
    onClose();
  }, [onClose]);

  const goNext = useCallback(() => {
    if (stepIdx >= totalSteps - 1) {
      finishTour();
    } else {
      setStepIdx((prev) => Math.min(totalSteps - 1, prev + 1));
    }
  }, [stepIdx, totalSteps, finishTour]);

  const goBack = useCallback(() => {
    setStepIdx((prev) => Math.max(0, prev - 1));
  }, []);

  // Reset to step 0 each time the tour is opened
  useEffect(() => {
    if (open) {
      setStepIdx(0);
      currentRectRef.current = null;
      targetRectRef.current = null;
    }
  }, [open]);

  // Notify parent when entering a step so it can ensure relevant panels/sections are visible
  useEffect(() => {
    if (!open) return;
    onStepEnter?.(step.id);
  }, [open, step.id, onStepEnter]);

  // Directly paint the SVG scrim cutout and glowing reticle with zero React re-renders
  const applyGeometryToDom = useCallback((rect: SpotlightRect | null) => {
    const svgEl = svgRef.current;
    const { vw, vh } = getViewportMetrics(svgEl);
    if (svgEl) {
      svgEl.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    }
    const scrimEl = scrimPathRef.current;
    if (scrimEl) {
      scrimEl.setAttribute('d', buildSpotlightCutoutPath(vw, vh, rect, 12));
    }
    const reticleEl = reticleRectRef.current;
    if (reticleEl) {
      if (rect && rect.width >= 12 && rect.height >= 12) {
        reticleEl.setAttribute('x', rect.left.toFixed(2));
        reticleEl.setAttribute('y', rect.top.toFixed(2));
        reticleEl.setAttribute('width', rect.width.toFixed(2));
        reticleEl.setAttribute('height', rect.height.toFixed(2));
        reticleEl.style.opacity = '1';
      } else {
        reticleEl.style.opacity = '0';
      }
    }
  }, []);

  const stopAnimationLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const stepRef = useRef<TourStep>(step);
  stepRef.current = step;

  const computeClearedSpotlight = useCallback((elements: HTMLElement[]) => {
    const { vw, vh, isMobile } = getViewportMetrics(svgRef.current);
    const rawRect = measureCombinedRect(elements, vw, vh);
    const dockHeight = dockRef.current?.offsetHeight || (isMobile ? 164 : 132);
    const dockMargin = isMobile ? 12 : 18;
    const topSafeOffset = getTopSafeOffset(isMobile);
    const nextDock = chooseTourDockPosition(rawRect, dockHeight, vh, topSafeOffset, dockMargin);
    dockPosRef.current = nextDock;
    setDockPos((prev) => (prev === nextDock ? prev : nextDock));
    const computedY =
      nextDock === 'top'
        ? Math.max(12, dockMargin)
        : Math.max(12, Math.round(vh - dockHeight - dockMargin));
    setDockOffsetY((prev) => (Math.abs(prev - computedY) < 1 ? prev : computedY));
    const clearedRect = clampSpotlightToDockClearance(
      rawRect,
      nextDock,
      dockHeight,
      vh,
      topSafeOffset,
      dockMargin,
      10
    );
    return { rawRect, clearedRect, nextDock, vw, vh, isMobile, dockHeight, dockMargin, topSafeOffset };
  }, []);

  const startAnimationLoop = useCallback(() => {
    if (rafIdRef.current !== null) return;
    lastFrameMsRef.current = performance.now();

    const tick = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMsRef.current) / 1000));
      lastFrameMsRef.current = nowMs;

      // Re-sample target rect while smooth scroll is in progress
      const stillScrolling = nowMs < activeScrollUntilRef.current;
      if (stillScrolling) {
        const els = resolveStepElements(stepRef.current);
        const { clearedRect } = computeClearedSpotlight(els);
        targetRectRef.current = clearedRect;
      }

      const target = targetRectRef.current;
      if (!target) {
        currentRectRef.current = null;
        applyGeometryToDom(null);
        if (!stillScrolling) {
          rafIdRef.current = null;
          return;
        }
        rafIdRef.current = window.requestAnimationFrame(tick);
        return;
      }

      const reduced = prefersReducedMotion();
      const prev = currentRectRef.current;
      if (!prev || reduced) {
        currentRectRef.current = target;
        applyGeometryToDom(target);
        if (!stillScrolling) {
          rafIdRef.current = null;
          return;
        }
        rafIdRef.current = window.requestAnimationFrame(tick);
        return;
      }

      // Smooth critically-damped glide at 60fps
      const alpha = 1 - Math.exp(-13 * dt);
      const next = interpolateSpotlightRect(prev, target, alpha);

      if (isSpotlightSettled(next, target, 0.35)) {
        currentRectRef.current = target;
        applyGeometryToDom(target);
        if (!stillScrolling) {
          rafIdRef.current = null;
          return;
        }
      } else {
        currentRectRef.current = next;
        applyGeometryToDom(next);
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [applyGeometryToDom, computeClearedSpotlight]);

  const measureAndSyncStep = useCallback(
    (scrollIntoSafeZone: boolean) => {
      if (!open) return;
      const elements = resolveStepElements(step);
      const signal = readTargetCourseSignal(elements);
      setAccentSignal((prev) => (prev === signal ? prev : signal));

      const { vh, isMobile, dockHeight, dockMargin, topSafeOffset } =
        computeClearedSpotlight(elements);

      if (scrollIntoSafeZone && elements.length > 0) {
        const target = elements[0];
        const r = target.getBoundingClientRect();
        const dockReserve = dockHeight + dockMargin + 18;
        const safeTop = topSafeOffset;
        const safeBottom = vh - dockReserve;
        const availableHeight = Math.max(120, safeBottom - safeTop);
        const isTopChromeControl = Boolean(target.closest('.top-chrome'));

        if (isTopChromeControl && window.scrollY > 4) {
          try {
            window.scrollTo({
              top: 0,
              behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            });
          } catch {
            window.scrollTo(0, 0);
          }
          activeScrollUntilRef.current = performance.now() + 560;
        } else if (!isTopChromeControl && (r.top < safeTop || r.bottom > safeBottom)) {
          // For tall containers on mobile (like the Dashboard or long formula cards), align top near safeTop
          // so the maximum content stays visible above the bottom tour dock.
          const isTallElement = r.height > availableHeight * 0.85;
          const desiredTop = isTallElement
            ? safeTop + (isMobile ? 4 : 12)
            : Math.max(
                safeTop + 12,
                Math.round(safeTop + (availableHeight - r.height) * 0.38)
              );
          const scrollDelta = r.top - desiredTop;
          const nextScrollY = Math.max(0, Math.round(window.scrollY + scrollDelta));
          if (Math.abs(nextScrollY - window.scrollY) > 4) {
            try {
              window.scrollTo({
                top: nextScrollY,
                behavior: prefersReducedMotion() ? 'auto' : 'smooth',
              });
            } catch {
              window.scrollTo(0, nextScrollY);
            }
            activeScrollUntilRef.current = performance.now() + 560;
          }
        }
      }

      const { clearedRect } = computeClearedSpotlight(elements);
      targetRectRef.current = clearedRect;
      startAnimationLoop();
    },
    [open, step, computeClearedSpotlight, startAnimationLoop]
  );

  // Measure on open / step change after parent DOM updates settle (single scroll trigger to avoid smooth-scroll stall)
  useLayoutEffect(() => {
    if (!open) {
      stopAnimationLoop();
      return;
    }
    const rafFollowup = window.requestAnimationFrame(() => {
      measureAndSyncStep(true);
    });
    const postScrollCheck = window.setTimeout(() => {
      const els = resolveStepElements(step);
      const { clearedRect } = computeClearedSpotlight(els);
      targetRectRef.current = clearedRect;
      startAnimationLoop();
    }, 580);

    return () => {
      window.cancelAnimationFrame(rafFollowup);
      window.clearTimeout(postScrollCheck);
    };
  }, [open, step, measureAndSyncStep, stopAnimationLoop, computeClearedSpotlight, startAnimationLoop]);

  // Keep spotlight locked to target on scroll, resize, and mobile visualViewport shifts at 60fps
  useEffect(() => {
    if (!open) return;

    const handleViewportChange = () => {
      const els = resolveStepElements(stepRef.current);
      const { clearedRect } = computeClearedSpotlight(els);
      targetRectRef.current = clearedRect;
      // During programmatic smooth-scroll transitions, let the rAF glide interpolate cleanly;
      // snap 1:1 only when the user manually scrolls or resizes.
      if (performance.now() >= activeScrollUntilRef.current) {
        currentRectRef.current = clearedRect;
        applyGeometryToDom(clearedRect);
      } else {
        startAnimationLoop();
      }
    };

    window.addEventListener('scroll', handleViewportChange, { passive: true, capture: true });
    window.addEventListener('resize', handleViewportChange, { passive: true });
    const vv = window.visualViewport;
    vv?.addEventListener('resize', handleViewportChange);
    vv?.addEventListener('scroll', handleViewportChange);
    return () => {
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
      vv?.removeEventListener('resize', handleViewportChange);
      vv?.removeEventListener('scroll', handleViewportChange);
      stopAnimationLoop();
    };
  }, [open, applyGeometryToDom, computeClearedSpotlight, startAnimationLoop, stopAnimationLoop]);

  // Keyboard navigation: Escape closes, ArrowRight/Enter advances, ArrowLeft goes back
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        finishTour();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        goBack();
      } else if (e.key === 'Enter') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'BUTTON') return;
        e.preventDefault();
        e.stopPropagation();
        goNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, finishTour, goNext, goBack]);

  if (!open || typeof document === 'undefined') return null;

  const progressRatio = (stepIdx + 1) / totalSteps;
  const dockStyle: React.CSSProperties = accentSignal
    ? { ['--tour-accent' as string]: accentSignal }
    : {};

  return createPortal(
    <div
      id="onboardingTourLayer"
      className="tour-layer"
      aria-live="polite"
      style={dockStyle}
    >
      <svg
        ref={svgRef}
        className="tour-spotlight-svg"
        aria-hidden="true"
        preserveAspectRatio="none"
      >
        <path
          ref={scrimPathRef}
          className="tour-scrim-path"
          fillRule="evenodd"
          d={`M0 0 H${window.innerWidth} V${window.innerHeight} H0 Z`}
        />
        <rect
          ref={reticleRectRef}
          className="tour-reticle-rect"
          x="0"
          y="0"
          width="0"
          height="0"
          rx="12"
          ry="12"
          style={{ opacity: 0 }}
        />
      </svg>

      <div
        ref={dockRef}
        id="onboardingTourDialog"
        className="tour-dock"
        data-dock={dockPos}
        data-step={step.id}
        style={
          dockOffsetY > 0
            ? { transform: `translate3d(0, ${dockOffsetY}px, 0)` }
            : undefined
        }
        role="dialog"
        aria-modal="true"
        aria-labelledby="tourStepTitle"
        aria-describedby="tourStepBody"
      >
        <div className="tour-progress-track" aria-hidden="true">
          <div
            className="tour-progress-fill"
            style={{ transform: `scaleX(${progressRatio.toFixed(4)})` }}
          />
        </div>

        <div className="tour-dock-top">
          <div className="tour-dock-eyebrow">
            <span className="tour-step-counter">
              STEP {String(stepIdx + 1).padStart(2, '0')} / {String(totalSteps).padStart(2, '0')}
            </span>
            <span className="tour-step-tag">{step.tag}</span>
          </div>

          <div className="tour-dock-top-right">
            <div className="tour-step-dots" role="tablist" aria-label="Walkthrough steps">
              {TOUR_STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === stepIdx}
                  aria-label={`Step ${idx + 1}: ${s.title}`}
                  className={`tour-step-dot${idx === stepIdx ? ' is-active' : ''}${
                    idx < stepIdx ? ' is-done' : ''
                  }`}
                  onClick={() => setStepIdx(idx)}
                />
              ))}
            </div>
            <button
              type="button"
              className="tour-skip-btn"
              onClick={finishTour}
              aria-label="Skip walkthrough tour"
            >
              Skip
            </button>
          </div>
        </div>

        <div className="tour-dock-main">
          <div key={step.id} className="tour-dock-copy">
            <h2 id="tourStepTitle" className="tour-title">
              {step.title}
            </h2>
            <p id="tourStepBody" className="tour-body">
              {step.body}
            </p>
          </div>

          <div className="tour-actions">
            <button
              type="button"
              className="tour-btn tour-btn-secondary"
              onClick={goBack}
              disabled={isFirst}
            >
              Back
            </button>
            <button
              type="button"
              className="tour-btn tour-btn-primary"
              onClick={goNext}
            >
              {isLast ? 'Start Studying' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
