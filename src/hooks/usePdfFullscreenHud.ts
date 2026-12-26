import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { TopicSectionRecord } from '../utils/contentParser';
import {
  scoreFormulaCardSearch,
  tokenizeSearchQuery,
  type FormulaCardRecord,
} from '../utils/formulaSearch';
import {
  MIN_SEMANTIC_SIMILARITY,
  computeHybridCardScore,
  computeLexicalConfidence,
  shouldUseSemanticRanking,
  type getSearchDebugMode,
} from '../utils/semanticSearch';
import { clampHudHeightPx } from '../utils/storageSafety';
import { getDefaultPracticeCourse, type PracticeSubModule } from '../utils/practiceCatalog';
import type { TermConfig } from '../termConfig';
import { computeGridRowLayout } from '../components/TopicSectionAccordion';
import { useSemanticSearchState } from './useSemanticSearchState';

export interface IndexedCardEntry {
  card: FormulaCardRecord;
  searchIndex: string;
}

export interface UsePdfFullscreenHudOptions {
  activeTermConfig: TermConfig;
  activePracticeModule: PracticeSubModule | undefined;
  fmSections: ReadonlyArray<TopicSectionRecord>;
  thmSections: ReadonlyArray<TopicSectionRecord>;
  genSections: ReadonlyArray<TopicSectionRecord>;
  allSections: ReadonlyArray<TopicSectionRecord>;
  fmCardsWithIndex: ReadonlyArray<IndexedCardEntry>;
  thmCardsWithIndex: ReadonlyArray<IndexedCardEntry>;
  genCardsWithIndex: ReadonlyArray<IndexedCardEntry>;
  cardLayoutMetaById: ReadonlyMap<string, { lengthScore: number; isWide: boolean }>;
  searchDebugMode: ReturnType<typeof getSearchDebugMode>;
}

