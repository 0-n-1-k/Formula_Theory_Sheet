import React, { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormulaCardRecord } from '../utils/formulaSearch';
import { highlightCppCodeToHtml } from '../utils/mathParser';
import { extractValidExamTag } from '../utils/titleCleaner';
import { buildReportTypoUrl } from '../utils/activeRecall';
import { MAX_CARD_NOTE_LENGTH } from '../utils/storageSafety';
import { formatReadableLists } from '../utils/formatReadableLists';
import { normalizeCardPresentation, type CardVariant } from '../utils/theoremCardModel';
import { KatexMathBlock } from './math/KatexMathBlock';
import { SecondaryMathText } from './math/SecondaryMathText';

/**
 * Estimates vertical content length of a card for ascending layout sorting.
 */
export function computeCardLengthScore(card: FormulaCardRecord): number {
  let score = 0;
  if (card.rawLatex) {
    score += card.rawLatex.length * 1.4;
    const envLines = (card.rawLatex.match(/\\\\/g) || []).length;
    score += envLines * 65;
  }
  if (card.htmlContent) {
    score += card.htmlContent.length * 1.1;
    const tableRows = (card.htmlContent.match(/<tr[\s>]/gi) || []).length;
    const listItems = (card.htmlContent.match(/<li[\s>]/gi) || []).length;
    score += tableRows * 80 + listItems * 45;
  }
  if (card.codeContent) {
    const codeLines = card.codeContent.split('\n').length;
    score += codeLines * 42 + card.codeContent.length * 0.5;
  }
  if (card.bodyText) score += card.bodyText.length * 0.65;
  if (card.useText) score += card.useText.length * 0.65;
  if (card.note) score += card.note.length * 0.75;
  if (card.steps && card.steps.length > 0) {
    score += 45 + card.steps.length * 18;
  }
  return Math.round(score);
}

/**
 * Determines whether a card spans the full two-column grid width.
 */
export function shouldCardSpanFullWidth(card: FormulaCardRecord): boolean {
  if (card.htmlContent) {
    if (/<table[\s>]/i.test(card.htmlContent)) {
      const rows = (card.htmlContent.match(/<tr[\s>]/gi) || []).length;
      const cols = (card.htmlContent.match(/<th[\s>]/gi) || []).length;
      if (rows >= 4 || cols >= 4 || card.htmlContent.length > 620) return true;
    }
    const listItems = (card.htmlContent.match(/<li[\s>]/gi) || []).length;
    const paragraphs = (card.htmlContent.match(/<p[\s>]/gi) || []).length;
    const breaks = (card.htmlContent.match(/<br[\s/>]/gi) || []).length;
    if (listItems >= 6 || paragraphs >= 4 || breaks >= 6 || card.htmlContent.length >= 600) {
      return true;
    }
  }
  if (card.codeContent) {
    const lines = card.codeContent.split('\n');
    const maxLineLen = lines.reduce((m, l) => Math.max(m, l.length), 0);
    if (lines.length >= 12 || maxLineLen >= 68) return true;
  }
  if (card.rawLatex && card.rawLatex.length > 290) {
    return true;
  }
  if (card.steps && card.steps.length >= 10) {
    return true;
  }
  return false;
}

/**
 * Extracts trailing parenthetical exam year / reference metadata from a card title
 * so the main card title stays crisp and scannable while the year appears as a badge.
 */
export function splitCardTitleAndMeta(rawTitle: string): {
  mainTitle: string;
  metaTag: string | null;
} {
  const match = rawTitle.match(
    /^(.*?)\s*\(((?:19|20)\d{2}[^)]*)\)\s*$/i
  );
  if (match && match[1].trim().length > 0) {
    const validTag = extractValidExamTag(match[2].trim());
    if (validTag) {
      return {
        mainTitle: match[1].trim(),
        metaTag: validTag,
      };
    }
  }
  return { mainTitle: rawTitle, metaTag: null };
}

