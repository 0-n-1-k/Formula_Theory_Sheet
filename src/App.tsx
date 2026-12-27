/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import fmrootRawHtml from './content-fmroot.html?raw';
import thmrootRawHtml from './content-thmroot.html?raw';
import genRawHtml from './content-gen.html?raw';
import {
  parseTopicSections,
  type TopicSectionRecord,
} from './utils/contentParser';
import {
  ACTIVE_TERM_ID,
  ACTIVE_TERM_STORAGE_KEY,
  TERM_REGISTRY,
  buildEffectiveCoursePills,
  isSelectableTermId,
  resolveInitialTermId,
  syncDocumentMetaForTerm,
  type TermId,
} from './termConfig';
import {
  buildFormulaSearchIndex,
  matchesSearchTokens,
  matchesTheoremCategoryFilter,
  scoreFormulaCardSearch,
  type FormulaCardRecord,
  type TheoremCategoryFilter,
} from './utils/formulaSearch';
import {
  computeHybridCardScore,
  computeLexicalConfidence,
  getSearchDebugMode,
  MIN_SEMANTIC_SIMILARITY,
  shouldUseSemanticRanking,
} from './utils/semanticSearch';
import { prewarmCardsMathCache } from './utils/mathParser';
import {
  buildCardDeepLinkUrl,
  resolveCardDeepLink,
  type CardDeepLinkRef,
} from './utils/activeRecall';
import {
  resetToHomeFormulasState,
  copyTextToClipboard,
  resolveHashTarget,
  safeParseSectionGroup,
  type CourseCode,
  type HashTargetSectionRef,
  type TabMode,
} from './utils/storageSafety';
import {
  EMPTY_TERM_CORPUS,
  isLazyJsonTerm,
  loadTermCorpus,
  type LoadedTermCorpus,
} from './utils/courseCorpus';
import {
  getDefaultPracticeCourse,
  getPracticeCatalogForTerm,
  getPracticeCourseCodes,
  getPracticeModuleCountForTerm,
  getPracticeModulesForCourse,
} from './utils/practiceCatalog';
import { GlobalTooltip } from './components/GlobalTooltip';
import { TopicContextMenu } from './components/TopicContextMenu';
import { OnboardingTour } from './components/OnboardingTour';
import { OfflineIndicator } from './components/PWAControls';
import { ShortcutsModal } from './components/ShortcutsModal';
import { CardFocusModal } from './components/CardFocusModal';
import type { CardVariant } from './utils/theoremCardModel';
import { WorkspaceErrorBoundary } from './components/WorkspaceErrorBoundary';
import {
  computeCardLengthScore,
  shouldCardSpanFullWidth,
} from './components/FormulaCardView';
import {
  parseFreqScore,
  type VisibleSectionCardItem,
} from './components/TopicSectionAccordion';
import { CourseFilterBar } from './components/CourseFilterBar';
import { SearchBar } from './components/SearchBar';
import { AppSidebar } from './components/AppSidebar';
import { CommandDeck } from './components/CommandDeck';
import {
  FormulaWorkspace,
  type ComputedSectionDescriptor,
} from './components/FormulaWorkspace';
import { PracticeWorkspace } from './components/PracticeWorkspace';
import { StudyToolModal } from './components/StudyToolModal';
import { usePersistedAppState } from './hooks/usePersistedAppState';
import { useSemanticSearchState } from './hooks/useSemanticSearchState';
import { useSearchBar } from './hooks/useSearchBar';
import { useResponsiveChrome } from './hooks/useResponsiveChrome';
import { usePinnedCards } from './hooks/usePinnedCards';
import { usePdfFullscreenHud } from './hooks/usePdfFullscreenHud';
import { useFlashcardQueue } from './hooks/useFlashcardQueue';
import { useTopicContextMenu } from './hooks/useTopicContextMenu';
import { useOnboardingTour } from './hooks/useOnboardingTour';
import { useThemeMode } from './hooks/useThemeMode';

const DEFAULT_QUICK_SHORTCUTS = [
  'cif',
  'divergence theorem',
  'thevenin',
  'mvt',
  'shm',
  'leibnitz',
] as const;

