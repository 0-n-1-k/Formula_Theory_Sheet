import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { FormulaCardRecord } from '../utils/formulaSearch';
import {
  PINNED_MIN_HEIGHT,
  PINNED_MIN_WIDTH,
  clampPinnedCardPosition,
  clampPinnedLayoutsToViewport,
  computeCornerResizedLayout,
  createInitialPinnedLayout,
  estimatePinnedCardSize,
  getPinnedCardSizeMode,
  type PinnedCardLayout,
  type ResizeDirection,
} from '../utils/storageSafety';

export interface UsePinnedCardsOptions {
  cardLayoutMetaById: ReadonlyMap<string, { lengthScore: number; isWide: boolean }>;
  onAfterPin?: () => void;
}

export function usePinnedCards({
  cardLayoutMetaById,
  onAfterPin,
}: UsePinnedCardsOptions) {
  const [pinnedCards, setPinnedCards] = useState<FormulaCardRecord[]>([]);
  const [minimizedPinnedIds, setMinimizedPinnedIds] = useState<Record<string, boolean>>({});
  const [pinnedLayouts, setPinnedLayouts] = useState<Record<string, PinnedCardLayout>>({});
  const [pinInteraction, setPinInteraction] = useState<{
    type: 'drag' | 'resize';
    cardId: string;
    direction?: ResizeDirection;
    startX: number;
    startY: number;
    startLayout: PinnedCardLayout;
  } | null>(null);

  const topPinZIndexRef = useRef<number>(10010);
  const pinnedCardsRef = useRef<FormulaCardRecord[]>(pinnedCards);
  const pinnedLayoutsRef = useRef<Record<string, PinnedCardLayout>>(pinnedLayouts);
  pinnedCardsRef.current = pinnedCards;
  pinnedLayoutsRef.current = pinnedLayouts;
  const pinnedCardDomRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const clampLayoutsForViewport = useCallback((vw: number, vh: number) => {
    setPinnedLayouts((prev) => clampPinnedLayoutsToViewport(prev, vw, vh));
  }, []);

  const bringPinnedCardToFront = useCallback((cardId: string) => {
    topPinZIndexRef.current += 1;
    const nextZ = topPinZIndexRef.current;
    setPinnedLayouts((prev) => {
      const existing = prev[cardId];
      if (!existing) return prev;
      return {
        ...prev,
        [cardId]: {
          ...existing,
          zIndex: nextZ,
        },
      };
    });
  }, []);

  const handlePinCard = useCallback(
    (card: FormulaCardRecord) => {
      const fittedSize = estimatePinnedCardSize({
        rawLatex: card.rawLatex,
        codeContent: card.codeContent,
        htmlContent: card.htmlContent,
        hasSteps: Boolean(card.steps && card.steps.length > 0),
        isWide: Boolean(cardLayoutMetaById.get(card.id)?.isWide),
      });
      const nextList = [
        card,
        ...pinnedCardsRef.current.filter((c) => c.id !== card.id),
      ].slice(0, 4);
      const keepIds = new Set(nextList.map((c) => c.id));
      pinnedCardsRef.current = nextList;
      topPinZIndexRef.current += 1;
      const nextZ = topPinZIndexRef.current;
      setPinnedCards(nextList);
      setPinnedLayouts((prevLayouts) => {
        // Prune layouts of cards evicted by the 4-card cap.
        const pruned: Record<string, PinnedCardLayout> = {};
        for (const id of Object.keys(prevLayouts)) {
          if (keepIds.has(id)) pruned[id] = prevLayouts[id];
        }
        if (pruned[card.id]) {
          pruned[card.id] = { ...pruned[card.id], zIndex: nextZ };
          return pruned;
        }
        pruned[card.id] = createInitialPinnedLayout(
          Object.keys(pruned).length,
          window.innerWidth,
          window.innerHeight,
          nextZ,
          fittedSize
        );
        return pruned;
      });
      setMinimizedPinnedIds((prev) => {
        const next: Record<string, boolean> = {};
        for (const id of Object.keys(prev)) {
          if (keepIds.has(id) && id !== card.id) next[id] = prev[id];
        }
        return next;
      });
      onAfterPin?.();
    },
    [onAfterPin, cardLayoutMetaById]
  );

  const handleUnpinCard = useCallback((cardId: string) => {
    setPinnedCards((prev) => prev.filter((c) => c.id !== cardId));
    setMinimizedPinnedIds((prev) => {
      const next = { ...prev };
      delete next[cardId];
      return next;
    });
    setPinnedLayouts((prev) => {
      const next = { ...prev };
      delete next[cardId];
      return next;
    });
  }, []);

  const handleUnpinAll = useCallback(() => {
    setPinnedCards([]);
    setMinimizedPinnedIds({});
    setPinnedLayouts({});
    setPinInteraction(null);
  }, []);

  const handleToggleMinimizePin = useCallback(
    (cardId: string) => {
      const targetCard = pinnedCards.find((c) => c.id === cardId);
      const fittedSize = estimatePinnedCardSize({
        rawLatex: targetCard?.rawLatex,
        codeContent: targetCard?.codeContent,
        htmlContent: targetCard?.htmlContent,
        hasSteps: Boolean(targetCard?.steps && targetCard.steps.length > 0),
        isWide: Boolean(cardLayoutMetaById.get(cardId)?.isWide),
      });
      const cur =
        pinnedLayoutsRef.current[cardId] ??
        createInitialPinnedLayout(0, window.innerWidth, window.innerHeight, 10010, fittedSize);
      const currentMode = getPinnedCardSizeMode(
        cur.width,
        cur.height,
        Boolean(minimizedPinnedIds[cardId])
      );
      const nextIsFormulaOnly = currentMode !== 'formula-only';
      const targetW = nextIsFormulaOnly
        ? PINNED_MIN_WIDTH
        : Math.min(fittedSize.width, Math.max(PINNED_MIN_WIDTH, window.innerWidth - 32));
      const targetH = nextIsFormulaOnly
        ? PINNED_MIN_HEIGHT
        : Math.min(fittedSize.height, Math.max(PINNED_MIN_HEIGHT, window.innerHeight - 100));
      const clampedPos = clampPinnedCardPosition(
        cur.x,
        cur.y,
        targetW,
        targetH,
        window.innerWidth,
        window.innerHeight
      );
      topPinZIndexRef.current += 1;
      const nextLayout: PinnedCardLayout = {
        x: clampedPos.x,
        y: clampedPos.y,
        width: targetW,
        height: targetH,
        zIndex: topPinZIndexRef.current,
      };
      setMinimizedPinnedIds((prevMin) => ({
        ...prevMin,
        [cardId]: nextIsFormulaOnly,
      }));
      setPinnedLayouts((prev) => ({ ...prev, [cardId]: nextLayout }));
    },
    [minimizedPinnedIds, pinnedCards, cardLayoutMetaById]
  );

  const startDragPin = useCallback(
    (e: React.MouseEvent, cardId: string, layout: PinnedCardLayout) => {
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      e.stopPropagation();
      topPinZIndexRef.current += 1;
      const nextLayout = { ...layout, zIndex: topPinZIndexRef.current };
      setPinnedLayouts((prev) => ({ ...prev, [cardId]: nextLayout }));
      setPinInteraction({
        type: 'drag',
        cardId,
        startX: e.clientX,
        startY: e.clientY,
        startLayout: nextLayout,
      });
    },
    []
  );

  const startResizePin = useCallback(
    (
      e: React.MouseEvent,
      cardId: string,
      direction: ResizeDirection,
      layout: PinnedCardLayout
    ) => {
      e.preventDefault();
      e.stopPropagation();
      topPinZIndexRef.current += 1;
      const nextLayout = { ...layout, zIndex: topPinZIndexRef.current };
      setPinnedLayouts((prev) => ({ ...prev, [cardId]: nextLayout }));
      setMinimizedPinnedIds((prev) => {
        if (!prev[cardId]) return prev;
        const next = { ...prev };
        delete next[cardId];
        return next;
      });
      setPinInteraction({
        type: 'resize',
        cardId,
        direction,
        startX: e.clientX,
        startY: e.clientY,
        startLayout: nextLayout,
      });
    },
    []
  );

  // Compositor-only rAF drag (translate3d) & 8-way resize (translate3d + scale) with single state commit on mouseup
  useEffect(() => {
    if (!pinInteraction || typeof window === 'undefined') return;
    const cardEl = pinnedCardDomRefs.current[pinInteraction.cardId] ?? null;
    const prevBodyCursor = document.body.style.cursor;
    const dir = pinInteraction.direction ?? 'se';
    const cursorMap: Record<ResizeDirection, string> = {
      n: 'ns-resize',
      s: 'ns-resize',
      e: 'ew-resize',
      w: 'ew-resize',
      nw: 'nwse-resize',
      se: 'nwse-resize',
      ne: 'nesw-resize',
      sw: 'nesw-resize',
    };
    document.body.style.cursor = pinInteraction.type === 'drag' ? 'move' : cursorMap[dir];

    let rafId: number | null = null;
    let latestClientX = pinInteraction.startX;
    let latestClientY = pinInteraction.startY;
    let latestLayout: PinnedCardLayout = pinInteraction.startLayout;

    const applyPinFrame = () => {
      rafId = null;
      const dx = latestClientX - pinInteraction.startX;
      const dy = latestClientY - pinInteraction.startY;

      if (pinInteraction.type === 'drag') {
        const clamped = clampPinnedCardPosition(
          pinInteraction.startLayout.x + dx,
          pinInteraction.startLayout.y + dy,
          pinInteraction.startLayout.width,
          pinInteraction.startLayout.height,
          window.innerWidth,
          window.innerHeight
        );
        latestLayout = {
          ...pinInteraction.startLayout,
          x: clamped.x,
          y: clamped.y,
        };
        if (cardEl) {
          cardEl.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0)`;
        }
        return;
      }

      const resized = computeCornerResizedLayout(
        pinInteraction.startLayout,
        dir,
        dx,
        dy,
        window.innerWidth,
        window.innerHeight
      );
      latestLayout = resized;
      if (cardEl) {
        const scaleX =
          pinInteraction.startLayout.width > 0
            ? resized.width / pinInteraction.startLayout.width
            : 1;
        const scaleY =
          pinInteraction.startLayout.height > 0
            ? resized.height / pinInteraction.startLayout.height
            : 1;
        cardEl.style.transform = `translate3d(${resized.x}px, ${resized.y}px, 0) scale(${scaleX}, ${scaleY})`;
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      latestClientX = e.clientX;
      latestClientY = e.clientY;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(applyPinFrame);
      }
    };

    const handleMouseUp = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
        applyPinFrame();
      }
      if (cardEl) {
        cardEl.style.transform = `translate3d(${latestLayout.x}px, ${latestLayout.y}px, 0)`;
      }
      const committedLayout = latestLayout;
      setPinnedLayouts((prev) => ({
        ...prev,
        [pinInteraction.cardId]: committedLayout,
      }));
      setPinInteraction(null);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.body.style.cursor = prevBodyCursor;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [pinInteraction]);

  return {
    pinnedCards,
    minimizedPinnedIds,
    pinnedLayouts,
    pinInteraction,
    pinnedCardDomRefs,
    clampLayoutsForViewport,
    bringPinnedCardToFront,
    handlePinCard,
    handleUnpinCard,
    handleUnpinAll,
    handleToggleMinimizePin,
    startDragPin,
    startResizePin,
  };
}
