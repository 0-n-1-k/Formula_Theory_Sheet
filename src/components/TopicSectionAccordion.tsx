import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TopicSectionRecord } from '../utils/contentParser';
import type { FormulaCardRecord } from '../utils/formulaSearch';
import type { CardVariant } from '../utils/theoremCardModel';
import { FormulaCardView } from './FormulaCardView';

/**
 * Parses `Freq: 5/5` into a numeric 1..5 score for visual dot meters.
 */
export function parseFreqScore(freqBadge?: string): number {
  if (!freqBadge) return 0;
  const m = freqBadge.match(/(\d)\s*\/\s*5/);
  return m ? Math.min(5, Math.max(0, Number(m[1]))) : 0;
}

/**
 * Detects legacy syllabus topics marked `0/5` or `0/5 (7/15)` so they render
 * as a clean matte `LEGACY` badge instead of 5 empty dots.
 */
export function parseLegacyFreqBadge(freqBadge?: string): {
  isLegacy: boolean;
  historicalRatio: string | null;
} {
  if (!freqBadge) return { isLegacy: false, historicalRatio: null };
  const cleaned = freqBadge.replace(/^Freq:\s*/i, '').trim();
  const m = cleaned.match(/^0\s*\/\s*5(?:\s*\((\d+\s*\/\s*\d+)\))?$/);
  if (!m) return { isLegacy: false, historicalRatio: null };
  return {
    isLegacy: true,
    historicalRatio: m[1] ? m[1].replace(/\s+/g, '') : null,
  };
}

export function computeGridRowLayout(
  items: ReadonlyArray<{ card: FormulaCardRecord; isWide: boolean }>
): {
  promotedWideIds: Set<string>;
} {
  const promotedWideIds = new Set<string>();

  let pendingLeftId: string | null = null;
  for (const item of items) {
    if (item.isWide) {
      if (pendingLeftId !== null) {
        promotedWideIds.add(pendingLeftId);
        pendingLeftId = null;
      }
    } else {
      if (pendingLeftId === null) {
        pendingLeftId = item.card.id;
      } else {
        pendingLeftId = null;
      }
    }
  }
  if (pendingLeftId !== null && items.length > 1) {
    promotedWideIds.add(pendingLeftId);
  }

  return { promotedWideIds };
}

export interface VisibleSectionCardItem {
  card: FormulaCardRecord;
  isLearned: boolean;
  isStarred: boolean;
  isVisible: boolean;
  score: number;
  cardOrder: number;
  lengthScore: number;
  isWide: boolean;
}

export interface TopicSectionAccordionProps {
  section: TopicSectionRecord;
  visibleCards: VisibleSectionCardItem[];
  learnedInTopic: number;
  sectionHidden: boolean;
  isOpen: boolean;
  isIndexSelected: boolean;
  isContextMenuOpen?: boolean;
  isPrintTarget?: boolean;
  showCourseTag?: boolean;
  chapterIndex?: number;
  domId: string;
  keyPrefix: string;
  selfTest: boolean;
  notesMap?: Record<string, string>;
  deepLinkFlashCardId?: string;
  activeNavCardId?: string;
  highlightTokens?: readonly string[];
  resetNonce?: number;
  onToggleTopic: (topicId: string) => void;
  onOpenTopicContextMenu?: (
    section: TopicSectionRecord,
    anchorX: number,
    anchorY: number,
    source: 'mouse' | 'touch' | 'keyboard',
    triggerEl: HTMLElement | null
  ) => void;
  onToggleStar: (id: string) => void;
  onToggleLearned: (id: string, checked: boolean) => void;
  onCopyLatex: (latex: string) => void;
  onSaveNote: (id: string, note: string) => void;
  onCopyDeepLink: (card: FormulaCardRecord) => void;
  onOpenFocusCard?: (
    card: FormulaCardRecord,
    topicTitle: string,
    topicCards: ReadonlyArray<FormulaCardRecord>,
    cardVariant?: CardVariant
  ) => void;
}