function textMatchesHighlightTokens(
  text: string | undefined,
  tokens: readonly string[] | undefined
): boolean {
  if (!text || !tokens || tokens.length === 0) return false;
  const lower = text.toLowerCase();
  return tokens.some((tok) => tok.length > 0 && lower.includes(tok.toLowerCase()));
}

interface ClampedSpecPodProps {
  podClassName: string;
  contentClassName: string;
  label: string;
  content: string;
  highlightTokens?: readonly string[];
  resetNonce: number;
  disableClamp?: boolean;
}

const ClampedSpecPod = memo(function ClampedSpecPod({
  podClassName,
  contentClassName,
  label,
  content,
  highlightTokens,
  resetNonce,
  disableClamp = false,
}: ClampedSpecPodProps) {
  const contentId = useId();
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isOverflowing, setIsOverflowing] = useState<boolean>(false);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const lastResetRef = useRef<number>(resetNonce);

  const forceExpanded = useMemo(
    () => disableClamp || textMatchesHighlightTokens(content, highlightTokens),
    [disableClamp, content, highlightTokens]
  );
  const effectiveExpanded = isExpanded || forceExpanded;

  useEffect(() => {
    if (lastResetRef.current === resetNonce) return;
    lastResetRef.current = resetNonce;
    setIsExpanded(false);
  }, [resetNonce]);

  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el || effectiveExpanded) return;

    const measure = () => {
      setIsOverflowing(el.scrollHeight > el.clientHeight + 2);
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [content, effectiveExpanded]);

  return (
    <div className={`fm-spec-pod ${podClassName}`}>
      <span className="fm-spec-label">{label}</span>
      <div
        id={contentId}
        ref={contentRef}
        className={`fm-spec-content${!effectiveExpanded ? ' is-clamped' : ''}`}
      >
        <SecondaryMathText
          className={contentClassName}
          content={content}
          highlightTokens={highlightTokens}
        />
      </div>
      {!forceExpanded && (isOverflowing || isExpanded) ? (
        <button
          type="button"
          className="fm-spec-more-btn"
          aria-expanded={isExpanded}
          aria-controls={contentId}
          aria-label={
            isExpanded
              ? `Show less ${label.toLowerCase()}`
              : `Show more ${label.toLowerCase()}`
          }
          onClick={(e) => {
            e.stopPropagation();
            setIsExpanded((prev) => !prev);
          }}
        >
          {isExpanded ? 'Less' : 'More'}
        </button>
      ) : null}
    </div>
  );
});

export interface FormulaCardViewProps {
  card: FormulaCardRecord;
  cardIndex?: number;
  staggerIndex?: number;
  isWide?: boolean;
  isLearned: boolean;
  isStarred: boolean;
  noteText?: string;
  isHidden?: boolean;
  selfTest?: boolean;
  isDeepLinkFlash?: boolean;
  isKeyboardActive?: boolean;
  onToggleStar: (id: string) => void;
  onToggleLearned: (id: string, checked: boolean) => void;
  onCopyLatex: (latex: string) => void;
  onSaveNote?: (id: string, note: string) => void;
  onCopyDeepLink?: (card: FormulaCardRecord) => void;
  onPeekTopic?: (topicId: string) => void;
  onPinCard?: (card: FormulaCardRecord) => void;
  isPinned?: boolean;
  isHudMode?: boolean;
  hideContext?: boolean;
  topicTitle?: string;
  showTopicTag?: boolean;
  highlightTokens?: readonly string[];
  /** Explicit card presentation variant (defaults to auto-detection from card metadata). */
  cardVariant?: CardVariant;
  /** Render inside the Focus Reader Modal (unclamped pods + readable numbered lists). */
  isFocusMode?: boolean;
  /** Invoked when the user clicks a non-interactive region of a grid card to open Focus Reader. */
  onOpenFocus?: (card: FormulaCardRecord, cardVariant?: CardVariant) => void;
  /** Increment to collapse the Steps and Note panels through React state. */
  resetNonce?: number;
}

