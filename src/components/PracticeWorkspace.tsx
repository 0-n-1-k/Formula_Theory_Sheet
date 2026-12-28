import React, { memo } from 'react';
import type { TermConfig } from '../termConfig';
import type { TopicSectionRecord } from '../utils/contentParser';
import type { FormulaCardRecord } from '../utils/formulaSearch';
import { highlightCppCodeToHtml } from '../utils/mathParser';
import {
  getPracticeCatalogForTerm,
  type PracticeSubModule,
} from '../utils/practiceCatalog';
import {
  createInitialPinnedLayout,
  estimatePinnedCardSize,
  getPinnedCardSizeMode,
  type CourseCode,
  type PersistedAppState,
  type PinnedCardLayout,
  type ResizeDirection,
} from '../utils/storageSafety';
import { FormulaCardView } from './FormulaCardView';
import { PdfCanvasReader } from './PdfCanvasReader';
import { WorkspaceErrorBoundary } from './WorkspaceErrorBoundary';
import { KatexMathBlock } from './math/KatexMathBlock';
import { SecondaryMathText } from './math/SecondaryMathText';

export interface PracticeWorkspaceProps {
  activeTermConfig: TermConfig;
  hidden: boolean;
  persisted: PersistedAppState;
  practiceCourse: Exclude<CourseCode, 'ALL' | 'GEN'>;
  practiceModules: ReadonlyArray<PracticeSubModule>;
  activePracticeModule: PracticeSubModule | undefined;
  fmSections: ReadonlyArray<TopicSectionRecord>;
  quickShortcuts: ReadonlyArray<string>;
  isPdfFullscreen: boolean;
  fsHudPointerTop: boolean;
  fsHudHovered: boolean;
  fsSearchFocused: boolean;
  fsHudOpen: boolean;
  hudQuery: string;
  hudScope: 'ALL' | 'FM' | 'THM';
  hudCourseScope: 'COURSE' | 'ALL';
  hudHeightPx: number;
  isResizingHud: boolean;
  peekTopicId: string | null;
  peekedSection: TopicSectionRecord | null;
  hudTokens: ReadonlyArray<string>;
  hudCourseSections: ReadonlyArray<TopicSectionRecord>;
  hudTotalCourseCardsCount: number;
  hudDisplayedCards: ReadonlyArray<FormulaCardRecord>;
  hudVisibleCards: ReadonlyArray<FormulaCardRecord>;
  hudRowLayout: { promotedWideIds: ReadonlySet<string> };
  activeHudNavIndex: number;
  pinnedCards: ReadonlyArray<FormulaCardRecord>;
  minimizedPinnedIds: Readonly<Record<string, boolean>>;
  pinnedLayouts: Readonly<Record<string, PinnedCardLayout>>;
  pinInteraction: { cardId: string } | null;
  cardLayoutMetaById: ReadonlyMap<string, { lengthScore: number; isWide: boolean }>;
  topicTitleById: ReadonlyMap<string, string>;
  fullscreenWrapperRef: React.RefObject<HTMLDivElement | null>;
  fsSearchHudRef: React.RefObject<HTMLDivElement | null>;
  fsSearchInputRef: React.RefObject<HTMLInputElement | null>;
  fsTopicStripRef: React.RefObject<HTMLDivElement | null>;
  fsHudResultsRef: React.RefObject<HTMLDivElement | null>;
  pinnedCardDomRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  onSelectCourse: (course: Exclude<CourseCode, 'ALL' | 'GEN'>) => void;
  onSelectPracticeModule: (modId: string) => void;
  onOpenCourseFormulas: (course: CourseCode) => void;
  onEnterPdfFullscreen: () => void;
  onExitPdfFullscreen: () => void;
  onRetractHud: () => void;
  onSetFsHudPointerTop: (v: boolean) => void;
  onSetFsHudHovered: (v: boolean) => void;
  onSetFsSearchFocused: (v: boolean) => void;
  onSetHudQuery: (q: string) => void;
  onSetHudScope: (scope: 'ALL' | 'FM' | 'THM') => void;
  onToggleHudCourseScope: () => void;
  onSetPeekTopicId: React.Dispatch<React.SetStateAction<string | null>>;
  onLoadMoreHudCards: (increment: number) => void;
  onStartResizingHud: () => void;
  onResetHudHeight: () => void;
  onRecordSearchHistory: (query: string) => void;
  onToggleStar: (id: string) => void;
  onToggleLearned: (id: string, checked: boolean) => void;
  onCopyLatex: (latex: string) => void;
  onSaveNote: (id: string, note: string) => void;
  onCopyDeepLink: (card: FormulaCardRecord) => void;
  onPinCard: (card: FormulaCardRecord) => void;
  onUnpinCard: (cardId: string) => void;
  onUnpinAll: () => void;
  onToggleMinimizePin: (cardId: string) => void;
  onBringPinnedCardToFront: (cardId: string) => void;
  onStartDragPin: (e: React.MouseEvent, cardId: string, layout: PinnedCardLayout) => void;
  onStartResizePin: (
    e: React.MouseEvent,
    cardId: string,
    direction: ResizeDirection,
    layout: PinnedCardLayout
  ) => void;
}