export const TopicSectionAccordion = memo(function TopicSectionAccordion({
  section,
  visibleCards,
  learnedInTopic,
  sectionHidden,
  isOpen,
  isIndexSelected,
  isContextMenuOpen = false,
  isPrintTarget = false,
  showCourseTag = false,
  chapterIndex,
  domId,
  keyPrefix,
  selfTest,
  notesMap,
  deepLinkFlashCardId,
  activeNavCardId,
  highlightTokens,
  resetNonce = 0,
  onToggleTopic,
  onOpenTopicContextMenu,
  onToggleStar,
  onToggleLearned,
  onCopyLatex,
  onSaveNote,
  onCopyDeepLink,
  onOpenFocusCard,
}: TopicSectionAccordionProps) {
  const freqScore = useMemo(() => parseFreqScore(section.freqBadge), [section.freqBadge]);
  const legacyInfo = useMemo(
    () => parseLegacyFreqBadge(section.freqBadge),
    [section.freqBadge]
  );
  const totalCards = section.cards.length;
  const topicPct = totalCards > 0 ? Math.round((learnedInTopic / totalCards) * 100) : 0;

  const rowLayout = useMemo(() => computeGridRowLayout(visibleCards), [visibleCards]);

  const detailsRef = useRef<HTMLDetailsElement | null>(null);
  const needsImmediateHydration =
    isIndexSelected ||
    isPrintTarget ||
    Boolean(deepLinkFlashCardId) ||
    Boolean(activeNavCardId);
  const [isHydrated, setIsHydrated] = useState<boolean>(
    () => isOpen && needsImmediateHydration
  );

  useEffect(() => {
    if (!isOpen || sectionHidden) {
      setIsHydrated(false);
      return;
    }
    if (needsImmediateHydration) {
      setIsHydrated(true);
      return;
    }
    const el = detailsRef.current;
    if (!el || typeof window === 'undefined') {
      setIsHydrated(true);
      return;
    }

    const rect = el.getBoundingClientRect();
    const marginPx = 600;
    if (rect.top <= window.innerHeight + marginPx && rect.bottom >= -marginPx) {
      setIsHydrated(true);
      return;
    }

    if (typeof IntersectionObserver === 'undefined') {
      setIsHydrated(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsHydrated(true);
          observer.disconnect();
        }
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(el);

    const handleBeforePrint = () => {
      setIsHydrated(true);
      observer.disconnect();
    };
    window.addEventListener('beforeprint', handleBeforePrint);

    return () => {
      observer.disconnect();
      window.removeEventListener('beforeprint', handleBeforePrint);
    };
  }, [isOpen, sectionHidden, needsImmediateHydration]);

  const estimatedPlaceholderHeight = useMemo(() => {
    const rows = Math.max(1, Math.ceil(visibleCards.length / 2));
    return Math.min(rows * 240, 2200);
  }, [visibleCards.length]);

  const topicCardsList = useMemo(
    () => visibleCards.map((item) => item.card),
    [visibleCards]
  );

  const handleOpenCardFocus = useCallback(
    (card: FormulaCardRecord, variant?: CardVariant) => {
      onOpenFocusCard?.(card, section.title, topicCardsList, variant);
    },
    [onOpenFocusCard, section.title, topicCardsList]
  );

  const longPressTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickUntilRef = useRef<number>(0);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartRef.current = null;
  }, []);

  useEffect(() => clearLongPressTimer, [clearLongPressTimer]);

  return (
    <details
      ref={detailsRef}
      id={domId}
      data-c={section.course}
      style={
        {
          '--topic-pct': `${topicPct}%`,
          '--topic-progress-pct': `${topicPct}%`,
        } as React.CSSProperties
      }
      className={`fmt${isIndexSelected ? ' index-selected' : ''}${
        isContextMenuOpen ? ' is-context-active' : ''
      }${isPrintTarget ? ' is-print-target' : ''}${sectionHidden ? ' hidden' : ''}${
        freqScore === 5 ? ' is-high-yield' : ''
      }${legacyInfo.isLegacy ? ' is-legacy' : ''}${
        topicPct === 100 ? ' is-mastered' : ''
      }${topicPct > 0 ? ' has-progress' : ''}`}
      open={isOpen}
      hidden={sectionHidden}
    >
      <summary
        className={isContextMenuOpen ? 'context-menu-open' : undefined}
        onClick={(e) => {
          e.preventDefault();
          if (Date.now() < suppressClickUntilRef.current) {
            e.stopPropagation();
            return;
          }
          onToggleTopic(section.id);
        }}
        onContextMenu={(e) => {
          if (!onOpenTopicContextMenu) return;
          e.preventDefault();
          e.stopPropagation();
          onOpenTopicContextMenu(section, e.clientX, e.clientY, 'mouse', e.currentTarget);
        }}
        onTouchStart={(e) => {
          if (!onOpenTopicContextMenu || e.touches.length !== 1) return;
          clearLongPressTimer();
          const touch = e.touches[0];
          const startX = touch.clientX;
          const startY = touch.clientY;
          const summaryEl = e.currentTarget;
          touchStartRef.current = { x: startX, y: startY };
          longPressTimerRef.current = window.setTimeout(() => {
            longPressTimerRef.current = null;
            touchStartRef.current = null;
            suppressClickUntilRef.current = Date.now() + 550;
            try {
              navigator.vibrate?.(12);
            } catch {
              // Ignore unsupported vibration API
            }
            onOpenTopicContextMenu(section, startX, startY, 'touch', summaryEl);
          }, 480);
        }}
        onTouchMove={(e) => {
          if (!touchStartRef.current || e.touches.length !== 1) {
            clearLongPressTimer();
            return;
          }
          const touch = e.touches[0];
          const dx = touch.clientX - touchStartRef.current.x;
          const dy = touch.clientY - touchStartRef.current.y;
          if (Math.hypot(dx, dy) > 10) {
            clearLongPressTimer();
          }
        }}
        onTouchEnd={clearLongPressTimer}
        onTouchCancel={clearLongPressTimer}
        onKeyDown={(e) => {
          if (!onOpenTopicContextMenu) return;
          if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
            e.preventDefault();
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            onOpenTopicContextMenu(
              section,
              Math.round(rect.left + 24),
              Math.round(rect.bottom + 4),
              'keyboard',
              e.currentTarget
            );
          }
        }}
      >
        <span className="fmtt">
          <svg
            className="fmt-chevron"
            width="13"
            height="13"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M6 3.75L10.25 8L6 12.25"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {chapterIndex !== undefined ? (
            <span className="fmt-idx">{String(chapterIndex).padStart(2, '0')}</span>
          ) : null}
          {showCourseTag ? (
            <span className="fmt-course-tag">{section.course}</span>
          ) : null}
          <span className="fmt-title-text">{section.title}</span>
        </span>
        <span className="fmmeta">
          {section.freqBadge ? (
            legacyInfo.isLegacy ? (
              <span
                className="fmfreq is-legacy"
                data-tip={
                  legacyInfo.historicalRatio
                    ? `Legacy syllabus topic · 0/5 recent (${legacyInfo.historicalRatio} pre-OBE)`
                    : 'Legacy syllabus topic · 0/5 recent exams'
                }
                data-tip-tone="neutral"
              >
                <span className="freq-label">LEGACY</span>
              </span>
            ) : (
              <span
                className={`fmfreq freq-${freqScore}`}
                data-tip="Recent exam frequency (out of last 5 finals)"
                data-tip-tone={freqScore === 5 ? 'warn' : 'course'}
              >
                {freqScore > 0 ? (
                  <span className="freq-dots" aria-hidden="true">
                    {'●'.repeat(freqScore)}
                    {'○'.repeat(Math.max(0, 5 - freqScore))}
                  </span>
                ) : null}
                <span className="freq-label">
                  {section.freqBadge.replace(/^Freq:\s*/i, '')}
                </span>
              </span>
            )
          ) : null}
          {section.course !== 'GEN' ? (
            <span className="fmcnt">
              <span className="fmcnt-bar" aria-hidden="true">
                <span
                  className="fmcnt-fill"
                  style={{ width: `${topicPct}%` }}
                />
              </span>
              <span className="fmcnt-text">
                {learnedInTopic}/{totalCards}
              </span>
            </span>
          ) : null}
        </span>
      </summary>
      {isOpen && !sectionHidden ? (
        isHydrated ? (
          <div className="fmgrid fmt-body">
            {visibleCards.map(({ card, isLearned, isStarred, isWide }, idx) => {
              const effectiveIsWide = isWide || rowLayout.promotedWideIds.has(card.id);

              return (
                <FormulaCardView
                  key={`${keyPrefix}${card.id}`}
                  card={card}
                  cardIndex={idx + 1}
                  staggerIndex={idx < 8 ? idx : undefined}
                  isWide={effectiveIsWide}
                  isLearned={isLearned}
                  isStarred={isStarred}
                  noteText={notesMap?.[card.id] || ''}
                  isDeepLinkFlash={deepLinkFlashCardId === card.id}
                  isKeyboardActive={activeNavCardId === card.id}
                  isHidden={false}
                  selfTest={selfTest}
                  onToggleStar={onToggleStar}
                  onToggleLearned={onToggleLearned}
                  onCopyLatex={onCopyLatex}
                  onSaveNote={onSaveNote}
                  onCopyDeepLink={onCopyDeepLink}
                  onOpenFocus={onOpenFocusCard ? handleOpenCardFocus : undefined}
                  highlightTokens={highlightTokens}
                  cardVariant={keyPrefix.startsWith('thm') ? 'theorem' : undefined}
                  resetNonce={resetNonce}
                />
              );
            })}
          </div>
        ) : (
          <div
            className="fmgrid-placeholder"
            aria-hidden="true"
            style={{ minHeight: `${estimatedPlaceholderHeight}px` }}
          />
        )
      ) : null}
    </details>
  );
});
