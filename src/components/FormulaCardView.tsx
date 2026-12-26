import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormulaCardRecord } from '../utils/formulaSearch';
import { highlightCppCodeToHtml } from '../utils/mathParser';
import { extractValidExamTag } from '../utils/titleCleaner';
import { buildReportTypoUrl } from '../utils/activeRecall';
import { MAX_CARD_NOTE_LENGTH } from '../utils/storageSafety';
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
  resetNonce = 0,
}: FormulaCardViewProps) {
  const [isRevealed, setIsRevealed] = useState<boolean>(false);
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

  useEffect(() => {
    setNoteDraft(noteText);
  }, [noteText]);

  const lastResetNonceRef = useRef<number>(resetNonce);
  useEffect(() => {
    if (lastResetNonceRef.current === resetNonce) return;
    lastResetNonceRef.current = resetNonce;
    setStepsOpen(false);
    setNoteOpen(false);
    setNoteEditing(false);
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

  const handleCardClick = useCallback(() => {
    if (selfTest || (typeof document !== 'undefined' && document.body.classList.contains('self-test'))) {
      setIsRevealed((prev) => !prev);
    }
  }, [selfTest]);

  return (
    <div
      className={`fmi ${typeCls}${isWide ? ' is-wide' : ''}${isStarred ? ' starred' : ''}${isLearned ? ' learned' : ''}${isRevealed ? ' revealed' : ''}${isHidden ? ' hidden' : ''}${isDeepLinkFlash ? ' deep-link-flash' : ''}${isKeyboardActive ? ' kb-active' : ''}`}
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
        {card.htmlContent ? (
          <SecondaryMathText
            className={htmlMultiColClass}
            content={card.htmlContent}
            highlightTokens={activeHighlightTokens}
          />
        ) : null}
        {card.rawLatex ? (
          <KatexMathBlock
            latex={card.rawLatex}
            displayMode={card.fmmDisplayMode ?? true}
            highlightTokens={activeHighlightTokens}
          />
        ) : null}
        {card.codeContent ? (
          <pre className="fmcode">
            <code
              dangerouslySetInnerHTML={{
                __html: highlightCppCodeToHtml(card.codeContent, activeHighlightTokens),
              }}
            />
          </pre>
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
        {!hideContext && card.note ? (
          <SecondaryMathText
            className="fmnote"
            content={card.note}
            highlightTokens={activeHighlightTokens}
          />
        ) : null}
        {!hideContext && card.seeAlso ? (
          <SecondaryMathText
            className="thsee"
            content={card.seeAlso}
            highlightTokens={activeHighlightTokens}
          />
        ) : null}
        {card.steps && card.steps.length > 0 ? (
          <details className={`fmd${stepsOpen ? ' is-open' : ''}`} open>
            <summary
              aria-expanded={stepsOpen}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setStepsOpen((prev) => !prev);
              }}
            >
              <SecondaryMathText
                as="span"
                className="fmd-summary-text"
                content={card.stepsSummary || 'Proof & derivation steps'}
                highlightTokens={activeHighlightTokens}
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
            <div
              className={`fmd-collapse${stepsOpen ? ' is-open' : ''}`}
              aria-hidden={!stepsOpen}
              inert={!stepsOpen}
            >
              <div className="fmd-collapse-inner">
                <ol className="fmsteps">
                  {card.steps.map((step, idx) => (
                    <SecondaryMathText
                      key={idx}
                      as="li"
                      className=""
                      content={step}
                      highlightTokens={activeHighlightTokens}
                    />
                  ))}
                </ol>
              </div>
            </div>
          </details>
        ) : null}
        {!hideContext && (card.bodyText || card.useText) ? (
          <div className="fmdet">
            {card.bodyText ? (
              <div className="fm-spec-pod fmw-pod">
                <span className="fm-spec-label">PARAMETERS // CONTEXT</span>
                <SecondaryMathText
                  className="fmw"
                  content={card.bodyText}
                  highlightTokens={activeHighlightTokens}
                />
              </div>
            ) : null}
            {card.useText ? (
              <div className="fm-spec-pod fmu-pod">
                <span className="fm-spec-label">APPLICATION // STRATEGY</span>
                <SecondaryMathText
                  className="fmu"
                  content={card.useText}
                  highlightTokens={activeHighlightTokens}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
});