export const PracticeWorkspace = memo(function PracticeWorkspace({
  activeTermConfig,
  hidden,
  persisted,
  practiceCourse,
  practiceModules,
  activePracticeModule,
  fmSections,
  quickShortcuts,
  isPdfFullscreen,
  fsHudPointerTop,
  fsHudHovered,
  fsSearchFocused,
  fsHudOpen,
  hudQuery,
  hudScope,
  hudCourseScope,
  hudHeightPx,
  isResizingHud,
  peekTopicId,
  peekedSection,
  hudTokens,
  hudCourseSections,
  hudTotalCourseCardsCount,
  hudDisplayedCards,
  hudVisibleCards,
  hudRowLayout,
  activeHudNavIndex,
  pinnedCards,
  minimizedPinnedIds,
  pinnedLayouts,
  pinInteraction,
  cardLayoutMetaById,
  topicTitleById,
  fullscreenWrapperRef,
  fsSearchHudRef,
  fsSearchInputRef,
  fsTopicStripRef,
  fsHudResultsRef,
  pinnedCardDomRefs,
  onSelectCourse,
  onSelectPracticeModule,
  onOpenCourseFormulas,
  onEnterPdfFullscreen,
  onExitPdfFullscreen,
  onRetractHud,
  onSetFsHudPointerTop,
  onSetFsHudHovered,
  onSetFsSearchFocused,
  onSetHudQuery,
  onSetHudScope,
  onToggleHudCourseScope,
  onSetPeekTopicId,
  onLoadMoreHudCards,
  onStartResizingHud,
  onResetHudHeight,
  onRecordSearchHistory,
  onToggleStar,
  onToggleLearned,
  onCopyLatex,
  onSaveNote,
  onCopyDeepLink,
  onPinCard,
  onUnpinCard,
  onUnpinAll,
  onToggleMinimizePin,
  onBringPinnedCardToFront,
  onStartDragPin,
  onStartResizePin,
}: PracticeWorkspaceProps) {
  if (hidden) {
    return null;
  }

  const termPracticeCatalog = getPracticeCatalogForTerm(activeTermConfig);

  if (termPracticeCatalog.length === 0) {
    return (
      <WorkspaceErrorBoundary fallbackLabel="Practice Workspace (#pracroot)">
        <main
          id="pracroot"
          className="practice-workspace"
          hidden={hidden}
        >
          <div className="search-empty-state" role="status">
            <div className="ntype-badge">
              [:: {activeTermConfig.compactCode} // PRACTICE MODULES PENDING ::]
            </div>
            <p style={{ margin: 0, color: 'var(--text-primary)', fontSize: 'var(--fs-md)', fontWeight: 600 }}>
              Practice problem sets for {activeTermConfig.compactCode} have not been added yet.
            </p>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 'var(--fs-base)', maxWidth: 480 }}>
              Use the Formulas and Theorems &amp; Definitions tabs to review available {activeTermConfig.compactCode} courses while practice sets are being compiled.
            </p>
            <button
              type="button"
              className="sb-btn"
              onClick={() => onOpenCourseFormulas('ALL')}
            >
              [RETURN TO FORMULAS]
            </button>
          </div>
        </main>
      </WorkspaceErrorBoundary>
    );
  }

  return (
    <WorkspaceErrorBoundary fallbackLabel="Practice Workspace (#pracroot)">
      <main
        id="pracroot"
        className="practice-workspace"
        hidden={hidden}
      >
        <div className="practice-toolbar" data-c={practiceCourse}>
          <div
            className="practice-course-bar"
            id="practiceCourseBar"
            role="tablist"
            aria-label="Practice Course Tabs"
          >
            {termPracticeCatalog.map((group) => {
              const isCourseActive = practiceCourse === group.course;
              return (
                <button
                  key={group.course}
                  type="button"
                  role="tab"
                  data-c={group.course}
                  aria-selected={isCourseActive}
                  className={`practice-course-btn${isCourseActive ? ' active' : ''}`}
                  onClick={() => onSelectCourse(group.course)}
                >
                  <span className="practice-course-badge">{group.badge}</span>
                  <span className="practice-course-count">{group.modules.length}</span>
                </button>
              );
            })}
          </div>
          {practiceModules.length > 0 ? (
            <div
              className="practice-module-bar"
              id="practiceModuleBar"
              data-c={practiceCourse}
              role="tablist"
              aria-label="Course Practice Modules"
            >
              {practiceModules.map((mod) => {
                const isModActive = activePracticeModule?.id === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    role="tab"
                    aria-selected={isModActive}
                    data-mod-id={mod.id}
                    className={`practice-mod-btn${isModActive ? ' active' : ''}`}
                    onClick={() => onSelectPracticeModule(mod.id)}
                  >
                    <span>{mod.title}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
        {activePracticeModule ? (
          <div
            className="practice-slot-card"
            id="practiceSlotCard"
            data-c={activePracticeModule.course}
          >
            <div className="practice-slot-header">
              <div className="practice-slot-heading-bar">
                <span className="practice-slot-course-tag">
                  {activePracticeModule.courseBadge}
                </span>
                <h2 className="practice-slot-title">
                  {activePracticeModule.title}
                </h2>
                <span className="practice-slot-sep" aria-hidden="true">
                  ·
                </span>
                <p className="practice-slot-subtitle">
                  {activePracticeModule.subtitle}
                </p>
              </div>
            </div>

            <div
              ref={fullscreenWrapperRef}
              id="practiceViewerShell"
              className={`practice-viewer-shell${isPdfFullscreen ? ' is-fullscreen' : ''}${
                !activePracticeModule.pdfUrl ? ' is-pending' : ''
              }`}
              onMouseMove={(e) => {
                if (isPdfFullscreen && !fsHudPointerTop && e.clientY <= 22) {
                  onSetFsHudPointerTop(true);
                }
              }}
            >
              {isPdfFullscreen ? (
                <div
                  className="fs-top-hover-sensor"
                  id="fsTopHoverSensor"
                  onMouseEnter={() => {
                    if (!fsHudPointerTop) onSetFsHudPointerTop(true);
                  }}
                >
                  {!fsHudOpen ? (
                    <button
                      type="button"
                      id="fsHudPullTab"
                      className="fs-hud-pull-tab"
                      aria-label="Open Quick-Glance Search HUD"
                      data-tip="Open Quick Glance (/)"
                      data-tip-tone="course"
                      onClick={() => {
                        onSetFsHudPointerTop(true);
                        window.requestAnimationFrame(() => {
                          fsSearchInputRef.current?.focus();
                        });
                      }}
                    >
                      <span>QUICK GLANCE</span>
                      <span className="fs-hud-pull-key">/</span>
                      {pinnedCards.length > 0 ? (
                        <span className="fs-hud-pull-pins">
                          {pinnedCards.length} pinned
                        </span>
                      ) : null}
                    </button>
                  ) : null}
                </div>
              ) : null}

              <div
                ref={fsSearchHudRef}
                className={`fs-search-hud${fsHudOpen ? ' open' : ''}${isResizingHud ? ' is-resizing' : ''}`}
                id="fsSearchHud"
                role="region"
                aria-label="Fullscreen Quick-Glance Formula and Theorem Search HUD"
                style={{ height: `${hudHeightPx}px` }}
                onMouseEnter={() => {
                  if (!fsHudHovered) onSetFsHudHovered(true);
                }}
                onMouseMove={() => {
                  if (!fsHudHovered) onSetFsHudHovered(true);
                }}
                onMouseLeave={() => {
                  if (isResizingHud) return;
                  onSetFsHudHovered(false);
                  if (!fsSearchFocused) {
                    onSetFsHudPointerTop(false);
                  }
                }}
              >
                <div className="fs-hud-header">
                  <div className="fs-hud-header-left">
                    <span className="fs-hud-title">QUICK GLANCE</span>
                    <div
                      className="fs-hud-scope-strip"
                      role="group"
                      aria-label="HUD Search Scope"
                    >
                      {(['ALL', 'FM', 'THM'] as const).map((scMode) => (
                        <button
                          key={scMode}
                          type="button"
                          className={`fs-hud-scope-btn${hudScope === scMode ? ' active' : ''}`}
                          data-hud-scope={scMode}
                          aria-pressed={hudScope === scMode}
                          data-tip={
                            scMode === 'ALL'
                              ? 'Show formulas and theorems'
                              : scMode === 'FM'
                              ? 'Show formulas only'
                              : 'Show theorems only'
                          }
                          data-tip-tone="course"
                          onClick={() => onSetHudScope(scMode)}
                        >
                          {scMode === 'ALL'
                            ? 'All'
                            : scMode === 'FM'
                            ? 'Formulas'
                            : 'Theorems'}
                        </button>
                      ))}
                    </div>
                    {peekedSection && hudQuery.trim().length > 0 ? (
                      <button
                        type="button"
                        id="btnBackToHudResults"
                        className="fs-hud-back-btn"
                        data-tip="Return to search results"
                        data-tip-tone="course"
                        onClick={() => onSetPeekTopicId(null)}
                      >
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 16 16"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M10 3.5L5.5 8L10 12.5" />
                        </svg>
                        <span>Back to results</span>
                      </button>
                    ) : null}
                  </div>

                  <div className="fs-hud-header-mid">
                    <div
                      className="fs-hud-shortcuts-strip"
                      role="group"
                      aria-label="Quick search shortcuts"
                    >
                      {quickShortcuts.map((sc) => {
                        const isShortcutActive =
                          hudQuery.trim().toLowerCase() === sc.toLowerCase();
                        return (
                          <button
                            key={sc}
                            type="button"
                            className={`fs-hud-shortcut-pill${isShortcutActive ? ' active' : ''}`}
                            data-tip={`Search "${sc}"`}
                            data-tip-tone="course"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              onSetHudQuery(sc);
                              onSetPeekTopicId(null);
                              onRecordSearchHistory(sc);
                            }}
                          >
                            {sc}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="fs-hud-header-right">
                    {pinnedCards.length > 0 ? (
                      <button
                        type="button"
                        id="fsUnpinAllBtn"
                        className="fs-hud-unpin-all-btn"
                        data-tip="Remove all pinned cards"
                        data-tip-tone="danger"
                        onClick={onUnpinAll}
                      >
                        Unpin all · {pinnedCards.length}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      id="fsHudCloseBtn"
                      className="fs-hud-close-btn"
                      aria-label="Hide panel"
                      data-tip="Hide panel (Esc)"
                      data-tip-tone="neutral"
                      onClick={onRetractHud}
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 14 14"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M3.25 3.25L10.75 10.75M10.75 3.25L3.25 10.75"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                      </svg>
                    </button>
                  </div>
                </div>

                <div
                  className={`search-wrap fs-hud-search-wrap${hudQuery.trim().length > 0 ? ' has-query' : ''}${
                    hudDisplayedCards.length === 0 ? ' zero-match' : ''
                  }`}
                  role="search"
                >
                  <input
                    ref={fsSearchInputRef}
                    type="search"
                    id="fsFmq"
                    maxLength={120}
                    value={hudQuery}
                    onFocus={() => onSetFsSearchFocused(true)}
                    onBlur={() => onSetFsSearchFocused(false)}
                    onChange={(e) => {
                      onSetHudQuery(e.target.value);
                      if (peekTopicId) {
                        onSetPeekTopicId(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && hudQuery.trim().length >= 2) {
                        onRecordSearchHistory(hudQuery);
                      }
                    }}
                    placeholder="Search formulas, theories or definitions"
                    aria-label="Search formulas, theories or definitions in-place"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <span className="search-right-meta">
                    <button
                      type="button"
                      className="fs-search-clear-btn"
                      aria-label="Clear search"
                      data-tip="Clear"
                      data-tip-tone="neutral"
                      hidden={hudQuery.length === 0}
                      onClick={() => {
                        onSetHudQuery('');
                        onSetPeekTopicId(null);
                        fsSearchInputRef.current?.focus();
                      }}
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 14 14"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M3.25 3.25L10.75 10.75M10.75 3.25L3.25 10.75"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                        />
                      </svg>
                    </button>
                    <span className="fmstat fs-hud-count-pill" role="status" aria-live="polite">
                      {hudDisplayedCards.length} shown
                    </span>
                  </span>
                </div>

                <div className="fs-topic-toolbar">
                  <button
                    type="button"
                    className={`fs-scope-toggle-pill${hudCourseScope === 'ALL' ? ' active' : ''}`}
                    onClick={onToggleHudCourseScope}
                    data-tip={
                      hudCourseScope === 'COURSE'
                        ? 'Switch to all courses'
                        : `Filter to ${activePracticeModule.courseBadge}`
                    }
                    data-tip-tone="course"
                  >
                    {hudCourseScope === 'COURSE'
                      ? `${activePracticeModule.courseBadge} · ${hudCourseSections.length}`
                      : `All courses · ${hudCourseSections.length}`}
                  </button>

                  <div className="fs-topic-scroll-btns">
                    <button
                      type="button"
                      className="fs-topic-scroll-btn"
                      aria-label="Scroll topics left"
                      data-tip="Scroll topics left"
                      data-tip-tone="neutral"
                      onClick={() => {
                        fsTopicStripRef.current?.scrollBy({ left: -320, behavior: 'smooth' });
                      }}
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M10 3.5L5.5 8L10 12.5" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="fs-topic-scroll-btn"
                      aria-label="Scroll topics right"
                      data-tip="Scroll topics right"
                      data-tip-tone="neutral"
                      onClick={() => {
                        fsTopicStripRef.current?.scrollBy({ left: 320, behavior: 'smooth' });
                      }}
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M6 3.5L10.5 8L6 12.5" />
                      </svg>
                    </button>
                  </div>

                  <div
                    ref={fsTopicStripRef}
                    className="fs-topic-pills-strip"
                    role="toolbar"
                    aria-label="Course Topic Quick Peek Pills"
                    onWheel={(e) => {
                      if (e.deltaY !== 0) {
                        e.currentTarget.scrollLeft += e.deltaY;
                      }
                    }}
                  >
                    <button
                      type="button"
                      className={`fs-topic-pill${peekTopicId === null ? ' active' : ''}`}
                      data-peek-topic="ALL"
                      data-tip="Show all topics in current scope"
                      data-tip-tone="course"
                      onClick={() => onSetPeekTopicId(null)}
                    >
                      <span className="fs-topic-pill-title">All Topics</span>
                      <span className="fs-topic-pill-count">{hudTotalCourseCardsCount}</span>
                    </button>
                    {hudCourseSections.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        className={`fs-topic-pill${peekTopicId === sec.id ? ' active' : ''}`}
                        data-peek-topic={sec.id}
                        data-tip={`${sec.course} · ${sec.title}`}
                        data-tip-tone="course"
                        onClick={() =>
                          onSetPeekTopicId((prev) => (prev === sec.id ? null : sec.id))
                        }
                      >
                        {hudCourseScope === 'ALL' ? (
                          <span className="fs-topic-pill-course">{sec.course}</span>
                        ) : null}
                        <span className="fs-topic-pill-title">{sec.title}</span>
                        <span className="fs-topic-pill-count">{sec.cards.length}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  ref={fsHudResultsRef}
                  className="fs-hud-results"
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 240) {
                      onLoadMoreHudCards(18);
                    }
                  }}
                >
                  {hudVisibleCards.length > 0 ? (
                    <div className="fmgrid">
                      {hudVisibleCards.map((card, idx) => {
                        const rawWide = Boolean(cardLayoutMetaById.get(card.id)?.isWide);
                        const effectiveIsWide =
                          rawWide || hudRowLayout.promotedWideIds.has(card.id);

                        return (
                          <FormulaCardView
                            key={`hud-${card.id}`}
                            card={card}
                            cardIndex={idx + 1}
                            isWide={effectiveIsWide}
                            isHudMode={true}
                            showTopicTag={isPdfFullscreen && peekTopicId === null}
                            topicTitle={topicTitleById.get(card.topicId)}
                            isLearned={Boolean(persisted.learned[card.id])}
                            isStarred={Boolean(persisted.starred[card.id])}
                            noteText={persisted.notes?.[card.id] || ''}
                            isKeyboardActive={idx === activeHudNavIndex}
                            isHidden={false}
                            selfTest={Boolean(persisted.selfTest)}
                            hideContext={true}
                            onToggleStar={onToggleStar}
                            onToggleLearned={onToggleLearned}
                            onCopyLatex={onCopyLatex}
                            onSaveNote={onSaveNote}
                            onCopyDeepLink={onCopyDeepLink}
                            onPeekTopic={
                              peekTopicId === card.topicId
                                ? undefined
                                : (tId) => onSetPeekTopicId(tId)
                            }
                            onPinCard={onPinCard}
                            isPinned={pinnedCards.some((p) => p.id === card.id)}
                            highlightTokens={hudTokens.length > 0 ? hudTokens : undefined}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div className="fs-hud-empty">
                      <span>No matching cards found in this scope.</span>
                    </div>
                  )}
                  {hudVisibleCards.length < hudDisplayedCards.length ? (
                    <div className="fs-hud-load-more-wrap">
                      <button
                        type="button"
                        className="fs-hud-load-more-btn"
                        data-tip="Load next 24 cards"
                        data-tip-tone="course"
                        onClick={() => onLoadMoreHudCards(24)}
                      >
                        Show more cards · {hudVisibleCards.length} of {hudDisplayedCards.length}
                      </button>
                    </div>
                  ) : null}
                </div>

                <div
                  id="fsHudResizeHandle"
                  className={`fs-hud-resize-handle${isResizingHud ? ' active' : ''}`}
                  role="separator"
                  aria-orientation="horizontal"
                  aria-label="Drag bottom edge to increase or decrease HUD height (double-click to reset)"
                  data-tip="Drag to resize · Double-click to reset"
                  data-tip-tone="neutral"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onStartResizingHud();
                  }}
                  onDoubleClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onResetHudHeight();
                  }}
                >
                  <span className="fs-hud-resize-grip" aria-hidden="true" />
                </div>
              </div>

              {pinnedCards.length > 0 ? (
                <aside
                  className="fs-pinned-dock"
                  id="fsPinnedDock"
                  aria-label="Pinned Reference Cards"
                >
                  {pinnedCards.map((pCard, pIdx) => {
                    const layout =
                      pinnedLayouts[pCard.id] ??
                      createInitialPinnedLayout(
                        pIdx,
                        typeof window !== 'undefined' ? window.innerWidth : 1440,
                        typeof window !== 'undefined' ? window.innerHeight : 900,
                        10010,
                        estimatePinnedCardSize({
                          rawLatex: pCard.rawLatex,
                          codeContent: pCard.codeContent,
                          htmlContent: pCard.htmlContent,
                          hasSteps: Boolean(pCard.steps && pCard.steps.length > 0),
                          isWide: Boolean(cardLayoutMetaById.get(pCard.id)?.isWide),
                        })
                      );
                    const isMin = Boolean(minimizedPinnedIds[pCard.id]);
                    const sizeMode = getPinnedCardSizeMode(
                      layout.width,
                      layout.height,
                      isMin
                    );
                    const isInteractingThis =
                      pinInteraction?.cardId === pCard.id;
                    const isPureFormulaPin = Boolean(
                      pCard.rawLatex && !pCard.codeContent && !pCard.htmlContent
                    );
                    const isDenseFormulaPin = Boolean(
                      isPureFormulaPin &&
                        ((pCard.rawLatex?.length ?? 0) > 85 ||
                          /\\\\|\\begin\{(cases|aligned|align|matrix|pmatrix|bmatrix|vmatrix|array)\}/.test(
                            pCard.rawLatex ?? ''
                          ))
                    );
                    const isCodeStagePin = Boolean(
                      pCard.codeContent && !pCard.rawLatex && !pCard.htmlContent
                    );
                    const pinCopyPayload =
                      pCard.copyText ??
                      (pCard.rawLatex || pCard.codeContent || pCard.title);
                    return (
                      <div
                        key={`pin-${pCard.id}`}
                        ref={(el) => {
                          pinnedCardDomRefs.current[pCard.id] = el;
                        }}
                        className={`fs-pinned-card mode-${sizeMode}${
                          isPureFormulaPin ? ' is-formula-stage' : ''
                        }${isDenseFormulaPin ? ' is-dense-formula' : ''}${
                          isCodeStagePin ? ' is-code-stage' : ''
                        }${isInteractingThis ? ' is-interacting' : ''}`}
                        data-c={pCard.course}
                        data-pinned-id={pCard.id}
                        data-size-mode={sizeMode}
                        onMouseDown={() => onBringPinnedCardToFront(pCard.id)}
                        style={{
                          left: 0,
                          top: 0,
                          width: `${layout.width}px`,
                          height: `${layout.height}px`,
                          transform: `translate3d(${layout.x}px, ${layout.y}px, 0)`,
                          transformOrigin: '0 0',
                          zIndex: layout.zIndex,
                        }}
                      >
                        {sizeMode !== 'formula-only' ? (
                          <div
                            className="fs-pinned-header"
                            onMouseDown={(e) => onStartDragPin(e, pCard.id, layout)}
                            onDoubleClick={(e) => {
                              if ((e.target as HTMLElement).closest('button')) return;
                              onToggleMinimizePin(pCard.id);
                            }}
                            data-tip="Drag to move · Double-click to shrink"
                            data-tip-tone="neutral"
                          >
                            <div className="fs-pinned-title">
                              <span className="fs-pinned-course-badge">
                                {pCard.course}
                              </span>
                              <SecondaryMathText
                                className=""
                                as="span"
                                content={pCard.title}
                                highlightTokens={
                                  hudTokens.length > 0 ? hudTokens : undefined
                                }
                              />
                            </div>
                            <div className="fs-pinned-actions">
                              <button
                                type="button"
                                className="fs-pin-icon-btn"
                                aria-label={`Copy ${pCard.title}`}
                                data-tip="Copy to clipboard"
                                data-tip-tone="neutral"
                                onClick={() => onCopyLatex(pinCopyPayload)}
                              >
                                <svg
                                  width="13"
                                  height="13"
                                  viewBox="0 0 16 16"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
                                  <path d="M10.5 3.5V3a1.5 1.5 0 0 0-1.5-1.5H3A1.5 1.5 0 0 0 1.5 3v6A1.5 1.5 0 0 0 3 10.5h.5" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                className="fs-pin-icon-btn"
                                aria-label={`Shrink ${pCard.title} to formula only`}
                                data-tip="Formula-only view"
                                data-tip-tone="neutral"
                                onClick={() => onToggleMinimizePin(pCard.id)}
                              >
                                <svg
                                  width="13"
                                  height="13"
                                  viewBox="0 0 16 16"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.65"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <path d="M4 9.5L8 5.5L12 9.5" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                className="fs-pin-icon-btn is-danger"
                                aria-label={`Unpin ${pCard.title}`}
                                data-tip="Unpin card"
                                data-tip-tone="danger"
                                onClick={() => onUnpinCard(pCard.id)}
                              >
                                <svg
                                  width="13"
                                  height="13"
                                  viewBox="0 0 14 14"
                                  fill="none"
                                  aria-hidden="true"
                                >
                                  <path
                                    d="M3.25 3.25L10.75 10.75M10.75 3.25L3.25 10.75"
                                    stroke="currentColor"
                                    strokeWidth="1.6"
                                    strokeLinecap="round"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="fs-pinned-formula-only-actions">
                            <button
                              type="button"
                              className="fs-pin-icon-btn"
                              aria-label={`Expand pinned card ${pCard.title}`}
                              data-tip="Expand card"
                              data-tip-tone="neutral"
                              onClick={() => onToggleMinimizePin(pCard.id)}
                            >
                              <svg
                                width="13"
                                height="13"
                                viewBox="0 0 16 16"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.65"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M4 6.5L8 10.5L12 6.5" />
                              </svg>
                            </button>
                            <button
                              type="button"
                              className="fs-pin-icon-btn is-danger"
                              aria-label={`Unpin ${pCard.title}`}
                              data-tip="Unpin card"
                              data-tip-tone="danger"
                              onClick={() => onUnpinCard(pCard.id)}
                            >
                              <svg
                                width="13"
                                height="13"
                                viewBox="0 0 14 14"
                                fill="none"
                                aria-hidden="true"
                              >
                                <path
                                  d="M3.25 3.25L10.75 10.75M10.75 3.25L3.25 10.75"
                                  stroke="currentColor"
                                  strokeWidth="1.6"
                                  strokeLinecap="round"
                                />
                              </svg>
                            </button>
                          </div>
                        )}

                        <div
                          className="fs-pinned-body"
                          onMouseDown={
                            sizeMode === 'formula-only'
                              ? (e) => onStartDragPin(e, pCard.id, layout)
                              : undefined
                          }
                          data-tip={
                            sizeMode === 'formula-only'
                              ? 'Drag to move, or pull any edge to resize'
                              : undefined
                          }
                          data-tip-tone={sizeMode === 'formula-only' ? 'neutral' : undefined}
                        >
                          {pCard.htmlContent ? (
                            <SecondaryMathText
                              className="fmhtml"
                              content={pCard.htmlContent}
                              highlightTokens={
                                hudTokens.length > 0 ? hudTokens : undefined
                              }
                            />
                          ) : null}
                          {pCard.rawLatex ? (
                            <KatexMathBlock
                              latex={pCard.rawLatex}
                              displayMode={pCard.fmmDisplayMode ?? true}
                              highlightTokens={
                                hudTokens.length > 0 ? hudTokens : undefined
                              }
                            />
                          ) : null}
                          {pCard.codeContent ? (
                            <pre className="fmcode">
                              <code
                                dangerouslySetInnerHTML={{
                                  __html: highlightCppCodeToHtml(
                                    pCard.codeContent,
                                    hudTokens.length > 0 ? hudTokens : undefined
                                  ),
                                }}
                              />
                            </pre>
                          ) : null}
                          {sizeMode !== 'formula-only' &&
                          pCard.steps &&
                          pCard.steps.length > 0 ? (
                            <details className="fmd" style={{ marginTop: '4px' }}>
                              <summary>
                                <SecondaryMathText
                                  as="span"
                                  className="fmd-summary-text"
                                  content={
                                    pCard.stepsSummary ||
                                    'Proof & derivation steps'
                                  }
                                  highlightTokens={
                                    hudTokens.length > 0 ? hudTokens : undefined
                                  }
                                />
                                <span className="fmd-toggle" aria-hidden="true">
                                  <span className="fmd-toggle-label fmd-toggle-closed">Steps</span>
                                  <span className="fmd-toggle-label fmd-toggle-open">Hide</span>
                                  <svg
                                    className="fmd-chevron"
                                    width="13"
                                    height="13"
                                    viewBox="0 0 16 16"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.75"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <path d="M4 6l4 4 4-4" />
                                  </svg>
                                </span>
                              </summary>
                              <ol className="fmsteps">
                                {pCard.steps.map((stepHtml, sIdx) => (
                                  <SecondaryMathText
                                    key={`${pCard.id}-pin-step-${sIdx}`}
                                    as="li"
                                    className=""
                                    content={stepHtml}
                                    highlightTokens={
                                      hudTokens.length > 0 ? hudTokens : undefined
                                    }
                                  />
                                ))}
                              </ol>
                            </details>
                          ) : null}
                        </div>

                        {(['n', 's', 'e', 'w'] as const).map((edge) => (
                          <div
                            key={edge}
                            className={`fs-pin-resize-edge edge-${edge}`}
                            data-resize-dir={edge}
                            role="separator"
                            aria-orientation={
                              edge === 'n' || edge === 's' ? 'horizontal' : 'vertical'
                            }
                            aria-label={`Resize ${pCard.title} from ${edge.toUpperCase()} edge`}
                            data-tip="Drag to resize"
                            data-tip-tone="neutral"
                            onMouseDown={(e) =>
                              onStartResizePin(e, pCard.id, edge, layout)
                            }
                          />
                        ))}

                        {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                          <div
                            key={corner}
                            className={`fs-pin-resize-corner corner-${corner}`}
                            data-corner={corner}
                            data-resize-dir={corner}
                            role="separator"
                            aria-label={`Resize ${pCard.title} from ${corner.toUpperCase()} corner`}
                            data-tip="Drag to resize"
                            data-tip-tone="neutral"
                            onMouseDown={(e) =>
                              onStartResizePin(e, pCard.id, corner, layout)
                            }
                          />
                        ))}
                      </div>
                    );
                  })}
                </aside>
              ) : null}

              {activePracticeModule.pdfUrl ? (
                <PdfCanvasReader
                  pdfUrl={activePracticeModule.pdfUrl}
                  title={activePracticeModule.title}
                  isFullscreen={isPdfFullscreen}
                  onToggleFullscreen={
                    isPdfFullscreen ? onExitPdfFullscreen : onEnterPdfFullscreen
                  }
                  onStageClick={onRetractHud}
                  isHudOpen={fsHudOpen}
                  onToggleHud={() => {
                    if (fsHudOpen) {
                      onRetractHud();
                    } else {
                      onSetFsHudPointerTop(true);
                    }
                  }}
                />
              ) : (
                <div
                  className="practice-pending-stage"
                  onClick={onRetractHud}
                >
                  <div className="practice-pending-card">
                    <span className="practice-pending-label">MODULE PENDING</span>
                    <p className="practice-pending-desc">
                      Past-paper problem sets for {activePracticeModule.title} are being compiled. Review the matching syllabus topics while this set is prepared.
                    </p>
                    <div
                      className="practice-pending-topics"
                      aria-label={`Syllabus topics for ${activePracticeModule.courseBadge}`}
                    >
                      {fmSections
                        .filter((sec) => sec.course === activePracticeModule.course)
                        .slice(0, 6)
                        .map((sec) => (
                          <span key={sec.id} className="practice-pending-topic-chip">
                            {sec.title}
                          </span>
                        ))}
                    </div>
                    <button
                      type="button"
                      className="practice-pending-cta"
                      onClick={() => onOpenCourseFormulas(activePracticeModule.course)}
                    >
                      Open {activePracticeModule.courseBadge} formulas
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </main>
    </WorkspaceErrorBoundary>
  );
});