export const FormulaCardView = memo(function FormulaCardView({
  card,
  cardIndex,
  staggerIndex,
  isWide = false,
  isLearned,
  isStarred,
  noteText = '',
  isHidden = false,
  selfTest = false,
  isDeepLinkFlash = false,
  isKeyboardActive = false,
  onToggleStar,
  onToggleLearned,
  onCopyLatex,
  onSaveNote,
  onCopyDeepLink,
  onPeekTopic,
  onPinCard,
  isPinned = false,
  isHudMode = false,
  hideContext = false,
  topicTitle,
  showTopicTag = false,
  highlightTokens,
  cardVariant,
  isFocusMode = false,
  onOpenFocus,
  resetNonce = 0,
}: FormulaCardViewProps) {
  const cardUid = useId();
  const [isRevealed, setIsRevealed] = useState<boolean>(false);
  const [statementRevealed, setStatementRevealed] = useState<boolean>(false);
  const [formulaRevealed, setFormulaRevealed] = useState<boolean>(false);
  const [cardNoteOpen, setCardNoteOpen] = useState<boolean>(false);
  const [stepsOpen, setStepsOpen] = useState<boolean>(false);
  const [noteOpen, setNoteOpen] = useState<boolean>(false);
  const [noteEditing, setNoteEditing] = useState<boolean>(false);
  const [noteDraft, setNoteDraft] = useState<string>(noteText);
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const copyPayload = card.copyText ?? (card.rawLatex || card.codeContent || card.title);
  const typeCls = card.cardTypeClass || 'tex';
  const hasHighlight = Boolean(highlightTokens && highlightTokens.length > 0);
  const activeHighlightTokens = hasHighlight ? highlightTokens : undefined;
  const hasNote = Boolean(noteText && noteText.trim().length > 0);
  const hasCardNote = !hideContext && Boolean(card.note);
  const hasSteps = Boolean(card.steps && card.steps.length > 0);

  const noteHasMatch = useMemo(
    () => hasCardNote && textMatchesHighlightTokens(card.note, activeHighlightTokens),
    [hasCardNote, card.note, activeHighlightTokens]
  );
  const stepsHasMatch = useMemo(
    () =>
      hasSteps &&
      Boolean(
        card.steps?.some((step) => textMatchesHighlightTokens(step, activeHighlightTokens)) ||
          textMatchesHighlightTokens(card.stepsSummary, activeHighlightTokens)
      ),
    [hasSteps, card.steps, card.stepsSummary, activeHighlightTokens]
  );
  const effectiveCardNoteOpen = cardNoteOpen || noteHasMatch;
  const effectiveStepsOpen = stepsOpen || stepsHasMatch;

  const presentation = useMemo(
    () => normalizeCardPresentation(card, cardVariant),
    [card, cardVariant]
  );

  useEffect(() => {
    setNoteDraft(noteText);
  }, [noteText]);

  const lastResetNonceRef = useRef<number>(resetNonce);
  useEffect(() => {
    if (lastResetNonceRef.current === resetNonce) return;
    lastResetNonceRef.current = resetNonce;
    setCardNoteOpen(false);
    setStepsOpen(false);
    setNoteOpen(false);
    setNoteEditing(false);
    setStatementRevealed(false);
    setFormulaRevealed(false);
  }, [resetNonce]);

  useEffect(() => {
    if (noteOpen && noteEditing) {
      const id = window.requestAnimationFrame(() => {
        noteTextareaRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [noteOpen, noteEditing]);

  const mainTitle = useMemo(() => {
    if (card.examTag) {
      return card.title;
    }
    return splitCardTitleAndMeta(card.title).mainTitle;
  }, [card.title, card.examTag]);

  const reportTypoHref = useMemo(
    () =>
      buildReportTypoUrl({
        cardId: card.id,
        course: card.course,
        topicTitle: topicTitle || card.topicTitle,
        cardTitle: card.title,
      }),
    [card.id, card.course, topicTitle, card.topicTitle, card.title]
  );

  useEffect(() => {
    if (!selfTest) {
      setIsRevealed(false);
      setStatementRevealed(false);
      setFormulaRevealed(false);
    }
  }, [selfTest]);

  const htmlMultiColClass = useMemo(() => {
    if (!isWide || !card.htmlContent) {
      return 'fmhtml';
    }
    const len = card.htmlContent.length;
    const liCount = (card.htmlContent.match(/<li[\s>]/gi) || []).length;
    const pCount = (card.htmlContent.match(/<p[\s>]/gi) || []).length;
    const tblCount = (card.htmlContent.match(/<table[\s>]/gi) || []).length;
    const trCount = (card.htmlContent.match(/<tr[\s>]/gi) || []).length;
    const brCount = (card.htmlContent.match(/<br\s*\/?>/gi) || []).length;

    const shouldMultiCol =
      liCount >= 6 ||
      tblCount >= 2 ||
      (tblCount >= 1 && trCount >= 12) ||
      pCount >= 3 ||
      (len >= 1800 && brCount >= 5);

    if (!shouldMultiCol) {
      return 'fmhtml';
    }
    if (liCount >= 14 || (tblCount === 0 && len >= 2200)) {
      return 'fmhtml fmhtml-cols fmhtml-cols-3';
    }
    return 'fmhtml fmhtml-cols';
  }, [isWide, card.htmlContent]);

  const isSelfTestActive =
    !isFocusMode &&
    (selfTest || (typeof document !== 'undefined' && document.body.classList.contains('self-test')));

  const handleCardClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (isSelfTestActive) {
        setIsRevealed((prev) => !prev);
        return;
      }
      if (isFocusMode || !onOpenFocus) return;

      // Ignore drag text selections so users can copy snippets freely
      if (typeof window !== 'undefined') {
        const sel = window.getSelection()?.toString().trim();
        if (sel && sel.length > 0) return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'button, a, input, label, textarea, select, .fm-disclosure-group, .fm-note-collapse'
        )
      ) {
        return;
      }

      onOpenFocus(card, presentation.isTheorem ? 'theorem' : 'formula');
    },
    [isSelfTestActive, isFocusMode, onOpenFocus, card, presentation.isTheorem]
  );

  const formattedStatementContent = useMemo(
    () =>
      presentation.statementContent && isFocusMode
        ? formatReadableLists(presentation.statementContent)
        : presentation.statementContent,
    [presentation.statementContent, isFocusMode]
  );

  const formattedCardNote = useMemo(
    () => (card.note && isFocusMode ? formatReadableLists(card.note) : card.note),
    [card.note, isFocusMode]
  );

  return (
    <div
      className={`fmi ${typeCls}${presentation.isTheorem ? ' is-theorem' : ''}${isFocusMode ? ' is-focus-mode' : ''}${!isFocusMode && onOpenFocus && !isSelfTestActive ? ' is-focusable' : ''}${isWide ? ' is-wide' : ''}${isStarred ? ' starred' : ''}${isLearned ? ' learned' : ''}${isRevealed ? ' revealed' : ''}${isHidden ? ' hidden' : ''}${isDeepLinkFlash ? ' deep-link-flash' : ''}${isKeyboardActive ? ' kb-active' : ''}`}
      data-k={card.id}
      data-s={card.keywords}
      hidden={isHidden}
      style={
        staggerIndex !== undefined
          ? ({ '--card-stagger': staggerIndex } as React.CSSProperties)
          : undefined
      }
      onClick={handleCardClick}
    >
      <div className="fmh">
        <div className="fmh-top">
          <span className="fmn-eyebrow">
            {cardIndex !== undefined ? (
              <span className="fm-idx-badge">
                #{String(cardIndex).padStart(2, '0')}
              </span>
            ) : null}
            {card.badge ? <span className="thty">{card.badge}</span> : null}
            {showTopicTag && topicTitle ? (
              <span className="fm-card-topic-tag">{topicTitle}</span>
            ) : null}
          </span>
          <span className="fmb">
            {onPeekTopic ? (
              <button
                type="button"
                className="fm-hud-btn fm-topic-btn"
                aria-label={`View all cards in topic for ${card.title}`}
                data-tip="View all cards in this topic"
                data-tip-tone="course"
                onClick={(e) => {
                  e.stopPropagation();
                  onPeekTopic(card.topicId);
                }}
              >
                Topic
              </button>
            ) : null}
            {onPinCard ? (
              <button
                type="button"
                className={`fm-hud-btn fm-pin-btn${isPinned ? ' on' : ''}`}
                aria-label={
                  isPinned
                    ? `Unpin ${card.title} from PDF`
                    : `Pin ${card.title} onto PDF`
                }
                aria-pressed={isPinned}
                data-tip={isPinned ? 'Unpin card' : 'Pin onto PDF'}
                data-tip-tone="course"
                onClick={(e) => {
                  e.stopPropagation();
                  onPinCard(card);
                }}
              >
                <svg
                  className="fm-pin-icon"
                  width="12"
                  height="12"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9.8 2.2L13.8 6.2L12.1 7.9L10.9 7.5L8.2 10.2L8.7 12.1L7.3 13.5L4.9 11.1L2.2 13.8" />
                  <path d="M4.9 11.1L2.5 8.7L3.9 7.3L5.8 7.8L8.5 5.1L8.1 3.9L9.8 2.2" />
                </svg>
                <span>{isPinned ? 'Pinned' : 'Pin'}</span>
              </button>
            ) : null}
            {onSaveNote ? (
              <button
                type="button"
                className={`fm-note-btn${hasNote ? ' has-note' : ''}${noteOpen ? ' is-open' : ''}`}
                aria-expanded={noteOpen}
                aria-label={
                  noteOpen
                    ? `Hide personal note for ${card.title}`
                    : hasNote
                    ? `Show personal note for ${card.title}`
                    : `Add personal note for ${card.title}`
                }
                data-tip={noteOpen ? 'Hide note' : hasNote ? 'View your note' : 'Add a personal note'}
                data-tip-tone="course"
                onClick={(e) => {
                  e.stopPropagation();
                  if (noteOpen) {
                    setNoteOpen(false);
                    setNoteEditing(false);
                  } else if (hasNote) {
                    setNoteOpen(true);
                    setNoteEditing(false);
                  } else {
                    setNoteDraft('');
                    setNoteOpen(true);
                    setNoteEditing(true);
                  }
                }}
              >
                <span className="note-led" aria-hidden="true" />
                <span>NOTE</span>
              </button>
            ) : null}
            <button
              type="button"
              className={`fmst${isStarred ? ' on' : ''}`}
              aria-label={isStarred ? `Remove star from ${card.title}` : `Star ${card.title}`}
              aria-pressed={isStarred}
              data-tip={isStarred ? 'Remove star' : 'Star for later'}
              data-tip-tone="course"
              onClick={(e) => {
                e.stopPropagation();
                onToggleStar(card.id);
              }}
            >
              {isStarred ? 'STARRED' : 'Star'}
            </button>
            {card.course !== 'GEN' ? (
              <label
                className="fml"
                aria-label={`Mark ${card.title} as learned`}
                data-tip={isLearned ? 'Mark as not learned yet' : 'Mark as learned'}
                data-tip-tone="course"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  className="fmck"
                  checked={isLearned}
                  aria-label={`Learned status for ${card.title}`}
                  onChange={(e) => onToggleLearned(card.id, e.target.checked)}
                />{' '}
                learned
              </label>
            ) : null}
            <span className="fmb-divider" aria-hidden="true" />
            <button
              type="button"
              className="fmcp"
              aria-label={`Copy LaTeX for ${card.title}`}
              data-tip="Copy to clipboard"
              data-tip-tone="neutral"
              data-t={copyPayload}
              onClick={(e) => {
                e.stopPropagation();
                onCopyLatex(copyPayload);
              }}
            >
              Copy
            </button>
            {!isHudMode ? (
              <span className="fmh-corner-actions">
                {onCopyDeepLink ? (
                  <button
                    type="button"
                    className="fmlink-btn"
                    aria-label="Copy direct link"
                    data-tip="Copy direct link"
                    data-tip-tone="neutral"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCopyDeepLink(card);
                    }}
                  >
                    <svg
                      className="fmlink-icon"
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M10 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-3" />
                      <path d="M16 3l5 5-5 5" />
                      <path d="M21 8h-6.5a6.5 6.5 0 0 0-6.5 6.5V16" />
                    </svg>
                  </button>
                ) : null}
                <a
                  href={reportTypoHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fmtypo"
                  aria-label="Report Problem"
                  data-tip="Report Problem"
                  data-tip-tone="warn"
                  onClick={(e) => e.stopPropagation()}
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13.2" />
                    <circle cx="12" cy="17" r="0.85" fill="currentColor" stroke="none" />
                  </svg>
                </a>
              </span>
            ) : null}
          </span>
        </div>
        <h3 className="fmh-title">
          <SecondaryMathText
            className="fmn-title-text"
            as="span"
            content={mainTitle}
            highlightTokens={activeHighlightTokens}
          />
        </h3>
      </div>
      <div className="fmbody">
        {formattedStatementContent ? (
          <div
            className={`fm-statement${statementRevealed || isRevealed ? ' is-revealed' : ''}`}
            role={isSelfTestActive ? 'button' : undefined}
            tabIndex={isSelfTestActive ? 0 : undefined}
            aria-label={
              isSelfTestActive
                ? statementRevealed || isRevealed
                  ? `Hide statement for ${card.title}`
                  : `Reveal statement for ${card.title}`
                : undefined
            }
            onClick={(e) => {
              if (!isSelfTestActive) return;
              e.stopPropagation();
              setStatementRevealed((prev) => !prev);
            }}
            onKeyDown={(e) => {
              if (!isSelfTestActive) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                setStatementRevealed((prev) => !prev);
              }
            }}
          >
            {presentation.statementEyebrow ? (
              <span className="fm-statement-eyebrow">{presentation.statementEyebrow}</span>
            ) : null}
            {presentation.statementLeadIn ? (
              <div className="fm-statement-text">
                <span className="fm-statement-lead">{presentation.statementLeadIn} </span>
                <SecondaryMathText
                  as="span"
                  className="fm-statement-inline"
                  content={formattedStatementContent}
                  highlightTokens={activeHighlightTokens}
                />
              </div>
            ) : (
              <SecondaryMathText
                className={`fm-statement-text ${htmlMultiColClass}`}
                content={formattedStatementContent}
                highlightTokens={activeHighlightTokens}
              />
            )}
          </div>
        ) : null}
        {presentation.formulaHtmlContent ? (
          <div
            className={`fm-math-stage${formulaRevealed || isRevealed ? ' is-revealed' : ''}`}
            role={isSelfTestActive ? 'button' : undefined}
            tabIndex={isSelfTestActive ? 0 : undefined}
            onClick={(e) => {
              if (!isSelfTestActive) return;
              e.stopPropagation();
              setFormulaRevealed((prev) => !prev);
            }}
            onKeyDown={(e) => {
              if (!isSelfTestActive) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                setFormulaRevealed((prev) => !prev);
              }
            }}
          >
            <SecondaryMathText
              className={htmlMultiColClass}
              content={presentation.formulaHtmlContent}
              highlightTokens={activeHighlightTokens}
            />
          </div>
        ) : null}
        {card.rawLatex ? (
          <div
            className={`fm-math-stage${formulaRevealed || isRevealed ? ' is-revealed' : ''}`}
            role={isSelfTestActive ? 'button' : undefined}
            tabIndex={isSelfTestActive ? 0 : undefined}
            aria-label={
              isSelfTestActive
                ? formulaRevealed || isRevealed
                  ? `Hide equation for ${card.title}`
                  : `Reveal equation for ${card.title}`
                : undefined
            }
            onClick={(e) => {
              if (!isSelfTestActive) return;
              e.stopPropagation();
              setFormulaRevealed((prev) => !prev);
            }}
            onKeyDown={(e) => {
              if (!isSelfTestActive) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                setFormulaRevealed((prev) => !prev);
              }
            }}
          >
            <KatexMathBlock
              latex={card.rawLatex}
              displayMode={card.fmmDisplayMode ?? true}
              highlightTokens={activeHighlightTokens}
            />
          </div>
        ) : null}
        {card.codeContent ? (
          <div
            className={`fm-math-stage${formulaRevealed || isRevealed ? ' is-revealed' : ''}`}
            role={isSelfTestActive ? 'button' : undefined}
            tabIndex={isSelfTestActive ? 0 : undefined}
            onClick={(e) => {
              if (!isSelfTestActive) return;
              e.stopPropagation();
              setFormulaRevealed((prev) => !prev);
            }}
            onKeyDown={(e) => {
              if (!isSelfTestActive) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                setFormulaRevealed((prev) => !prev);
              }
            }}
          >
            <pre className="fmcode">
              <code
                dangerouslySetInnerHTML={{
                  __html: highlightCppCodeToHtml(card.codeContent, activeHighlightTokens),
                }}
              />
            </pre>
          </div>
        ) : null}
        {onSaveNote || hasNote ? (
          <div
            className={`fm-note-collapse${noteOpen ? ' is-open' : ''}`}
            aria-hidden={!noteOpen}
            inert={!noteOpen}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="fm-note-collapse-inner">
              <div className="fm-note-panel">
                {noteEditing && onSaveNote ? (
                  <>
                    <div className="fm-note-editor-head">
                      <span className="fm-personal-note-label">PERSONAL MARGIN NOTE</span>
                      <span className="fm-note-char-count">
                        {noteDraft.length}/{MAX_CARD_NOTE_LENGTH}
                      </span>
                    </div>
                    <textarea
                      ref={noteTextareaRef}
                      className="fm-note-textarea"
                      rows={3}
                      maxLength={MAX_CARD_NOTE_LENGTH}
                      placeholder="Jot down professor hints, sign-convention traps, or a quick mnemonic..."
                      aria-label={`Personal margin note for ${card.title}`}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = noteDraft.trim();
                          onSaveNote(card.id, trimmed);
                          if (trimmed.length > 0) {
                            setNoteOpen(true);
                            setNoteEditing(false);
                          } else {
                            setNoteOpen(false);
                            setNoteEditing(false);
                          }
                        } else if (e.key === 'Escape') {
                          e.stopPropagation();
                          setNoteDraft(noteText);
                          if (hasNote) {
                            setNoteEditing(false);
                          } else {
                            setNoteOpen(false);
                            setNoteEditing(false);
                          }
                        }
                      }}
                    />
                    <div className="fm-note-editor-actions">
                      <button
                        type="button"
                        className="fm-note-action-btn"
                        onClick={() => {
                          setNoteDraft(noteText);
                          if (hasNote) {
                            setNoteEditing(false);
                          } else {
                            setNoteOpen(false);
                            setNoteEditing(false);
                          }
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="fm-note-action-btn primary"
                        onClick={() => {
                          const trimmed = noteDraft.trim();
                          onSaveNote(card.id, trimmed);
                          if (trimmed.length > 0) {
                            setNoteOpen(true);
                            setNoteEditing(false);
                          } else {
                            setNoteOpen(false);
                            setNoteEditing(false);
                          }
                        }}
                      >
                        Save
                      </button>
                    </div>
                  </>
                ) : hasNote ? (
                  <>
                    <div className="fm-personal-note-head">
                      <span className="fm-personal-note-label">MY MARGIN NOTE</span>
                      {onSaveNote ? (
                        <div className="fm-note-head-actions">
                          <button
                            type="button"
                            className="fm-note-action-btn"
                            aria-label={`Edit personal note for ${card.title}`}
                            onClick={() => {
                              setNoteDraft(noteText);
                              setNoteEditing(true);
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="fm-note-action-btn danger"
                            aria-label={`Delete personal note for ${card.title}`}
                            onClick={() => {
                              setNoteDraft('');
                              onSaveNote(card.id, '');
                              setNoteOpen(false);
                              setNoteEditing(false);
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      ) : null}
                    </div>
                    <div className="fm-note-text">{noteText}</div>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
        {hasCardNote || hasSteps ? (
          <div className="fm-disclosure-group" onClick={(e) => e.stopPropagation()}>
            <div className="fm-disclosure-strip">
              {hasCardNote ? (
                <button
                  type="button"
                  className={`fm-disc-btn is-note${effectiveCardNoteOpen ? ' is-open' : ''}`}
                  aria-expanded={effectiveCardNoteOpen}
                  aria-controls={`${cardUid}-note`}
                  onClick={() => setCardNoteOpen((prev) => !prev)}
                >
                  <span className="fm-disc-label">Note</span>
                  <svg
                    className="fm-disc-chevron"
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M4 6l4 4 4-4" />
                  </svg>
                </button>
              ) : null}
              {hasSteps ? (
                <button
                  type="button"
                  className={`fm-disc-btn is-steps${effectiveStepsOpen ? ' is-open' : ''}`}
                  aria-expanded={effectiveStepsOpen}
                  aria-controls={`${cardUid}-steps`}
                  onClick={() => setStepsOpen((prev) => !prev)}
                >
                  <SecondaryMathText
                    as="span"
                    className="fm-disc-label"
                    content={card.stepsSummary || 'Derivation steps'}
                    highlightTokens={activeHighlightTokens}
                  />
                  <span className="fm-disc-count">({card.steps!.length})</span>
                  <svg
                    className="fm-disc-chevron"
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M4 6l4 4 4-4" />
                  </svg>
                </button>
              ) : null}
            </div>
            {hasCardNote && formattedCardNote ? (
              <div
                id={`${cardUid}-note`}
                className={`fm-drawer fm-note-drawer${effectiveCardNoteOpen ? ' is-open' : ''}`}
                aria-hidden={!effectiveCardNoteOpen}
                inert={!effectiveCardNoteOpen}
              >
                <div className="fm-drawer-inner">
                  <div className="fm-drawer-body">
                    <SecondaryMathText
                      className="fmnote"
                      content={formattedCardNote}
                      highlightTokens={activeHighlightTokens}
                    />
                  </div>
                </div>
              </div>
            ) : null}
            {hasSteps && card.steps ? (
              <div
                id={`${cardUid}-steps`}
                className={`fm-drawer fm-steps-drawer${effectiveStepsOpen ? ' is-open' : ''}`}
                aria-hidden={!effectiveStepsOpen}
                inert={!effectiveStepsOpen}
              >
                <div className="fm-drawer-inner">
                  <div className="fm-drawer-body">
                    <ol className="fmsteps">
                      {card.steps.map((step, idx) => (
                        <SecondaryMathText
                          key={idx}
                          as="li"
                          className=""
                          content={isFocusMode ? formatReadableLists(step) : step}
                          highlightTokens={activeHighlightTokens}
                        />
                      ))}
                    </ol>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
        {!hideContext && presentation.footerPods.length > 0 ? (
          <div className="fmdet">
            {presentation.footerPods.map((pod) => (
              <ClampedSpecPod
                key={`${pod.podClassName}-${pod.label}`}
                podClassName={pod.podClassName}
                contentClassName={pod.contentClassName}
                label={pod.label}
                content={isFocusMode ? formatReadableLists(pod.content) : pod.content}
                highlightTokens={activeHighlightTokens}
                resetNonce={resetNonce}
                disableClamp={isFocusMode}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
});