export function usePdfFullscreenHud({
  activeTermConfig,
  activePracticeModule,
  fmSections,
  thmSections,
  genSections,
  allSections,
  fmCardsWithIndex,
  thmCardsWithIndex,
  genCardsWithIndex,
  cardLayoutMetaById,
  searchDebugMode,
}: UsePdfFullscreenHudOptions) {
  const [isPdfFullscreen, setIsPdfFullscreen] = useState<boolean>(false);
  const isPdfFullscreenRef = useRef<boolean>(false);
  isPdfFullscreenRef.current = isPdfFullscreen;

  const [fsHudPointerTop, setFsHudPointerTop] = useState<boolean>(false);
  const [fsHudHovered, setFsHudHovered] = useState<boolean>(false);
  const [fsSearchFocused, setFsSearchFocused] = useState<boolean>(false);

  // Decoupled Fullscreen HUD state (never exits fullscreen or changes persisted.tab)
  const [hudQuery, setHudQuery] = useState<string>('');
  const deferredHudQuery = useDeferredValue(hudQuery);
  const [hudScope, setHudScope] = useState<'ALL' | 'FM' | 'THM'>('ALL');
  const [hudCourseScope, setHudCourseScope] = useState<'COURSE' | 'ALL'>('COURSE');
  const [hudRenderLimit, setHudRenderLimit] = useState<number>(12);
  const [hudHeightPx, setHudHeightPx] = useState<number>(() =>
    typeof window !== 'undefined'
      ? clampHudHeightPx(Math.max(460, Math.round(window.innerHeight * 0.52)), window.innerHeight)
      : 460
  );
  const [isResizingHud, setIsResizingHud] = useState<boolean>(false);
  const [peekTopicId, setPeekTopicId] = useState<string | null>(null);
  const [activeHudNavIndex, setActiveHudNavIndex] = useState<number>(-1);

  const fsSearchInputRef = useRef<HTMLInputElement | null>(null);
  const fsSearchHudRef = useRef<HTMLDivElement | null>(null);
  const hudHeightRef = useRef<number>(hudHeightPx);
  const fsTopicStripRef = useRef<HTMLDivElement | null>(null);
  const fsHudResultsRef = useRef<HTMLDivElement | null>(null);
  const fullscreenWrapperRef = useRef<HTMLDivElement | null>(null);

  const clampHudHeightForViewport = useCallback((vh: number) => {
    setHudHeightPx((prev) => {
      const clamped = clampHudHeightPx(prev, vh);
      hudHeightRef.current = clamped;
      return clamped;
    });
  }, []);

  const resetHudHeight = useCallback(() => {
    if (typeof window === 'undefined') return;
    const resetHeight = clampHudHeightPx(
      Math.max(460, Math.round(window.innerHeight * 0.52)),
      window.innerHeight
    );
    hudHeightRef.current = resetHeight;
    if (fsSearchHudRef.current) {
      fsSearchHudRef.current.style.height = `${resetHeight}px`;
    }
    setHudHeightPx(resetHeight);
  }, []);

  const retractHud = useCallback(() => {
    setIsResizingHud(false);
    setFsHudPointerTop(false);
    setFsHudHovered(false);
    setFsSearchFocused(false);
    fsSearchInputRef.current?.blur();
  }, []);

  const enterPdfFullscreen = useCallback(() => {
    setIsPdfFullscreen(true);
    try {
      fullscreenWrapperRef.current?.requestFullscreen?.().catch(() => {});
    } catch {
      // Ignore if native fullscreen is blocked by iframe policy
    }
  }, []);

  const exitPdfFullscreen = useCallback(() => {
    setIsPdfFullscreen(false);
    setIsResizingHud(false);
    setFsHudPointerTop(false);
    setFsHudHovered(false);
    setFsSearchFocused(false);
    try {
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // Ignore
    }
  }, []);

  // Handle dragging the bottom vertical edge of the Fullscreen HUD with rAF batching and single mouseup state commit
  useEffect(() => {
    if (!isResizingHud || typeof window === 'undefined') return;
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'ns-resize';
    document.body.style.userSelect = 'none';

    let rafId: number | null = null;
    let latestClientY: number | null = null;

    const applyHudHeightFrame = () => {
      rafId = null;
      if (latestClientY === null) return;
      const nextHeight = clampHudHeightPx(latestClientY, window.innerHeight);
      hudHeightRef.current = nextHeight;
      const hudEl = fsSearchHudRef.current;
      if (hudEl) {
        hudEl.style.height = `${nextHeight}px`;
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      latestClientY = e.clientY;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(applyHudHeightFrame);
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      const finalHeight =
        latestClientY !== null
          ? clampHudHeightPx(latestClientY, window.innerHeight)
          : hudHeightRef.current;
      hudHeightRef.current = finalHeight;
      setHudHeightPx(finalHeight);
      const neededCards = Math.max(12, Math.ceil(finalHeight / 95) * 3);
      setHudRenderLimit((prev) => (prev < neededCards ? neededCards : prev));
      setIsResizingHud(false);
      const withinHud = e.clientY <= finalHeight + 16;
      setFsHudHovered(withinHud);
      setFsHudPointerTop(withinHud);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizingHud]);

  // Sync native OS fullscreen exit (Escape key in native fullscreen) with isPdfFullscreen
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsPdfFullscreen(false);
        setFsHudPointerTop(false);
        setFsHudHovered(false);
        setFsSearchFocused(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Lock document.body overflow while in PDF fullscreen so only the single PDF scrollbar exists
  useEffect(() => {
    if (typeof document === 'undefined' || !isPdfFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isPdfFullscreen]);

  const hudTokens = useMemo(
    () => tokenizeSearchQuery(deferredHudQuery),
    [deferredHudQuery]
  );

  const hudCourseSections = useMemo(() => {
    const targetCourse = activePracticeModule?.course || getDefaultPracticeCourse(activeTermConfig);
    const base =
      hudScope === 'FM'
        ? [...fmSections, ...genSections]
        : hudScope === 'THM'
        ? thmSections
        : allSections;
    if (hudCourseScope === 'ALL') {
      return base;
    }
    const courseFiltered = base.filter((sec) => sec.course === targetCourse);
    // If the active practice module is Vector Calculus (m159-vector), order Vector Calculus topics first while keeping all M159 topics present
    if (activePracticeModule?.id === 'm159-vector') {
      const vecIds = new Set([
        'fm-m159-vec',
        'fm-m159-curves',
        'fm-m159-ops',
        'fm-m159-int',
        'fm-m159-thm',
        't-m1593',
      ]);
      const vecSecs = courseFiltered.filter((s) => vecIds.has(s.id));
      const otherSecs = courseFiltered.filter((s) => !vecIds.has(s.id));
      return [...vecSecs, ...otherSecs];
    }
    return courseFiltered;
  }, [activeTermConfig, activePracticeModule, hudScope, hudCourseScope, fmSections, thmSections, genSections, allSections]);

  const hudTotalCourseCardsCount = useMemo(
    () => hudCourseSections.reduce((acc, sec) => acc + sec.cards.length, 0),
    [hudCourseSections]
  );

  const peekedSection = useMemo(
    () => (peekTopicId ? allSections.find((sec) => sec.id === peekTopicId) || null : null),
    [peekTopicId, allSections]
  );

  const hudPool = useMemo(
    () =>
      hudScope === 'FM'
        ? [...fmCardsWithIndex, ...genCardsWithIndex]
        : hudScope === 'THM'
        ? thmCardsWithIndex
        : [...fmCardsWithIndex, ...thmCardsWithIndex, ...genCardsWithIndex],
    [hudScope, fmCardsWithIndex, thmCardsWithIndex, genCardsWithIndex]
  );

  const hudLexicalPass = useMemo(() => {
    if (hudTokens.length === 0) {
      return { lexByIndex: [] as number[], bestHudLexicalConfidence: 0 };
    }
    let bestHudRawLexicalScore = 0;
    const lexByIndex = new Array<number>(hudPool.length);
    for (let i = 0; i < hudPool.length; i++) {
      const { card, searchIndex } = hudPool[i];
      const lex = scoreFormulaCardSearch(card, hudTokens, deferredHudQuery, searchIndex);
      lexByIndex[i] = lex;
      if (lex > bestHudRawLexicalScore) {
        bestHudRawLexicalScore = lex;
      }
    }
    return {
      lexByIndex,
      bestHudLexicalConfidence: computeLexicalConfidence(bestHudRawLexicalScore, hudTokens),
    };
  }, [hudPool, hudTokens, deferredHudQuery]);

  const hudSemanticScores = useSemanticSearchState(
    deferredHudQuery,
    hudLexicalPass.bestHudLexicalConfidence,
    searchDebugMode
  );

  // Fullscreen Practice HUD in-place search & topic peek across ALL Formulas, Theorems, and GEN (no artificial slice truncation)
  const hudDisplayedCards = useMemo(() => {
    const sortCardsShortToLong = (cards: FormulaCardRecord[]) =>
      cards
        .map((card, order) => {
          const meta = cardLayoutMetaById.get(card.id) || {
            lengthScore: 100,
            isWide: false,
          };
          return { card, order, lengthScore: meta.lengthScore, isWide: meta.isWide };
        })
        .sort((a, b) => {
          const wideDiff = (a.isWide ? 1 : 0) - (b.isWide ? 1 : 0);
          if (wideDiff !== 0) return wideDiff;
          return a.lengthScore - b.lengthScore || a.order - b.order;
        })
        .map((item) => item.card);

    // If the user explicitly clicked [PEEK TOPIC] on a search result card or selected a topic pill, show that topic
    if (peekedSection) {
      return sortCardsShortToLong(peekedSection.cards);
    }

    // When a search query is entered, always search across all cards in the pool
    if (hudTokens.length > 0) {
      const targetCourse = activePracticeModule?.course || getDefaultPracticeCourse(activeTermConfig);
      const useHudSemantic = shouldUseSemanticRanking(
        hudLexicalPass.bestHudLexicalConfidence,
        hudSemanticScores,
        searchDebugMode
      );

      const scoredMatches: Array<{
        card: FormulaCardRecord;
        score: number;
        inTargetCourse: number;
        lengthScore: number;
        order: number;
      }> = [];
      for (let i = 0; i < hudPool.length; i++) {
        const { card, searchIndex } = hudPool[i];
        const score = computeHybridCardScore(
          card.id,
          hudLexicalPass.lexByIndex[i] ?? 0,
          hudSemanticScores,
          useHudSemantic,
          MIN_SEMANTIC_SIMILARITY,
          searchIndex,
          hudTokens
        );
        if (score > 0) {
          const meta = cardLayoutMetaById.get(card.id) || {
            lengthScore: 100,
            isWide: false,
          };
          scoredMatches.push({
            card,
            score,
            inTargetCourse: card.course === targetCourse ? 1 : 0,
            lengthScore: meta.lengthScore,
            order: i,
          });
        }
      }
      scoredMatches.sort(
        (a, b) =>
          b.score - a.score ||
          b.inTargetCourse - a.inTargetCourse ||
          a.lengthScore - b.lengthScore ||
          a.order - b.order
      );
      return scoredMatches.map((item) => item.card);
    }

    return hudCourseSections.flatMap((sec) => sortCardsShortToLong(sec.cards));
  }, [
    peekedSection,
    hudPool,
    hudLexicalPass,
    hudCourseSections,
    hudTokens,
    hudSemanticScores,
    searchDebugMode,
    activeTermConfig,
    activePracticeModule,
    cardLayoutMetaById,
  ]);

  // Reset windowed HUD render batch and scroll position when scope, topic, or search query changes
  useEffect(() => {
    setHudRenderLimit(12);
    if (fsHudResultsRef.current) {
      fsHudResultsRef.current.scrollTop = 0;
    }
  }, [hudQuery, hudScope, hudCourseScope, peekTopicId, activePracticeModule]);

  useEffect(() => {
    setActiveHudNavIndex(-1);
  }, [hudQuery, hudScope, hudCourseScope, peekTopicId, isPdfFullscreen]);

  const hudVisibleCards = useMemo(
    () => hudDisplayedCards.slice(0, hudRenderLimit),
    [hudDisplayedCards, hudRenderLimit]
  );

  const hudRowLayout = useMemo(
    () =>
      computeGridRowLayout(
        hudVisibleCards.map((card) => ({
          card,
          isWide: Boolean(cardLayoutMetaById.get(card.id)?.isWide),
        }))
      ),
    [hudVisibleCards, cardLayoutMetaById]
  );

  const fsHudOpen =
    isPdfFullscreen &&
    (fsHudPointerTop || fsHudHovered || fsSearchFocused || isResizingHud);

  return {
    isPdfFullscreen,
    isPdfFullscreenRef,
    fsHudPointerTop,
    setFsHudPointerTop,
    fsHudHovered,
    setFsHudHovered,
    fsSearchFocused,
    setFsSearchFocused,
    hudQuery,
    setHudQuery,
    deferredHudQuery,
    hudScope,
    setHudScope,
    hudCourseScope,
    setHudCourseScope,
    hudRenderLimit,
    setHudRenderLimit,
    hudHeightPx,
    setHudHeightPx,
    isResizingHud,
    setIsResizingHud,
    peekTopicId,
    setPeekTopicId,
    activeHudNavIndex,
    setActiveHudNavIndex,
    fsSearchInputRef,
    fsSearchHudRef,
    hudHeightRef,
    fsTopicStripRef,
    fsHudResultsRef,
    fullscreenWrapperRef,
    hudTokens,
    hudCourseSections,
    hudTotalCourseCardsCount,
    peekedSection,
    hudDisplayedCards,
    hudVisibleCards,
    hudRowLayout,
    fsHudOpen,
    clampHudHeightForViewport,
    resetHudHeight,
    retractHud,
    enterPdfFullscreen,
    exitPdfFullscreen,
  };
}