export default function App() {
  const { themeMode, toggleThemeMode } = useThemeMode();
  const [activeTermId, setActiveTermId] = useState<TermId>(() => resolveInitialTermId());
  const activeTermConfig = TERM_REGISTRY[activeTermId];

  // Sync activeTermId when navigating browser history (?term=l1t2 <-> /)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const urlTerm = params.get('term')?.trim().toLowerCase();
        if (isSelectableTermId(urlTerm)) {
          setActiveTermId(urlTerm);
        } else {
          setActiveTermId(ACTIVE_TERM_ID);
        }
      } catch {
        // Ignore malformed search params
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Persist activeTermId so reloads return to the user's chosen semester
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(ACTIVE_TERM_STORAGE_KEY, activeTermId);
    } catch {
      // Ignore storage failures in private mode
    }
  }, [activeTermId]);

  // Terms that declare `corpus.kind === 'lazy-json'` (e.g. L1-T2) load per-course JSON on demand
  // and never parse the bundled L1-T1 HTML corpus.
  const lazyTerm = isLazyJsonTerm(activeTermConfig);
  const [lazyCorpusState, setLazyCorpusState] = useState<{
    termId: TermId | null;
    loading: boolean;
    corpus: LoadedTermCorpus;
  }>(() => ({
    termId: null,
    loading: lazyTerm,
    corpus: EMPTY_TERM_CORPUS,
  }));

  useEffect(() => {
    if (!lazyTerm) return;
    let cancelled = false;
    setLazyCorpusState((prev) =>
      prev.termId === activeTermId && !prev.loading
        ? prev
        : { termId: activeTermId, loading: true, corpus: EMPTY_TERM_CORPUS }
    );
    loadTermCorpus(activeTermConfig)
      .then((corpus) => {
        if (!cancelled) {
          setLazyCorpusState({ termId: activeTermId, loading: false, corpus });
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const reason = err instanceof Error ? err.message : String(err);
        setLazyCorpusState({
          termId: activeTermId,
          loading: false,
          corpus: { ...EMPTY_TERM_CORPUS, errors: [`Term data: ${reason}`] },
        });
      });
    return () => {
      cancelled = true;
    };
  }, [lazyTerm, activeTermId, activeTermConfig]);

  const lazyCorpusLoading =
    lazyTerm && (lazyCorpusState.loading || lazyCorpusState.termId !== activeTermId);
  const lazyCorpus =
    lazyTerm && lazyCorpusState.termId === activeTermId
      ? lazyCorpusState.corpus
      : EMPTY_TERM_CORPUS;

  const fmParseResult = useMemo(
    () =>
      lazyTerm
        ? { sections: [] as TopicSectionRecord[], error: undefined }
        : safeParseSectionGroup('Formulas (fmroot)', fmrootRawHtml, parseTopicSections),
    [lazyTerm]
  );
  const thmParseResult = useMemo(
    () =>
      lazyTerm
        ? { sections: [] as TopicSectionRecord[], error: undefined }
        : safeParseSectionGroup('Theorems (thmroot)', thmrootRawHtml, parseTopicSections),
    [lazyTerm]
  );
  // Shared General Math & Constants reference remains available across all terms unless overridden by term JSON.
  const genParseResult = useMemo(
    () => safeParseSectionGroup('General Math (gen)', genRawHtml, parseTopicSections),
    []
  );
  const fmSections = lazyTerm ? lazyCorpus.fm : fmParseResult.sections;
  const thmSections = lazyTerm ? lazyCorpus.thm : thmParseResult.sections;
  const genSections =
    lazyTerm && lazyCorpus.gen.length > 0 ? lazyCorpus.gen : genParseResult.sections;
  const parseErrors = useMemo(
    () =>
      [
        fmParseResult.error,
        thmParseResult.error,
        genParseResult.error,
        ...lazyCorpus.errors,
      ].filter((err): err is string => Boolean(err)),
    [fmParseResult.error, thmParseResult.error, genParseResult.error, lazyCorpus.errors]
  );
  const allSections = useMemo(
    () => [...fmSections, ...thmSections, ...genSections],
    [fmSections, thmSections, genSections]
  );
  const allKnownCardIds = useMemo(() => {
    const ids = new Set<string>();
    for (const sec of allSections) {
      for (const card of sec.cards) {
        ids.add(card.id);
      }
    }
    return ids;
  }, [allSections]);
  const cardById = useMemo(() => {
    const map = new Map<string, FormulaCardRecord>();
    for (const sec of allSections) {
      for (const card of sec.cards) {
        map.set(card.id, card);
      }
    }
    return map;
  }, [allSections]);
  const allCardDeepLinkRefs = useMemo<CardDeepLinkRef[]>(() => {
    const refs: CardDeepLinkRef[] = [];
    for (const sec of fmSections) {
      for (const card of sec.cards) {
        refs.push({ id: card.id, topicId: sec.id, course: sec.course, sourceTab: 'fm' });
      }
    }
    for (const sec of thmSections) {
      for (const card of sec.cards) {
        refs.push({ id: card.id, topicId: sec.id, course: sec.course, sourceTab: 'thm' });
      }
    }
    for (const sec of genSections) {
      for (const card of sec.cards) {
        refs.push({ id: card.id, topicId: sec.id, course: sec.course, sourceTab: 'gen' });
      }
    }
    return refs;
  }, [fmSections, thmSections, genSections]);
  const hashTargetSections = useMemo<HashTargetSectionRef[]>(() => {
    const refs: HashTargetSectionRef[] = [];
    for (const sec of fmSections) {
      refs.push({ id: sec.id, course: sec.course, sourceTab: 'fm' });
    }
    for (const sec of thmSections) {
      refs.push({ id: sec.id, course: sec.course, sourceTab: 'thm' });
    }
    for (const sec of genSections) {
      refs.push({ id: sec.id, course: sec.course, sourceTab: 'gen' });
    }
    return refs;
  }, [fmSections, thmSections, genSections]);

  // Auto-detect course pills: combine activeTermConfig.courses with any data-c codes found in fmSections/thmSections
  const courseOptions = useMemo(() => {
    const discovered = new Set<string>();
    for (const sec of [...fmSections, ...thmSections]) {
      if (sec.course) discovered.add(sec.course);
    }
    return buildEffectiveCoursePills(activeTermConfig, discovered);
  }, [activeTermConfig, fmSections, thmSections]);

  const allowedCourseCodes = useMemo(
    () => courseOptions.map((c) => c.code),
    [courseOptions]
  );

  // Auto-generate sidebar navigation groups (navF and navT) directly from parsed sections
  const navContent = useMemo(() => {
    const orderedCourses = courseOptions.filter((c) => c.code !== 'ALL');
    const buildGroups = (sections: ReadonlyArray<TopicSectionRecord>) =>
      orderedCourses
        .map((courseCfg) => {
          const matching = sections.filter((sec) => sec.course === courseCfg.code);
          return {
            course: courseCfg.code,
            badgeText: courseCfg.badge,
            links: matching.map((sec) => ({
              href: `#${sec.id}`,
              targetId: sec.id,
              label: sec.title,
              totalCards: sec.cards.length,
              cardIds: sec.cards.map((c) => c.id),
            })),
          };
        })
        .filter((g) => g.links.length > 0);

    return {
      navF: buildGroups([...fmSections, ...genSections]),
      navT: buildGroups([...thmSections, ...genSections]),
    };
  }, [courseOptions, fmSections, thmSections, genSections]);

  // Pre-index all formula, theorem, and GEN cards once per session
  const fmCardsWithIndex = useMemo(
    () =>
      fmSections.flatMap((s) =>
        s.cards.map((card) => ({
          card,
          searchIndex: buildFormulaSearchIndex(card),
        }))
      ),
    [fmSections]
  );

  const thmCardsWithIndex = useMemo(
    () =>
      thmSections.flatMap((s) =>
        s.cards.map((card) => ({
          card,
          searchIndex: buildFormulaSearchIndex(card),
        }))
      ),
    [thmSections]
  );

  const genCardsWithIndex = useMemo(
    () =>
      genSections.flatMap((s) =>
        s.cards.map((card) => ({
          card,
          searchIndex: buildFormulaSearchIndex(card),
        }))
      ),
    [genSections]
  );

  const searchIndexById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of fmCardsWithIndex) {
      map.set(item.card.id, item.searchIndex);
    }
    for (const item of thmCardsWithIndex) {
      map.set(item.card.id, item.searchIndex);
    }
    for (const item of genCardsWithIndex) {
      map.set(item.card.id, item.searchIndex);
    }
    return map;
  }, [fmCardsWithIndex, thmCardsWithIndex, genCardsWithIndex]);

  // Pre-warm KaTeX cache across all cards in non-blocking idle slices so opening any topic is instantaneous
  useEffect(() => {
    const allCards = [
      ...fmCardsWithIndex.map((x) => x.card),
      ...thmCardsWithIndex.map((x) => x.card),
      ...genCardsWithIndex.map((x) => x.card),
    ];
    return prewarmCardsMathCache(allCards);
  }, [fmCardsWithIndex, thmCardsWithIndex, genCardsWithIndex]);

  // Pre-compute visual length score and full-width (`isWide`) flag once per card ID
  const cardLayoutMetaById = useMemo(() => {
    const map = new Map<string, { lengthScore: number; isWide: boolean }>();
    for (const item of [...fmCardsWithIndex, ...thmCardsWithIndex, ...genCardsWithIndex]) {
      map.set(item.card.id, {
        lengthScore: computeCardLengthScore(item.card),
        isWide: shouldCardSpanFullWidth(item.card),
      });
    }
    return map;
  }, [fmCardsWithIndex, thmCardsWithIndex, genCardsWithIndex]);

  // Pre-compute set of High-Yield (Freq: 5/5) topic section IDs
  const highYieldTopicIds = useMemo(() => {
    const set = new Set<string>();
    for (const sec of allSections) {
      if (parseFreqScore(sec.freqBadge) === 5) {
        set.add(sec.id);
      }
    }
    return set;
  }, [allSections]);

  const sectionById = useMemo(() => {
    const map = new Map<string, TopicSectionRecord>();
    for (const sec of allSections) {
      map.set(sec.id, sec);
    }
    return map;
  }, [allSections]);

  const courseBadgeByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of courseOptions) {
      map.set(c.code, c.badge);
    }
    return map;
  }, [courseOptions]);

  const topicTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const sec of allSections) {
      map.set(sec.id, sec.title);
    }
    return map;
  }, [allSections]);

  const [toastMsg, setToastMsg] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);
  const printTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (printTimerRef.current !== null) window.clearTimeout(printTimerRef.current);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg('');
    }, 2200);
  }, []);

  const {
    persisted,
    setPersisted,
    recordSearchHistory,
    handleClearAllHistory,
    handleDeleteHistoryItem,
    handleStatusChange,
    handleToggleGoal,
    handleToggleStar,
    handleToggleLearned,
    handleSaveNote,
    handleToggleSelfTest,
    handleToggleHideDetails,
    handleToggleSingleCol,
    resetProgress,
    applyImportedJson,
  } = usePersistedAppState({
    termConfig: activeTermConfig,
    allowedCourseCodes,
    showToast,
  });

  const {
    searchInput,
    setSearchInput,
    deferredQuery,
    deferredTokens,
    searchFocused,
    setSearchFocused,
    searchToggledTopics,
    setSearchToggledTopics,
    searchInputRef,
    hasQuery,
    showSearchDropdown,
  } = useSearchBar();

  const searchDebugMode = useMemo(() => getSearchDebugMode(), []);

  const [thmFilter, setThmFilter] = useState<TheoremCategoryFilter>('all');
  const [toolsOpen, setToolsOpen] = useState<boolean>(false);
  const [termMenuOpen, setTermMenuOpen] = useState<boolean>(false);
  const [phoneTermOpen, setPhoneTermOpen] = useState<boolean>(false);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [deepLinkFlashCardId, setDeepLinkFlashCardId] = useState<string>('');
  const [activeNavCardId, setActiveNavCardId] = useState<string>('');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [bentoOpen, setBentoOpen] = useState<boolean>(true);
  const [highYieldOnly, setHighYieldOnly] = useState<boolean>(false);
  const selectedTopicTimerRef = useRef<number | null>(null);
  const deepLinkFlashTimerRef = useRef<number | null>(null);
  const [selectedPracticeModuleId, setSelectedPracticeModuleId] = useState<string>(
    () =>
      getPracticeModulesForCourse(
        getDefaultPracticeCourse(activeTermConfig),
        activeTermConfig
      )[0]?.id ?? ''
  );
  const [resetNonce, setResetNonce] = useState<number>(0);
  const [focusedCardSession, setFocusedCardSession] = useState<{
    cardId: string;
    topicTitle: string;
    cards: ReadonlyArray<FormulaCardRecord>;
    cardVariant?: CardVariant;
  } | null>(null);

  const handleOpenFocusCard = useCallback(
    (
      card: FormulaCardRecord,
      topicTitle: string,
      topicCards: ReadonlyArray<FormulaCardRecord>,
      cardVariant?: CardVariant
    ) => {
      setFocusedCardSession({
        cardId: card.id,
        topicTitle,
        cards: topicCards.length > 0 ? topicCards : [card],
        cardVariant,
      });
    },
    []
  );

  const handleCloseFocusCard = useCallback(() => {
    setFocusedCardSession(null);
  }, []);

  const focusedCardResolved = useMemo(() => {
    if (!focusedCardSession) return null;
    const idx = focusedCardSession.cards.findIndex(
      (c) => c.id === focusedCardSession.cardId
    );
    const safeIdx = idx >= 0 ? idx : 0;
    const card = focusedCardSession.cards[safeIdx] ?? null;
    if (!card) return null;
    return {
      card,
      cardIndex: safeIdx,
      totalInTopic: focusedCardSession.cards.length,
      topicTitle: focusedCardSession.topicTitle,
      cardVariant: focusedCardSession.cardVariant,
    };
  }, [focusedCardSession]);

  const handleStepFocusCard = useCallback((delta: -1 | 1) => {
    setFocusedCardSession((prev) => {
      if (!prev || prev.cards.length <= 1) return prev;
      const idx = prev.cards.findIndex((c) => c.id === prev.cardId);
      const nextIdx = (idx >= 0 ? idx : 0) + delta;
      if (nextIdx < 0 || nextIdx >= prev.cards.length) return prev;
      return { ...prev, cardId: prev.cards[nextIdx].id };
    });
  }, []);

  // Close focus modal when switching tabs or terms
  useEffect(() => {
    setFocusedCardSession(null);
  }, [persisted.tab, activeTermId]);

  const [openTopics, setOpenTopics] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const sec of [...fmSections, ...thmSections, ...genSections]) {
      initial[sec.id] = sec.course === 'GEN' ? false : sec.isOpenByDefault;
    }
    return initial;
  });

  // Seed default open state whenever a newly selected or lazy-loaded term delivers sections.
  useEffect(() => {
    setOpenTopics((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const sec of [...fmSections, ...thmSections, ...genSections]) {
        if (!(sec.id in next)) {
          next[sec.id] = sec.course === 'GEN' ? false : sec.isOpenByDefault;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [fmSections, thmSections, genSections]);

  const toolsWrapRef = useRef<HTMLDivElement | null>(null);
  const termSwitcherWrapRef = useRef<HTMLDivElement | null>(null);

  const isGenSelected = persisted.course === 'GEN';
  const activeCourseOption = useMemo(
    () => courseOptions.find((c) => c.code === persisted.course),
    [courseOptions, persisted.course]
  );
  const activeCourseBadge = activeCourseOption?.badge || persisted.course;

  const termPracticeCatalog = useMemo(
    () => getPracticeCatalogForTerm(activeTermConfig),
    [activeTermConfig]
  );

  const termPracticeModuleCount = useMemo(
    () => getPracticeModuleCountForTerm(activeTermConfig),
    [activeTermConfig]
  );

  const activeQuickShortcuts = activeTermConfig.quickShortcuts ?? DEFAULT_QUICK_SHORTCUTS;

  const practiceCourse = useMemo<Exclude<CourseCode, 'ALL' | 'GEN'>>(() => {
    const termPracticeCodes = getPracticeCourseCodes(activeTermConfig);
    if (termPracticeCodes.length === 0) return '';
    if (
      persisted.course !== 'ALL' &&
      persisted.course !== 'GEN' &&
      termPracticeCodes.includes(persisted.course)
    ) {
      return persisted.course;
    }
    const selectedMod = termPracticeCatalog
      .flatMap((g) => g.modules)
      .find((m) => m.id === selectedPracticeModuleId);
    return selectedMod?.course ?? getDefaultPracticeCourse(activeTermConfig);
  }, [activeTermConfig, termPracticeCatalog, persisted.course, selectedPracticeModuleId]);

  const practiceModules = useMemo(
    () =>
      practiceCourse
        ? getPracticeModulesForCourse(practiceCourse, activeTermConfig)
        : [],
    [practiceCourse, activeTermConfig]
  );

  const activePracticeModule = useMemo(
    () =>
      practiceModules.find((m) => m.id === selectedPracticeModuleId) ||
      practiceModules[0],
    [practiceModules, selectedPracticeModuleId]
  );

  useEffect(() => {
    document.body.dataset.course =
      persisted.tab === 'prac' && practiceCourse ? practiceCourse : persisted.course;
  }, [persisted.tab, persisted.course, practiceCourse]);

  useEffect(() => {
    if (practiceModules.length === 0) {
      if (selectedPracticeModuleId !== '') {
        setSelectedPracticeModuleId('');
      }
      return;
    }
    if (!practiceModules.some((m) => m.id === selectedPracticeModuleId)) {
      setSelectedPracticeModuleId(practiceModules[0].id);
    }
  }, [practiceModules, selectedPracticeModuleId]);

  const handleSelectPracticeCourse = useCallback(
    (course: Exclude<CourseCode, 'ALL' | 'GEN'>) => {
      if (!allowedCourseCodes.includes(course)) return;
      setPersisted((prev) => ({ ...prev, course }));
      const nextModules = getPracticeModulesForCourse(course, activeTermConfig);
      if (nextModules.length > 0) {
        setSelectedPracticeModuleId(nextModules[0].id);
      }
    },
    [allowedCourseCodes, activeTermConfig, setPersisted]
  );

  const handleSelectPracticeModule = useCallback(
    (modId: string) => {
      const targetMod = termPracticeCatalog
        .flatMap((g) => g.modules)
        .find((m) => m.id === modId);
      if (!targetMod) return;
      setSelectedPracticeModuleId(modId);
      if (allowedCourseCodes.includes(targetMod.course)) {
        setPersisted((prev) =>
          prev.course === targetMod.course ? prev : { ...prev, course: targetMod.course }
        );
      }
    },
    [termPracticeCatalog, allowedCourseCodes, setPersisted]
  );

  const {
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
    hudScope,
    setHudScope,
    hudCourseScope,
    setHudCourseScope,
    setHudRenderLimit,
    hudHeightPx,
    isResizingHud,
    setIsResizingHud,
    peekTopicId,
    setPeekTopicId,
    activeHudNavIndex,
    setActiveHudNavIndex,
    fsSearchInputRef,
    fsSearchHudRef,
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
  } = usePdfFullscreenHud({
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
  });

  const {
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
  } = usePinnedCards({
    cardLayoutMetaById,
    onAfterPin: retractHud,
  });

  const handleViewportResize = useCallback(
    (vw: number, vh: number) => {
      clampLayoutsForViewport(vw, vh);
      clampHudHeightForViewport(vh);
    },
    [clampLayoutsForViewport, clampHudHeightForViewport]
  );

  const {
    sidebarOpen,
    setSidebarOpen,
    toggleNavDrawer,
    showTopBtn,
    indexDetached,
    topChromeRef,
    fmbarRef,
  } = useResponsiveChrome({
    goalOpen: persisted.goalOpen,
    tab: persisted.tab,
    onViewportResize: handleViewportResize,
  });

  const { tourOpen, setTourOpen, handleTourStepEnter } = useOnboardingTour({
    isPdfFullscreenRef,
    tab: persisted.tab,
    course: persisted.course,
    isGenSelected,
    fmSections,
    thmSections,
    setBentoOpen,
    setPersisted,
    setOpenTopics,
  });

  // Briefly highlight a jumped-to topic and clear it automatically so it never stays stuck
  const pulseSelectedTopic = useCallback((topicId: string) => {
    if (selectedTopicTimerRef.current !== null) {
      window.clearTimeout(selectedTopicTimerRef.current);
      selectedTopicTimerRef.current = null;
    }
    setSelectedTopicId(topicId);
    if (topicId && typeof window !== 'undefined') {
      selectedTopicTimerRef.current = window.setTimeout(() => {
        setSelectedTopicId((current) => (current === topicId ? '' : current));
        selectedTopicTimerRef.current = null;
      }, 1800);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (selectedTopicTimerRef.current !== null) {
        window.clearTimeout(selectedTopicTimerRef.current);
      }
      if (deepLinkFlashTimerRef.current !== null) {
        window.clearTimeout(deepLinkFlashTimerRef.current);
      }
    };
  }, []);

  // Resolve ?card=<id> direct deep-links on load and browser history navigation
  useEffect(() => {
    if (typeof window === 'undefined' || lazyCorpusLoading) return;
    const applyCardDeepLink = () => {
      const resolved = resolveCardDeepLink(window.location.search, allCardDeepLinkRefs);
      if (!resolved) return;
      if (!resolved.found) {
        showToast(`CARD NOT FOUND: ${resolved.rawId}`);
        return;
      }

      setPersisted((prev) => {
        const nextTab: TabMode =
          resolved.sourceTab === 'gen'
            ? prev.tab === 'prac'
              ? 'fm'
              : prev.tab
            : resolved.sourceTab;
        const nextCourse: CourseCode =
          resolved.sourceTab === 'gen'
            ? 'GEN'
            : prev.course === 'ALL' || prev.course === resolved.course
            ? prev.course
            : (resolved.course as CourseCode);
        return {
          ...prev,
          tab: nextTab,
          course: nextCourse,
          status: 'all',
        };
      });
      setHighYieldOnly(false);
      setThmFilter('all');
      setSearchInput('');
      setBentoOpen(false);
      setOpenTopics((prev) => ({ ...prev, [resolved.topicId]: true }));
      pulseSelectedTopic(resolved.topicId);

      if (deepLinkFlashTimerRef.current !== null) {
        window.clearTimeout(deepLinkFlashTimerRef.current);
      }
      setDeepLinkFlashCardId(resolved.id);
      deepLinkFlashTimerRef.current = window.setTimeout(() => {
        setDeepLinkFlashCardId((cur) => (cur === resolved.id ? '' : cur));
        deepLinkFlashTimerRef.current = null;
      }, 5000);

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const cardEl = document.querySelector<HTMLElement>(
            `.fmi[data-k="${CSS.escape(resolved.id)}"]`
          );
          if (cardEl) {
            cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            const topicEl = document.getElementById(resolved.topicId);
            topicEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      });
    };

    applyCardDeepLink();
    window.addEventListener('popstate', applyCardDeepLink);
    return () => window.removeEventListener('popstate', applyCardDeepLink);
  }, [allCardDeepLinkRefs, lazyCorpusLoading, pulseSelectedTopic, setPersisted, setSearchInput, showToast]);

  // Resolve initial and subsequent #hash topic URLs cleanly
  useEffect(() => {
    if (typeof window === 'undefined' || lazyCorpusLoading) return;
    const applyHashNavigation = () => {
      const resolved = resolveHashTarget(window.location.hash, hashTargetSections);
      if (!resolved) return;

      if (!resolved.found) {
        showToast('TOPIC NOT FOUND');
        if (window.history?.replaceState) {
          window.history.replaceState(
            null,
            '',
            window.location.pathname + window.location.search
          );
        }
        return;
      }

      setPersisted((prev) => {
        const nextTab: TabMode =
          resolved.sourceTab === 'gen'
            ? prev.tab === 'prac'
              ? 'fm'
              : prev.tab
            : resolved.sourceTab;
        const nextCourse =
          resolved.sourceTab === 'gen'
            ? 'GEN'
            : prev.course === 'ALL' || prev.course === resolved.course
            ? prev.course
            : resolved.course;
        if (prev.tab === nextTab && prev.course === nextCourse && prev.status === 'all') {
          return prev;
        }
        return {
          ...prev,
          tab: nextTab,
          course: nextCourse,
          status: 'all',
        };
      });
      setHighYieldOnly(false);
      pulseSelectedTopic(resolved.id);
      setOpenTopics((prev) => ({ ...prev, [resolved.id]: true }));
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const el = document.getElementById(resolved.id);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      });
    };

    applyHashNavigation();
    window.addEventListener('hashchange', applyHashNavigation);
    return () => window.removeEventListener('hashchange', applyHashNavigation);
  }, [hashTargetSections, lazyCorpusLoading, pulseSelectedTopic, setPersisted, showToast]);

  useEffect(() => {
    syncDocumentMetaForTerm(activeTermConfig);
  }, [activeTermConfig]);

  // Per-course breakdown for the Bento Overview Command Deck (including ALL & GEN MATH)
  const courseMasteryBreakdown = useMemo(() => {
    const allCourseCards = [...fmCardsWithIndex, ...thmCardsWithIndex].map((x) => x.card);
    return courseOptions.map((c) => {
      if (c.code === 'ALL') {
        const total = allCourseCards.length;
        let learned = 0;
        for (const card of allCourseCards) {
          if (persisted.learned[card.id]) learned++;
        }
        const pct = total > 0 ? Math.round((learned / total) * 100) : 0;
        return {
          code: c.code,
          badge: c.badge,
          displayLabel: 'ALL',
          statLabel: `${pct}%`,
          title: `Show all courses · ${learned}/${total} done`,
          total,
          learned,
          pct,
          isReference: false,
        };
      }
      if (c.code === 'GEN') {
        const total = genCardsWithIndex.length;
        return {
          code: c.code,
          badge: c.badge,
          displayLabel: 'GEN MATH',
          statLabel: `${total} REF`,
          title: `Open general math reference (${total} cards)`,
          total,
          learned: total,
          pct: 100,
          isReference: true,
        };
      }
      const cards = allCourseCards.filter((card) => card.course === c.code);
      const total = cards.length;
      if (total === 0 && lazyTerm && !lazyCorpusLoading) {
        return {
          code: c.code,
          badge: c.badge,
          displayLabel: c.code,
          statLabel: 'SOON',
          title: `${c.badge} (${c.label}) — course sheet coming soon`,
          total: 0,
          learned: 0,
          pct: 0,
          isReference: false,
        };
      }
      let learned = 0;
      for (const card of cards) {
        if (persisted.learned[card.id]) learned++;
      }
      const pct = total > 0 ? Math.round((learned / total) * 100) : 0;
      return {
        code: c.code,
        badge: c.badge,
        displayLabel: c.code,
        statLabel: `${pct}%`,
        title: `Focus on ${c.badge} · ${learned}/${total} done`,
        total,
        learned,
        pct,
        isReference: false,
      };
    });
  }, [courseOptions, fmCardsWithIndex, thmCardsWithIndex, genCardsWithIndex, persisted.learned, lazyTerm, lazyCorpusLoading]);

  const activeIndexedPool = useMemo(() => {
    if (isGenSelected) return genCardsWithIndex;
    if (persisted.tab === 'fm') return fmCardsWithIndex;
    if (persisted.tab === 'thm') return thmCardsWithIndex;
    return [...fmCardsWithIndex, ...thmCardsWithIndex];
  }, [isGenSelected, persisted.tab, fmCardsWithIndex, thmCardsWithIndex, genCardsWithIndex]);

  const bestTabLexicalConfidence = useMemo(() => {
    if (deferredTokens.length === 0) return 0;
    const isThmTab = persisted.tab === 'thm' && !isGenSelected;
    const combinedPool =
      !isGenSelected && persisted.course === 'ALL'
        ? [...activeIndexedPool, ...genCardsWithIndex]
        : activeIndexedPool;
    let bestRawScore = 0;
    for (const { card, searchIndex } of combinedPool) {
      const courseMatch =
        persisted.course === 'ALL' || card.course === persisted.course;
      const thmMatch =
        isThmTab && (card.course !== 'GEN' || thmFilter !== 'all')
          ? matchesTheoremCategoryFilter(card.badge, thmFilter)
          : true;
      if (!courseMatch || !thmMatch) continue;
      if (highYieldOnly && !highYieldTopicIds.has(card.topicId)) continue;
      const isLearned = Boolean(persisted.learned[card.id]);
      const isStarred = Boolean(persisted.starred[card.id]);
      const statusMatch =
        persisted.status === 'all'
          ? true
          : persisted.status === 'starred'
          ? isStarred
          : card.course !== 'GEN' && !isLearned;
      if (!statusMatch) continue;
      const lexScore = scoreFormulaCardSearch(
        card,
        deferredTokens,
        deferredQuery,
        searchIndex
      );
      if (lexScore > bestRawScore) {
        bestRawScore = lexScore;
      }
    }
    return computeLexicalConfidence(bestRawScore, deferredTokens);
  }, [
    deferredTokens,
    deferredQuery,
    persisted.tab,
    persisted.course,
    persisted.status,
    persisted.learned,
    persisted.starred,
    isGenSelected,
    thmFilter,
    highYieldOnly,
    highYieldTopicIds,
    activeIndexedPool,
    genCardsWithIndex,
  ]);

  // Precomputed card-embeddings.json covers L1-T1 only; disable semantic lookup on lazy JSON terms.
  const semanticScores = useSemanticSearchState(
    lazyTerm ? '' : deferredQuery,
    bestTabLexicalConfidence,
    searchDebugMode
  );

  const useTabSemantic = useMemo(
    () =>
      deferredTokens.length > 0 &&
      shouldUseSemanticRanking(
        bestTabLexicalConfidence,
        semanticScores,
        searchDebugMode
      ),
    [deferredTokens.length, bestTabLexicalConfidence, semanticScores, searchDebugMode]
  );

  const filterSummary = useMemo(() => {
    const isThmTab = persisted.tab === 'thm' && !isGenSelected;
    let totalCardsInScope = 0;
    let visibleCards = 0;
    let highYieldCountInScope = 0;
    let cramSprintRemainingCount = 0;
    let starredCountInScope = 0;
    const visibleIds: string[] = [];

    for (const { card, searchIndex } of activeIndexedPool) {
      const courseMatch = persisted.course === 'ALL' || card.course === persisted.course;
      const thmMatch = isThmTab ? matchesTheoremCategoryFilter(card.badge, thmFilter) : true;
      if (!courseMatch || !thmMatch) continue;

      const isHighYield = highYieldTopicIds.has(card.topicId);
      const isLearned = Boolean(persisted.learned[card.id]);
      const isStarred = Boolean(persisted.starred[card.id]);
      if (isHighYield) {
        highYieldCountInScope++;
        if (card.course !== 'GEN' && !isLearned) {
          cramSprintRemainingCount++;
        }
      }
      if (isStarred) starredCountInScope++;

      if (highYieldOnly && !isHighYield) continue;

      totalCardsInScope++;
      const statusMatch =
        persisted.status === 'all'
          ? true
          : persisted.status === 'starred'
          ? isStarred
          : card.course !== 'GEN' && !isLearned;

      const queryMatch =
        deferredTokens.length === 0
          ? true
          : computeHybridCardScore(
              card.id,
              scoreFormulaCardSearch(card, deferredTokens, deferredQuery, searchIndex),
              semanticScores,
              useTabSemantic,
              MIN_SEMANTIC_SIMILARITY,
              searchIndex,
              deferredTokens
            ) > 0;

      if (statusMatch && queryMatch) {
        visibleCards++;
        visibleIds.push(card.id);
      }
    }

    return {
      totalCardsInScope,
      visibleCards,
      visibleIds,
      highYieldCountInScope,
      cramSprintRemainingCount,
      starredCountInScope,
    };
  }, [
    activeIndexedPool,
    persisted.course,
    persisted.status,
    persisted.learned,
    persisted.starred,
    persisted.tab,
    isGenSelected,
    thmFilter,
    deferredTokens,
    deferredQuery,
    useTabSemantic,
    semanticScores,
    highYieldOnly,
    highYieldTopicIds,
  ]);

  const genMatchedCardsCount = useMemo(() => {
    if (
      isGenSelected ||
      persisted.course !== 'ALL' ||
      (deferredTokens.length === 0 && persisted.status !== 'starred')
    ) {
      return 0;
    }
    let count = 0;
    for (const { card, searchIndex } of genCardsWithIndex) {
      const isStarred = Boolean(persisted.starred[card.id]);
      const statusMatch =
        persisted.status === 'all'
          ? true
          : persisted.status === 'starred'
          ? isStarred
          : false;
      const queryMatch =
        deferredTokens.length === 0
          ? true
          : computeHybridCardScore(
              card.id,
              scoreFormulaCardSearch(card, deferredTokens, deferredQuery, searchIndex),
              semanticScores,
              useTabSemantic,
              MIN_SEMANTIC_SIMILARITY,
              searchIndex,
              deferredTokens
            ) > 0;
      if (statusMatch && queryMatch) {
        count++;
      }
    }
    return count;
  }, [
    isGenSelected,
    persisted.course,
    persisted.status,
    persisted.starred,
    deferredTokens,
    deferredQuery,
    useTabSemantic,
    semanticScores,
    genCardsWithIndex,
  ]);

  // Debounced search history recording (1200ms) when query >= 2 chars and matches > 0 cards
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed.length < 2 || (filterSummary.visibleCards === 0 && genMatchedCardsCount === 0)) return;
    const timer = window.setTimeout(() => {
      recordSearchHistory(trimmed);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [searchInput, filterSummary.visibleCards, genMatchedCardsCount, recordSearchHistory]);

  // Mastery progress calculation across active course scope (GEN excluded from total mastery)
  const masteryStats = useMemo(() => {
    const allCourseCards = [...fmCardsWithIndex, ...thmCardsWithIndex].map(
      (x) => x.card
    );
    const inScope =
      persisted.course === 'ALL' || persisted.course === 'GEN'
        ? allCourseCards
        : allCourseCards.filter((c) => c.course === persisted.course);
    const totalCount = inScope.length;
    let learnedCount = 0;
    for (const c of inScope) {
      if (persisted.learned[c.id]) learnedCount++;
    }
    const pct = totalCount > 0 ? Math.round((learnedCount / totalCount) * 100) : 0;
    return { learnedCount, totalCount, pct };
  }, [
    fmCardsWithIndex,
    thmCardsWithIndex,
    persisted.course,
    persisted.learned,
  ]);

  const {
    modalOpen,
    setModalOpen,
    modalMode,
    activeFlashcard,
    flashcardQueue,
    flashcardRevealed,
    setFlashcardRevealed,
    flashcardTopicScope,
    importJsonText,
    setImportJsonText,
    pickRandomFlashcard,
    startTopicQuiz,
    openBackupModal,
    handleGradeFlashcard,
    handleSkipFlashcard,
  } = useFlashcardQueue({
    visibleIds: filterSummary.visibleIds,
    activeIndexedPool,
    cardById,
    setPersisted,
    setToolsOpen,
    setSidebarOpen,
    showToast,
  });

  const {
    topicContextMenu,
    printOnlyTopicId,
    handleOpenTopicContextMenu,
    handleCloseTopicContextMenu,
    handleTopicMarkAllLearned,
    handleTopicMarkAllUnlearned,
    handleTopicStarAll,
    handleTopicUnstarAll,
    handleTopicQuiz,
    handleTopicFocusOnly,
    handleTopicCopyLink,
    handleTopicCopyAllFormulas,
    handleTopicPrint,
  } = useTopicContextMenu({
    courseBadgeByCode,
    isGenSelected,
    tab: persisted.tab,
    fmSections,
    thmSections,
    genSections,
    hasActiveSearch: deferredTokens.length > 0,
    setPersisted,
    setToolsOpen,
    setTermMenuOpen,
    setSidebarOpen,
    setOpenTopics,
    setSearchToggledTopics,
    pulseSelectedTopic,
    startTopicQuiz,
    showToast,
  });

  // Lock background page scroll while modal dialog or shortcuts overlay is open
  useEffect(() => {
    if (typeof document === 'undefined' || (!modalOpen && !shortcutsOpen)) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [modalOpen, shortcutsOpen]);

  // Global keyboard shortcuts (F5, ?, /, Ctrl+K, Escape) and outside-click dismissal for header menus
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Tour, topic context menu and study modals own their keys; do not run global shortcuts under them.
      const overlayActive = tourOpen || Boolean(topicContextMenu) || modalOpen;
      if (overlayActive) {
        if (e.key === 'Escape' && modalOpen && !tourOpen && !topicContextMenu) {
          setModalOpen(false);
        }
        return;
      }

      if (e.key === 'F5' && (isPdfFullscreen || persisted.tab === 'prac')) {
        e.preventDefault();
        e.stopPropagation();
        if (isPdfFullscreen) {
          exitPdfFullscreen();
        } else {
          enterPdfFullscreen();
        }
        return;
      }

      const activeTag = document.activeElement?.tagName || '';
      const isInputFocused =
        activeTag === 'INPUT' ||
        activeTag === 'TEXTAREA' ||
        (document.activeElement as HTMLElement | null)?.isContentEditable;

      if (
        e.key === '?' &&
        !isInputFocused &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (
        (e.key === '/' && !isInputFocused) ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')
      ) {
        e.preventDefault();
        setShortcutsOpen(false);
        if (isPdfFullscreen) {
          setFsHudPointerTop(true);
          window.requestAnimationFrame(() => {
            fsSearchInputRef.current?.focus();
            fsSearchInputRef.current?.select();
          });
        } else {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }
      } else if (e.key === 'Escape') {
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (isPdfFullscreen) {
          const hudCurrentlyOpen = fsHudPointerTop || fsHudHovered || fsSearchFocused;
          if (hudCurrentlyOpen) {
            retractHud();
          } else {
            exitPdfFullscreen();
          }
          return;
        }
        if (document.activeElement === searchInputRef.current && searchInput) {
          setSearchInput('');
        }
        setSearchFocused(false);
        setToolsOpen(false);
        setTermMenuOpen(false);
        setModalOpen(false);
        setActiveNavCardId('');
        if (typeof window !== 'undefined' && window.innerWidth <= 1024) {
          setSidebarOpen(false);
        }
      }
    };

    const handleDocumentClick = (e: MouseEvent) => {
      if (
        toolsWrapRef.current &&
        e.target instanceof Node &&
        !toolsWrapRef.current.contains(e.target)
      ) {
        setToolsOpen(false);
      }
      if (
        termSwitcherWrapRef.current &&
        e.target instanceof Node &&
        !termSwitcherWrapRef.current.contains(e.target)
      ) {
        setTermMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    document.addEventListener('click', handleDocumentClick);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      document.removeEventListener('click', handleDocumentClick);
    };
  }, [
    searchInput,
    shortcutsOpen,
    tourOpen,
    topicContextMenu,
    modalOpen,
    isPdfFullscreen,
    persisted.tab,
    fsHudPointerTop,
    fsHudHovered,
    fsSearchFocused,
    retractHud,
    enterPdfFullscreen,
    exitPdfFullscreen,
    setFsHudPointerTop,
    fsSearchInputRef,
    searchInputRef,
    setSearchInput,
    setSearchFocused,
    setModalOpen,
    setSidebarOpen,
  ]);

  const handleTabChange = useCallback(
    (tab: TabMode) => {
      setPersisted((prev) => {
        const invalidForTerm = !allowedCourseCodes.includes(prev.course);
        const nextCourse =
          invalidForTerm || (prev.course === 'GEN' && tab !== 'fm')
            ? 'ALL'
            : prev.course;
        return {
          ...prev,
          tab,
          course: nextCourse,
        };
      });
      setSelectedTopicId('');
    },
    [allowedCourseCodes, setPersisted]
  );

  const handleCourseChange = useCallback(
    (course: CourseCode) => {
      setPersisted((prev) => ({ ...prev, course }));
      if (course === 'GEN') {
        setOpenTopics((prev) => {
          const next = { ...prev };
          for (const sec of genSections) {
            next[sec.id] = true;
          }
          return next;
        });
      }
    },
    [genSections, setPersisted]
  );

  // Auto-hide dashboard upon searching
  useEffect(() => {
    if (searchInput.trim().length > 0) {
      setBentoOpen(false);
    }
  }, [searchInput]);

  const handleToggleTopic = useCallback(
    (topicId: string) => {
      setSelectedTopicId((cur) => (cur === topicId ? '' : cur));
      if (deferredTokens.length > 0) {
        setSearchToggledTopics((prev) => ({
          ...prev,
          [topicId]: prev[topicId] !== undefined ? !prev[topicId] : false,
        }));
        return;
      }
      setOpenTopics((prev) => ({
        ...prev,
        [topicId]: !prev[topicId],
      }));
    },
    [deferredTokens.length, setSearchToggledTopics]
  );

  const handleSelectTopicFromNav = useCallback(
    (targetId: string, href: string) => {
      pulseSelectedTopic(targetId);
      setOpenTopics((prev) => ({ ...prev, [targetId]: true }));
      setSidebarOpen(false);
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          const el = document.getElementById(targetId);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
        if (window.history?.replaceState) {
          window.history.replaceState(null, '', href);
        }
      }
    },
    [pulseSelectedTopic, setSidebarOpen]
  );

  const handleBrandReset = useCallback(() => {
    setPersisted((prev) => resetToHomeFormulasState(prev));
    setBentoOpen(false);
    setThmFilter('all');
    setHighYieldOnly(false);
    setSearchInput('');
    setSearchToggledTopics({});
    setSelectedTopicId('');
    setToolsOpen(false);
    setTermMenuOpen(false);
    setModalOpen(false);
    exitPdfFullscreen();
    setOpenTopics(() => {
      const collapsed: Record<string, boolean> = {};
      for (const sec of [...fmSections, ...thmSections, ...genSections]) {
        collapsed[sec.id] = false;
      }
      return collapsed;
    });
    setResetNonce((n) => n + 1);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    showToast('RESET TO FORMULAS // ALL RETRACTED');
  }, [
    fmSections,
    thmSections,
    genSections,
    exitPdfFullscreen,
    setPersisted,
    setSearchInput,
    setSearchToggledTopics,
    setModalOpen,
    showToast,
  ]);

  const handleCopyLatex = useCallback(
    async (latex: string) => {
      const ok = await copyTextToClipboard(latex);
      showToast(ok ? 'COPIED TO CLIPBOARD' : 'COPY FAILED — SELECT MANUALLY');
    },
    [showToast]
  );

  const handleCopyDeepLink = useCallback(
    async (card: FormulaCardRecord) => {
      const pathname =
        typeof window !== 'undefined' && window.location?.pathname
          ? window.location.pathname
          : '/';
      const baseUrl = buildCardDeepLinkUrl(card.id, undefined, pathname);
      const url =
        activeTermId !== ACTIVE_TERM_ID
          ? `${baseUrl}&term=${encodeURIComponent(activeTermId)}`
          : baseUrl;
      const relativeQuery =
        activeTermId !== ACTIVE_TERM_ID
          ? `${pathname}?term=${encodeURIComponent(activeTermId)}&card=${encodeURIComponent(card.id)}`
          : `${pathname}?card=${encodeURIComponent(card.id)}`;
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', relativeQuery);
      }
      const ok = await copyTextToClipboard(url);
      showToast(ok ? `COPIED LINK // ?card=${card.id}` : 'LINK UPDATED IN ADDRESS BAR');
    },
    [activeTermId, showToast]
  );

  const isCramSprintActive = highYieldOnly && persisted.status === 'unlearned';

  const handleCramSprintToggle = useCallback(() => {
    if (isCramSprintActive) {
      setHighYieldOnly(false);
      setPersisted((prev) => ({ ...prev, status: 'all' }));
      showToast('PRIORITY UNLEARNED CLEARED: SHOWING ALL CARDS');
      return;
    }
    setHighYieldOnly(true);
    setPersisted((prev) => ({
      ...prev,
      status: 'unlearned',
      tab: prev.tab === 'prac' ? 'fm' : prev.tab,
    }));
    showToast('PRIORITY UNLEARNED ACTIVE: 5/5 UNLEARNED CARDS');
  }, [isCramSprintActive, setPersisted, showToast]);

  const handlePrintSheet = useCallback(
    (mode: 'starred' | 'unlearned' | 'current') => {
      setToolsOpen(false);
      if (typeof window === 'undefined') return;

      if (mode === 'starred') {
        const starredTotal = Object.keys(persisted.starred).length;
        if (starredTotal === 0) {
          showToast('NO STARRED CARDS TO PRINT');
          return;
        }
        setPersisted((prev) => ({
          ...prev,
          status: 'starred',
          tab: prev.tab === 'prac' ? 'fm' : prev.tab,
        }));
      } else if (mode === 'unlearned') {
        setPersisted((prev) => ({
          ...prev,
          status: 'unlearned',
          tab: prev.tab === 'prac' ? 'fm' : prev.tab,
        }));
      }

      const targetSections = isGenSelected
        ? genSections
        : persisted.tab === 'thm'
        ? [...thmSections, ...genSections]
        : [...fmSections, ...genSections];

      setOpenTopics((prev) => {
        const next = { ...prev };
        const anyOpen = targetSections.some((sec) => Boolean(prev[sec.id]));
        if (mode !== 'current' || !anyOpen) {
          for (const sec of targetSections) {
            next[sec.id] = true;
          }
        }
        return next;
      });

      showToast(
        mode === 'starred'
          ? 'PREPARING A4 PRINT // STARRED SHEET'
          : mode === 'unlearned'
          ? 'PREPARING A4 PRINT // UNLEARNED SHEET'
          : 'PREPARING A4 PRINT // CURRENT VIEW'
      );

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          if (printTimerRef.current !== null) window.clearTimeout(printTimerRef.current);
          printTimerRef.current = window.setTimeout(() => {
            printTimerRef.current = null;
            window.print();
          }, 120);
        });
      });
    },
    [persisted.starred, persisted.tab, isGenSelected, fmSections, thmSections, genSections, setPersisted, showToast]
  );

  const handleExpandCollapseAll = useCallback(
    (expand: boolean) => {
      const targetSections = isGenSelected
        ? genSections
        : persisted.tab === 'fm'
        ? [...fmSections, ...genSections]
        : [...thmSections, ...genSections];
      React.startTransition(() => {
        setOpenTopics((prev) => {
          const next = { ...prev };
          for (const sec of targetSections) {
            next[sec.id] = expand;
          }
          return next;
        });
        if (deferredTokens.length > 0) {
          setSearchToggledTopics(() => {
            const next: Record<string, boolean> = {};
            for (const sec of targetSections) {
              next[sec.id] = expand;
            }
            return next;
          });
        }
      });
      setToolsOpen(false);
      showToast(expand ? 'ALL TOPICS EXPANDED' : 'ALL TOPICS COLLAPSED');
    },
    [isGenSelected, persisted.tab, fmSections, thmSections, genSections, deferredTokens.length, setSearchToggledTopics, showToast]
  );

  const handleResetProgress = useCallback(() => {
    resetProgress(() => setToolsOpen(false));
  }, [resetProgress]);

  const handleImportSubmit = useCallback(() => {
    const ok = applyImportedJson(importJsonText, allKnownCardIds);
    if (ok) {
      setModalOpen(false);
    }
  }, [applyImportedJson, importJsonText, allKnownCardIds, setModalOpen]);

  const handleOpenBackupModal = useCallback(() => {
    openBackupModal(
      JSON.stringify(
        {
          learned: persisted.learned,
          starred: persisted.starred,
          notes: persisted.notes || {},
          examDate: persisted.examDate,
        },
        null,
        2
      )
    );
  }, [openBackupModal, persisted.learned, persisted.starred, persisted.notes, persisted.examDate]);

  const handleStartQuickTour = useCallback(() => {
    setToolsOpen(false);
    if (persisted.tab === 'prac') {
      setPersisted((prev) => ({ ...prev, tab: 'fm' }));
    }
    setBentoOpen(true);
    setTourOpen(true);
  }, [persisted.tab, setPersisted, setTourOpen]);

  const handleOpenShortcuts = useCallback(() => {
    setToolsOpen(false);
    setShortcutsOpen(true);
  }, []);

  const handleExamDateChange = useCallback(
    (examDate: string) => {
      setPersisted((prev) => ({ ...prev, examDate }));
    },
    [setPersisted]
  );

  const handleSearchChange = useCallback(
    (nextVal: string) => {
      setSearchInput(nextVal);
      if (nextVal.trim().length > 0) {
        setBentoOpen(false);
      }
    },
    [setSearchInput]
  );

  const handleSearchSubmit = useCallback(
    (value: string) => {
      recordSearchHistory(value);
      setSearchFocused(false);
      setBentoOpen(false);
    },
    [recordSearchHistory, setSearchFocused]
  );

  const handleSelectHistoryOrShortcut = useCallback(
    (query: string) => {
      setSearchInput(query);
      recordSearchHistory(query);
      setSearchFocused(false);
      setBentoOpen(false);
    },
    [setSearchInput, recordSearchHistory, setSearchFocused]
  );

  const handleToggleThmFilter = useCallback((next: 'theorems' | 'definitions') => {
    setThmFilter((prev) => (prev === next ? 'all' : next));
  }, []);

  const handleToggleHighYield = useCallback(() => {
    const next = !highYieldOnly;
    setHighYieldOnly(next);
    showToast(
      next
        ? 'SHOWING PRIORITY TOPICS ONLY'
        : 'SHOWING ALL SYLLABUS TOPICS'
    );
  }, [highYieldOnly, showToast]);

  const handleOpenCourseFormulas = useCallback(
    (course: CourseCode) => {
      setPersisted((prev) => ({ ...prev, tab: 'fm', course }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setPersisted]
  );

  const handleLoadMoreHudCards = useCallback(
    (increment: number) => {
      setHudRenderLimit((prev) =>
        prev < hudDisplayedCards.length
          ? Math.min(prev + increment, hudDisplayedCards.length)
          : prev
      );
    },
    [hudDisplayedCards.length, setHudRenderLimit]
  );

  const handleToggleHudCourseScope = useCallback(() => {
    setHudCourseScope((prev) => (prev === 'COURSE' ? 'ALL' : 'COURSE'));
    setPeekTopicId(null);
  }, [setHudCourseScope, setPeekTopicId]);

  const handleSelectTerm = useCallback(
    (nextTermId: TermId) => {
      if (!isSelectableTermId(nextTermId) || nextTermId === activeTermId) return;
      setActiveTermId(nextTermId);
      setSearchInput('');
      setSearchToggledTopics({});
      setSelectedTopicId('');
      setHighYieldOnly(false);
      setThmFilter('all');
      setToolsOpen(false);
      setTermMenuOpen(false);
      setPhoneTermOpen(false);
      setModalOpen(false);
      setSidebarOpen(false);
      handleUnpinAll();
      setHudQuery('');
      setPeekTopicId(null);
      exitPdfFullscreen();
      if (typeof window !== 'undefined') {
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete('card');
          url.hash = '';
          if (nextTermId === ACTIVE_TERM_ID) {
            url.searchParams.delete('term');
          } else {
            url.searchParams.set('term', nextTermId);
          }
          if (window.history?.pushState) {
            window.history.pushState(null, '', url.pathname + url.search);
          }
        } catch {
          // Ignore URL sync failures in restricted environments
        }
        if (typeof window.scrollTo === 'function') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
      showToast(`SWITCHED TO ${TERM_REGISTRY[nextTermId].compactCode}`);
    },
    [
      activeTermId,
      exitPdfFullscreen,
      handleUnpinAll,
      setHudQuery,
      setModalOpen,
      setPeekTopicId,
      setSearchInput,
      setSearchToggledTopics,
      setSidebarOpen,
      showToast,
    ]
  );

  const isUpcomingCourseEmpty = useMemo(() => {
    if (
      lazyCorpusLoading ||
      persisted.tab === 'prac' ||
      persisted.course === 'ALL' ||
      persisted.course === 'GEN'
    ) {
      return false;
    }
    const hasFmForCourse = fmSections.some((sec) => sec.course === persisted.course);
    const hasThmForCourse = thmSections.some((sec) => sec.course === persisted.course);
    return !hasFmForCourse && !hasThmForCourse;
  }, [lazyCorpusLoading, persisted.tab, persisted.course, fmSections, thmSections]);

  const isZeroMatch =
    !lazyCorpusLoading &&
    !isUpcomingCourseEmpty &&
    (persisted.tab !== 'prac' || isGenSelected) &&
    filterSummary.visibleCards === 0 &&
    genMatchedCardsCount === 0;

  const computeSectionDescriptor = useCallback(
    (
      section: TopicSectionRecord,
      sectionOrder: number,
      isThmTab: boolean
    ): ComputedSectionDescriptor => {
      const courseMatch =
        persisted.course === 'ALL' || section.course === persisted.course;
      const highYieldMatch =
        !highYieldOnly || highYieldTopicIds.has(section.id);
      const hasActiveSearch = deferredTokens.length > 0;
      let learnedInTopic = 0;
      let visibleInTopic = 0;
      let maxSectionScore = 0;

      const cardVisibility: VisibleSectionCardItem[] = section.cards.map(
        (card, cardOrder) => {
          const isLearned = Boolean(persisted.learned[card.id]);
          const isStarred = Boolean(persisted.starred[card.id]);
          if (isLearned) learnedInTopic++;

          const layoutMeta = cardLayoutMetaById.get(card.id) || {
            lengthScore: 100,
            isWide: false,
          };

          const statusMatch =
            persisted.status === 'all'
              ? true
              : persisted.status === 'starred'
              ? isStarred
              : section.course !== 'GEN' && !isLearned;
          const thmMatch =
            isThmTab && (section.course !== 'GEN' || thmFilter !== 'all')
              ? matchesTheoremCategoryFilter(card.badge, thmFilter)
              : true;
          const sIdx = searchIndexById.get(card.id) || '';
          const lexicalScore = hasActiveSearch
            ? scoreFormulaCardSearch(card, deferredTokens, deferredQuery, sIdx)
            : matchesSearchTokens(sIdx, deferredTokens, card.title)
            ? 1
            : 0;
          const score = hasActiveSearch
            ? computeHybridCardScore(
                card.id,
                lexicalScore,
                semanticScores,
                useTabSemantic,
                MIN_SEMANTIC_SIMILARITY,
                sIdx,
                deferredTokens
              )
            : lexicalScore;
          const queryMatch = score > 0;
          const isVisible =
            courseMatch && highYieldMatch && statusMatch && thmMatch && queryMatch;
          if (isVisible) {
            visibleInTopic++;
            if (score > maxSectionScore) {
              maxSectionScore = score;
            }
          }
          return {
            card,
            isLearned,
            isStarred,
            isVisible,
            score,
            cardOrder,
            lengthScore: layoutMeta.lengthScore,
            isWide: layoutMeta.isWide,
          };
        }
      );

      // Sort cards by search relevance when searching, or by ascending length in browse view
      if (visibleInTopic > 1) {
        if (hasActiveSearch) {
          cardVisibility.sort((a, b) => {
            if (a.isVisible !== b.isVisible) return a.isVisible ? -1 : 1;
            return (
              b.score - a.score ||
              a.lengthScore - b.lengthScore ||
              a.cardOrder - b.cardOrder
            );
          });
        } else {
          cardVisibility.sort((a, b) => {
            if (a.isVisible !== b.isVisible) return a.isVisible ? -1 : 1;
            const wideDiff = (a.isWide ? 1 : 0) - (b.isWide ? 1 : 0);
            if (wideDiff !== 0) return wideDiff;
            return (
              a.lengthScore - b.lengthScore || a.cardOrder - b.cardOrder
            );
          });
        }
      }

      const visibleCards = cardVisibility.filter((item) => item.isVisible);
      const sectionHidden = visibleInTopic === 0;

      return {
        section,
        visibleCards,
        learnedInTopic,
        sectionHidden,
        maxSectionScore,
        sectionOrder,
      };
    },
    [
      persisted.course,
      persisted.status,
      persisted.learned,
      persisted.starred,
      thmFilter,
      searchIndexById,
      deferredTokens,
      deferredQuery,
      semanticScores,
      useTabSemantic,
      highYieldOnly,
      highYieldTopicIds,
      cardLayoutMetaById,
    ]
  );

  const computedFmSections = useMemo(() => {
    const isTabActive = persisted.tab === 'fm' || isGenSelected;
    if (!isTabActive) return [];
    const combinedSections = [...fmSections, ...genSections];
    const items = combinedSections.map((section, idx) =>
      computeSectionDescriptor(section, idx, false)
    );
    if (deferredTokens.length > 0) {
      items.sort((a, b) => {
        if (a.sectionHidden !== b.sectionHidden) return a.sectionHidden ? 1 : -1;
        return b.maxSectionScore - a.maxSectionScore || a.sectionOrder - b.sectionOrder;
      });
    }
    return items;
  }, [
    fmSections,
    genSections,
    computeSectionDescriptor,
    persisted.tab,
    isGenSelected,
    deferredTokens,
  ]);

  const computedThmSections = useMemo(() => {
    const isTabActive = persisted.tab === 'thm' && !isGenSelected;
    if (!isTabActive) return [];
    const combinedSections =
      persisted.course === 'ALL' ? [...thmSections, ...genSections] : thmSections;
    const items = combinedSections.map((section, idx) =>
      computeSectionDescriptor(section, idx, true)
    );
    if (deferredTokens.length > 0) {
      items.sort((a, b) => {
        if (a.sectionHidden !== b.sectionHidden) return a.sectionHidden ? 1 : -1;
        return b.maxSectionScore - a.maxSectionScore || a.sectionOrder - b.sectionOrder;
      });
    }
    return items;
  }, [
    thmSections,
    genSections,
    computeSectionDescriptor,
    persisted.tab,
    persisted.course,
    isGenSelected,
    deferredTokens,
  ]);

  const activeHighlightTokensForTab =
    deferredTokens.length > 0 ? deferredTokens : undefined;

  const totalMatchedCardsForSearch =
    filterSummary.visibleCards + genMatchedCardsCount;

  const openTopicCount = useMemo(() => {
    const activeSections =
      persisted.tab === 'thm' && !isGenSelected ? computedThmSections : computedFmSections;
    const hasActiveSearch = deferredTokens.length > 0;
    let count = 0;
    for (let idx = 0; idx < activeSections.length; idx++) {
      const item = activeSections[idx];
      if (item.sectionHidden) continue;
      const defaultSearchOpen = totalMatchedCardsForSearch <= 60 || idx < 6;
      const isOpen = hasActiveSearch
        ? (searchToggledTopics[item.section.id] ?? defaultSearchOpen)
        : Boolean(openTopics[item.section.id]);
      if (isOpen) count += 1;
    }
    return count;
  }, [
    persisted.tab,
    isGenSelected,
    computedFmSections,
    computedThmSections,
    deferredTokens.length,
    totalMatchedCardsForSearch,
    searchToggledTopics,
    openTopics,
  ]);

  // Flattened ordered list of visible cards for j/k and ArrowUp/ArrowDown keyboard navigation
  const visibleNavCards = useMemo(() => {
    if (persisted.tab === 'prac' && !isGenSelected) return [] as Array<{ id: string; topicId: string }>;
    const activeDescriptors =
      persisted.tab === 'thm' && !isGenSelected ? computedThmSections : computedFmSections;
    const list: Array<{ id: string; topicId: string }> = [];
    for (const desc of activeDescriptors) {
      if (desc.sectionHidden) continue;
      for (const item of desc.visibleCards) {
        list.push({ id: item.card.id, topicId: desc.section.id });
      }
    }
    return list;
  }, [persisted.tab, isGenSelected, computedFmSections, computedThmSections]);

  // Keyboard-first power flow: Flashcard recall (Space/1/2) + j/k/Arrow/Enter navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePowerKeys = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const activeEl = document.activeElement as HTMLElement | null;
      const activeTag = activeEl?.tagName || '';
      const isTextInput =
        activeTag === 'INPUT' || activeTag === 'TEXTAREA' || Boolean(activeEl?.isContentEditable);

      // 1. Two-sided Flashcard Active Recall shortcuts
      if (modalOpen && modalMode === 'flashcard' && !isTextInput) {
        if ((e.key === ' ' || e.code === 'Space') && activeFlashcard && !flashcardRevealed) {
          e.preventDefault();
          setFlashcardRevealed(true);
          return;
        }
        if ((e.key === 's' || e.key === 'S') && activeFlashcard && !flashcardRevealed) {
          e.preventDefault();
          handleSkipFlashcard();
          return;
        }
        if (e.key === '1' && activeFlashcard && flashcardRevealed) {
          e.preventDefault();
          handleGradeFlashcard('review');
          return;
        }
        if (e.key === '2' && activeFlashcard && flashcardRevealed) {
          e.preventDefault();
          handleGradeFlashcard('got-it');
          return;
        }
        return;
      }

      if (modalOpen || shortcutsOpen) return;

      const isArrowDown = e.key === 'ArrowDown';
      const isArrowUp = e.key === 'ArrowUp';
      const isNextKey = isArrowDown || (!isTextInput && e.key === 'j');
      const isPrevKey = isArrowUp || (!isTextInput && e.key === 'k');

      // 2. Fullscreen HUD card navigation
      if (isPdfFullscreen && fsHudOpen) {
        const isHudInput = activeEl === fsSearchInputRef.current;
        if (isTextInput && !isHudInput) return;
        if ((isNextKey || isPrevKey) && hudVisibleCards.length > 0) {
          e.preventDefault();
          setActiveHudNavIndex((prev) => {
            const next = isNextKey
              ? prev < hudVisibleCards.length - 1
                ? prev + 1
                : 0
              : prev > 0
              ? prev - 1
              : hudVisibleCards.length - 1;
            const targetCard = hudVisibleCards[next];
            if (targetCard && fsHudResultsRef.current) {
              window.requestAnimationFrame(() => {
                const el = fsHudResultsRef.current?.querySelector<HTMLElement>(
                  `.fmi[data-k="${CSS.escape(targetCard.id)}"]`
                );
                el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              });
            }
            return next;
          });
          return;
        }
        if (e.key === 'Enter' && activeHudNavIndex >= 0 && hudVisibleCards[activeHudNavIndex]) {
          e.preventDefault();
          handlePinCard(hudVisibleCards[activeHudNavIndex]);
          return;
        }
        return;
      }

      // 3. Main workspace search & card navigation
      const isMainSearchInput = activeEl === searchInputRef.current;
      if (isTextInput && !isMainSearchInput) return;

      if ((isNextKey || isPrevKey) && visibleNavCards.length > 0) {
        e.preventDefault();
        const currentIdx = visibleNavCards.findIndex((c) => c.id === activeNavCardId);
        const nextIdx = isNextKey
          ? currentIdx < visibleNavCards.length - 1
            ? currentIdx + 1
            : 0
          : currentIdx > 0
          ? currentIdx - 1
          : visibleNavCards.length - 1;
        const target = visibleNavCards[nextIdx];
        if (!target) return;

        setActiveNavCardId(target.id);
        setOpenTopics((prev) => (prev[target.topicId] ? prev : { ...prev, [target.topicId]: true }));
        if (deferredTokens.length > 0) {
          setSearchToggledTopics((prev) => ({ ...prev, [target.topicId]: true }));
        }
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            const cardEl = document.querySelector<HTMLElement>(
              `.fmi[data-k="${CSS.escape(target.id)}"]`
            );
            cardEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          });
        });
        return;
      }

      if (e.key === 'Enter' && activeNavCardId && !isTextInput) {
        const cardEl = document.querySelector<HTMLElement>(
          `.fmi[data-k="${CSS.escape(activeNavCardId)}"]`
        );
        if (cardEl) {
          e.preventDefault();
          cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (persisted.selfTest) {
            cardEl.click();
          } else {
            cardEl.focus?.();
          }
        }
      }
    };

    window.addEventListener('keydown', handlePowerKeys);
    return () => window.removeEventListener('keydown', handlePowerKeys);
  }, [
    modalOpen,
    modalMode,
    shortcutsOpen,
    activeFlashcard,
    flashcardRevealed,
    setFlashcardRevealed,
    handleGradeFlashcard,
    handleSkipFlashcard,
    isPdfFullscreen,
    fsHudOpen,
    hudVisibleCards,
    activeHudNavIndex,
    setActiveHudNavIndex,
    handlePinCard,
    visibleNavCards,
    activeNavCardId,
    deferredTokens.length,
    persisted.selfTest,
    fsSearchInputRef,
    fsHudResultsRef,
    searchInputRef,
    setSearchToggledTopics,
  ]);

  return (
    <WorkspaceErrorBoundary fallbackLabel={activeTermConfig.brandTitle}>
      <CourseFilterBar
        activeTermConfig={activeTermConfig}
        topChromeRef={topChromeRef}
        termSwitcherWrapRef={termSwitcherWrapRef}
        toolsWrapRef={toolsWrapRef}
        sidebarOpen={sidebarOpen}
        termMenuOpen={termMenuOpen}
        toolsOpen={toolsOpen}
        persisted={persisted}
        themeMode={themeMode}
        fmCount={fmCardsWithIndex.length}
        thmCount={thmCardsWithIndex.length}
        pracCount={termPracticeModuleCount}
        masteryStats={masteryStats}
        onToggleTheme={toggleThemeMode}
        onToggleSidebar={toggleNavDrawer}
        onToggleTermMenu={() => setTermMenuOpen((open) => !open)}
        onCloseTermMenu={() => setTermMenuOpen(false)}
        onSelectTerm={handleSelectTerm}
        onBrandReset={handleBrandReset}
        onTabChange={handleTabChange}
        onToggleGoal={handleToggleGoal}
        onToggleTools={() => setToolsOpen((o) => !o)}
        onCloseTools={() => setToolsOpen(false)}
        onExpandCollapseAll={handleExpandCollapseAll}
        onToggleSingleCol={handleToggleSingleCol}
        onToggleHideDetails={handleToggleHideDetails}
        onToggleSelfTest={handleToggleSelfTest}
        onOpenShortcuts={handleOpenShortcuts}
        onStartQuickTour={handleStartQuickTour}
        onPrintSheet={handlePrintSheet}
        onOpenBackupModal={handleOpenBackupModal}
        onResetProgress={handleResetProgress}
        onExamDateChange={handleExamDateChange}
        onShowToast={showToast}
      />

      <SearchBar
        fmbarRef={fmbarRef}
        searchInputRef={searchInputRef}
        hidden={persisted.tab === 'prac' && !isGenSelected}
        searchInput={searchInput}
        hasQuery={hasQuery}
        isZeroMatch={isZeroMatch}
        searchFocused={searchFocused}
        showSearchDropdown={showSearchDropdown}
        hasDeferredTokens={deferredTokens.length > 0}
        course={persisted.course}
        status={persisted.status}
        tab={persisted.tab}
        isGenSelected={isGenSelected}
        visibleCards={filterSummary.visibleCards}
        totalCardsInScope={filterSummary.totalCardsInScope}
        genMatchedCardsCount={genMatchedCardsCount}
        genTotalCount={genCardsWithIndex.length}
        searchHistory={persisted.searchHistory}
        quickShortcuts={activeQuickShortcuts}
        thmFilter={thmFilter}
        onSearchChange={handleSearchChange}
        onSearchFocus={() => setSearchFocused(true)}
        onSearchBlur={() => setSearchFocused(false)}
        onSearchSubmit={handleSearchSubmit}
        onClearSearch={() => setSearchInput('')}
        onClearAllHistory={handleClearAllHistory}
        onSelectHistoryOrShortcut={handleSelectHistoryOrShortcut}
        onDeleteHistoryItem={handleDeleteHistoryItem}
        onToggleThmFilter={handleToggleThmFilter}
      />

      <div
        className={`sidebar-backdrop${sidebarOpen ? ' open' : ''}`}
        id="sidebarBackdrop"
        aria-hidden="true"
        onClick={() => setSidebarOpen(false)}
      />

      <div
        className={`app-layout${sidebarOpen ? '' : ' sidebar-collapsed'}`}
        id="appLayout"
      >
        <AppSidebar
          activeTermConfig={activeTermConfig}
          sidebarOpen={sidebarOpen}
          course={persisted.course}
          activeCourseBadge={activeCourseBadge}
          tab={persisted.tab}
          isGenSelected={isGenSelected}
          phoneTermOpen={phoneTermOpen}
          navF={navContent.navF}
          navT={navContent.navT}
          learnedMap={persisted.learned}
          selectedTopicId={selectedTopicId}
          activePracticeModule={activePracticeModule}
          sectionById={sectionById}
          lazyCorpusLoading={lazyCorpusLoading}
          onCloseSidebar={() => setSidebarOpen(false)}
          onTogglePhoneTerm={() => setPhoneTermOpen((prev) => !prev)}
          onClosePhoneTerm={() => setPhoneTermOpen(false)}
          onSelectTerm={handleSelectTerm}
          onShowToast={showToast}
          onSelectTopic={handleSelectTopicFromNav}
          onOpenTopicContextMenu={handleOpenTopicContextMenu}
          onSelectPracticeModule={handleSelectPracticeModule}
        />

        <div className="content-col">
          {persisted.tab !== 'prac' ? (
            <CommandDeck
              bentoOpen={bentoOpen}
              course={persisted.course}
              activeCourseBadge={activeCourseBadge}
              status={persisted.status}
              selfTest={Boolean(persisted.selfTest)}
              hideDetails={Boolean(persisted.hideDetails)}
              highYieldOnly={highYieldOnly}
              isCramSprintActive={isCramSprintActive}
              openTopicCount={openTopicCount}
              masteryStats={masteryStats}
              filterSummary={filterSummary}
              courseMasteryBreakdown={courseMasteryBreakdown}
              onToggleBento={() => setBentoOpen((prev) => !prev)}
              onCourseChange={handleCourseChange}
              onStatusChange={handleStatusChange}
              onToggleHighYield={handleToggleHighYield}
              onClearHighYield={() => setHighYieldOnly(false)}
              onToggleCramSprint={handleCramSprintToggle}
              onToggleSelfTest={handleToggleSelfTest}
              onPickRandomFlashcard={pickRandomFlashcard}
              onToggleHideDetails={handleToggleHideDetails}
              onToggleAllTopics={() => handleExpandCollapseAll(openTopicCount === 0)}
            />
          ) : null}

          {lazyCorpusLoading && persisted.tab !== 'prac' ? (
            <div
              className="search-empty-state corpus-loading-state"
              role="status"
              aria-live="polite"
            >
              <div className="ntype-badge">
                [:: LOADING {activeTermConfig.compactCode} CORPUS ::]
              </div>
              <p className="corpus-loading-title">
                Fetching course modules for {activeTermConfig.compactCode}
              </p>
              <p className="corpus-loading-sub">
                Initializing formula, theorem, and reference sheets...
              </p>
            </div>
          ) : null}

          {isUpcomingCourseEmpty ? (
            <div className="search-empty-state" role="status" data-c={persisted.course}>
              <div className="ntype-badge">
                [:: {activeCourseBadge} // MODULE IN PROGRESS ::]
              </div>
              <p style={{ margin: 0, color: 'var(--text-primary)', fontSize: 'var(--fs-md)', fontWeight: 600 }}>
                {activeCourseOption?.label
                  ? `${activeCourseBadge} — ${activeCourseOption.label}`
                  : activeCourseBadge}
              </p>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 'var(--fs-base)', maxWidth: 480 }}>
                No cards ingested for this course yet. Populated courses in {activeTermConfig.compactCode} remain ready to browse.
              </p>
              <button
                type="button"
                className="sb-btn"
                onClick={() => {
                  setSearchInput('');
                  setHighYieldOnly(false);
                  setPersisted((prev) => ({ ...prev, course: 'ALL', status: 'all' }));
                  setThmFilter('all');
                }}
              >
                [VIEW AVAILABLE COURSES]
              </button>
            </div>
          ) : null}

          {isZeroMatch ? (
            <div className="search-empty-state" role="status">
              <div className="ntype-badge">[:: 0 CARDS MATCH CURRENT FILTER ::]</div>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 'var(--fs-base)' }}>
                No formulas or theorems matched your active search query or filter criteria.
              </p>
              <button
                type="button"
                className="sb-btn"
                onClick={() => {
                  setSearchInput('');
                  setHighYieldOnly(false);
                  setPersisted((prev) => ({ ...prev, course: 'ALL', status: 'all' }));
                  setThmFilter('all');
                }}
              >
                [RESET FILTERS]
              </button>
            </div>
          ) : null}

          {parseErrors.length > 0 ? (
            <div className="parser-diagnostic-banner" role="alert">
              <div className="parser-diagnostic-head">
                <span className="ntype-badge">[:: CONTENT PARSER DIAGNOSTIC ::]</span>
                <span>Some section content failed to parse; remaining courses stay available.</span>
              </div>
              <ul className="parser-diagnostic-list">
                {parseErrors.map((errMsg, idx) => (
                  <li key={idx}>{errMsg}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <FormulaWorkspace
            activeTermConfig={activeTermConfig}
            rootId="fmroot"
            fallbackLabel="Formula Workspace (#fmroot)"
            keyPrefix="fm-"
            hidden={persisted.tab !== 'fm' && !isGenSelected}
            computedSections={computedFmSections}
            hasActiveSearch={deferredTokens.length > 0}
            totalMatchedCardsForSearch={totalMatchedCardsForSearch}
            searchToggledTopics={searchToggledTopics}
            openTopics={openTopics}
            selectedTopicId={selectedTopicId}
            contextMenuTopicId={topicContextMenu?.section.id}
            printOnlyTopicId={printOnlyTopicId}
            selfTest={Boolean(persisted.selfTest)}
            notesMap={persisted.notes}
            deepLinkFlashCardId={deepLinkFlashCardId}
            activeNavCardId={activeNavCardId}
            highlightTokens={activeHighlightTokensForTab}
            resetNonce={resetNonce}
            onToggleTopic={handleToggleTopic}
            onOpenTopicContextMenu={handleOpenTopicContextMenu}
            onToggleStar={handleToggleStar}
            onToggleLearned={handleToggleLearned}
            onCopyLatex={handleCopyLatex}
            onSaveNote={handleSaveNote}
            onCopyDeepLink={handleCopyDeepLink}
            onOpenFocusCard={handleOpenFocusCard}
          />

          <FormulaWorkspace
            activeTermConfig={activeTermConfig}
            rootId="thmroot"
            fallbackLabel="Theorem Workspace (#thmroot)"
            keyPrefix="thm-"
            hidden={persisted.tab !== 'thm' || isGenSelected}
            computedSections={computedThmSections}
            hasActiveSearch={deferredTokens.length > 0}
            totalMatchedCardsForSearch={totalMatchedCardsForSearch}
            searchToggledTopics={searchToggledTopics}
            openTopics={openTopics}
            selectedTopicId={selectedTopicId}
            contextMenuTopicId={topicContextMenu?.section.id}
            printOnlyTopicId={printOnlyTopicId}
            selfTest={Boolean(persisted.selfTest)}
            notesMap={persisted.notes}
            deepLinkFlashCardId={deepLinkFlashCardId}
            activeNavCardId={activeNavCardId}
            highlightTokens={activeHighlightTokensForTab}
            resetNonce={resetNonce}
            onToggleTopic={handleToggleTopic}
            onOpenTopicContextMenu={handleOpenTopicContextMenu}
            onToggleStar={handleToggleStar}
            onToggleLearned={handleToggleLearned}
            onCopyLatex={handleCopyLatex}
            onSaveNote={handleSaveNote}
            onCopyDeepLink={handleCopyDeepLink}
            onOpenFocusCard={handleOpenFocusCard}
          />

          <PracticeWorkspace
            activeTermConfig={activeTermConfig}
            hidden={persisted.tab !== 'prac' || isGenSelected}
            persisted={persisted}
            practiceCourse={practiceCourse}
            practiceModules={practiceModules}
            activePracticeModule={activePracticeModule}
            fmSections={fmSections}
            quickShortcuts={activeQuickShortcuts}
            isPdfFullscreen={isPdfFullscreen}
            fsHudPointerTop={fsHudPointerTop}
            fsHudHovered={fsHudHovered}
            fsSearchFocused={fsSearchFocused}
            fsHudOpen={fsHudOpen}
            hudQuery={hudQuery}
            hudScope={hudScope}
            hudCourseScope={hudCourseScope}
            hudHeightPx={hudHeightPx}
            isResizingHud={isResizingHud}
            peekTopicId={peekTopicId}
            peekedSection={peekedSection}
            hudTokens={hudTokens}
            hudCourseSections={hudCourseSections}
            hudTotalCourseCardsCount={hudTotalCourseCardsCount}
            hudDisplayedCards={hudDisplayedCards}
            hudVisibleCards={hudVisibleCards}
            hudRowLayout={hudRowLayout}
            activeHudNavIndex={activeHudNavIndex}
            pinnedCards={pinnedCards}
            minimizedPinnedIds={minimizedPinnedIds}
            pinnedLayouts={pinnedLayouts}
            pinInteraction={pinInteraction}
            cardLayoutMetaById={cardLayoutMetaById}
            topicTitleById={topicTitleById}
            fullscreenWrapperRef={fullscreenWrapperRef}
            fsSearchHudRef={fsSearchHudRef}
            fsSearchInputRef={fsSearchInputRef}
            fsTopicStripRef={fsTopicStripRef}
            fsHudResultsRef={fsHudResultsRef}
            pinnedCardDomRefs={pinnedCardDomRefs}
            onSelectCourse={handleSelectPracticeCourse}
            onSelectPracticeModule={handleSelectPracticeModule}
            onOpenCourseFormulas={handleOpenCourseFormulas}
            onEnterPdfFullscreen={enterPdfFullscreen}
            onExitPdfFullscreen={exitPdfFullscreen}
            onRetractHud={retractHud}
            onSetFsHudPointerTop={setFsHudPointerTop}
            onSetFsHudHovered={setFsHudHovered}
            onSetFsSearchFocused={setFsSearchFocused}
            onSetHudQuery={setHudQuery}
            onSetHudScope={setHudScope}
            onToggleHudCourseScope={handleToggleHudCourseScope}
            onSetPeekTopicId={setPeekTopicId}
            onLoadMoreHudCards={handleLoadMoreHudCards}
            onStartResizingHud={() => setIsResizingHud(true)}
            onResetHudHeight={resetHudHeight}
            onRecordSearchHistory={recordSearchHistory}
            onToggleStar={handleToggleStar}
            onToggleLearned={handleToggleLearned}
            onCopyLatex={handleCopyLatex}
            onSaveNote={handleSaveNote}
            onCopyDeepLink={handleCopyDeepLink}
            onPinCard={handlePinCard}
            onUnpinCard={handleUnpinCard}
            onUnpinAll={handleUnpinAll}
            onToggleMinimizePin={handleToggleMinimizePin}
            onBringPinnedCardToFront={bringPinnedCardToFront}
            onStartDragPin={startDragPin}
            onStartResizePin={startResizePin}
          />
        </div>
      </div>

      <StudyToolModal
        modalOpen={modalOpen}
        modalMode={modalMode}
        activeFlashcard={activeFlashcard}
        flashcardQueue={flashcardQueue}
        flashcardRevealed={flashcardRevealed}
        flashcardTopicScope={flashcardTopicScope}
        importJsonText={importJsonText}
        notesMap={persisted.notes}
        courseBadgeByCode={courseBadgeByCode}
        topicTitleById={topicTitleById}
        onClose={() => setModalOpen(false)}
        onRevealFlashcard={() => setFlashcardRevealed(true)}
        onSkipFlashcard={handleSkipFlashcard}
        onGradeFlashcard={handleGradeFlashcard}
        onRestartDeck={() =>
          flashcardTopicScope
            ? handleTopicQuiz(flashcardTopicScope)
            : pickRandomFlashcard()
        }
        onImportJsonChange={setImportJsonText}
        onImportSubmit={handleImportSubmit}
        onShowToast={showToast}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <OnboardingTour
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        onStepEnter={handleTourStepEnter}
      />
      <OfflineIndicator />

      <div className="floating-nav-dock" role="navigation" aria-label="Quick Navigation Controls">
        <button
          id="totop"
          type="button"
          className={`floating-keycap floating-top-btn${showTopBtn && !isPdfFullscreen ? ' vis' : ''}`}
          aria-label="Scroll back to top"
          data-tip="Back to top"
          data-tip-tone="neutral"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <svg
            className="fk-icon"
            viewBox="0 0 12 12"
            width="14"
            height="14"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2.25 2.5H9.75M6 10V4.5M3.25 7.25L6 4.5L8.75 7.25"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
          </svg>
        </button>

        <button
          type="button"
          id="sbDetachedTab"
          className={`floating-keycap sb-detached-tab${indexDetached && !isPdfFullscreen && !sidebarOpen ? ' visible' : ''}${sidebarOpen ? ' active' : ''}`}
          aria-label="Toggle Topic Index Sidebar"
          aria-expanded={sidebarOpen}
          data-tip={sidebarOpen ? 'Close topic index' : 'Open topic index'}
          data-tip-tone="course"
          onClick={toggleNavDrawer}
        >
          <svg
            className="fk-icon"
            viewBox="0 0 12 12"
            width="14"
            height="14"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2 2.75H3.25M5 2.75H10M2 6H3.25M5 6H9.25M2 9.25H3.25M5 9.25H8.5"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="square"
            />
          </svg>
        </button>
      </div>

      <TopicContextMenu
        menu={topicContextMenu}
        learnedMap={persisted.learned}
        starredMap={persisted.starred}
        onClose={handleCloseTopicContextMenu}
        onMarkAllLearned={handleTopicMarkAllLearned}
        onMarkAllUnlearned={handleTopicMarkAllUnlearned}
        onStarAll={handleTopicStarAll}
        onUnstarAll={handleTopicUnstarAll}
        onQuizTopic={handleTopicQuiz}
        onFocusOnlyTopic={handleTopicFocusOnly}
        onCopyTopicLink={handleTopicCopyLink}
        onCopyAllFormulas={handleTopicCopyAllFormulas}
        onPrintTopic={handleTopicPrint}
      />

      <CardFocusModal
        card={focusedCardResolved?.card ?? null}
        cardVariant={focusedCardResolved?.cardVariant}
        cardIndex={focusedCardResolved?.cardIndex ?? 0}
        totalInTopic={focusedCardResolved?.totalInTopic ?? 0}
        topicTitle={focusedCardResolved?.topicTitle ?? ''}
        isLearned={
          focusedCardResolved
            ? Boolean(persisted.learned[focusedCardResolved.card.id])
            : false
        }
        isStarred={
          focusedCardResolved
            ? Boolean(persisted.starred[focusedCardResolved.card.id])
            : false
        }
        noteText={
          focusedCardResolved
            ? persisted.notes?.[focusedCardResolved.card.id] || ''
            : ''
        }
        hideContext={Boolean(persisted.hideDetails)}
        highlightTokens={activeHighlightTokensForTab}
        onClose={handleCloseFocusCard}
        onPrev={() => handleStepFocusCard(-1)}
        onNext={() => handleStepFocusCard(1)}
        onToggleStar={handleToggleStar}
        onToggleLearned={handleToggleLearned}
        onCopyLatex={handleCopyLatex}
        onSaveNote={handleSaveNote}
        onCopyDeepLink={handleCopyDeepLink}
      />

      <GlobalTooltip />

      <div id="toast" className={toastMsg ? 'show' : ''} role="status" aria-live="polite">
        {toastMsg || 'READY'}
      </div>
    </WorkspaceErrorBoundary>
  );
}
