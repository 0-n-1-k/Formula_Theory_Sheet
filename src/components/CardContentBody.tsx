import React, { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FormulaCardRecord } from '../utils/formulaSearch';
import { formatReadableLists } from '../utils/formatReadableLists';
import { highlightCppCodeToHtml } from '../utils/mathParser';
import { normalizeCardPresentation, type CardVariant } from '../utils/theoremCardModel';
import { KatexMathBlock } from './math/KatexMathBlock';
import { SecondaryMathText } from './math/SecondaryMathText';

function textMatchesHighlightTokens(
  text: string | undefined,
  tokens: readonly string[] | undefined
): boolean {
  if (!text || !tokens || tokens.length === 0) return false;
  const lower = text.toLowerCase();
  return tokens.some((tok) => tok.length > 0 && lower.includes(tok.toLowerCase()));
}

// Single shared ResizeObserver across all spec pods so expanding topics never
// creates hundreds of observers or triggers synchronous useLayoutEffect reflows.
const specPodCallbacks = new WeakMap<Element, () => void>();
let sharedSpecPodObserver: ResizeObserver | null = null;

function observeSpecPod(el: Element, cb: () => void): () => void {
  if (typeof ResizeObserver === 'undefined') {
    const rafId = typeof window !== 'undefined' ? window.requestAnimationFrame(cb) : 0;
    return () => {
      if (rafId && typeof window !== 'undefined') window.cancelAnimationFrame(rafId);
    };
  }
  if (!sharedSpecPodObserver) {
    sharedSpecPodObserver = new ResizeObserver((entries) => {
      for (let i = 0; i < entries.length; i++) {
        const fn = specPodCallbacks.get(entries[i].target);
        if (fn) fn();
      }
    });
  }
  specPodCallbacks.set(el, cb);
  sharedSpecPodObserver.observe(el);
  return () => {
    specPodCallbacks.delete(el);
    sharedSpecPodObserver?.unobserve(el);
  };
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

  useEffect(() => {
    const el = contentRef.current;
    if (!el || effectiveExpanded) return;

    const measure = () => {
      const overflowing = el.scrollHeight > el.clientHeight + 2;
      setIsOverflowing((prev) => (prev === overflowing ? prev : overflowing));
    };

    return observeSpecPod(el, measure);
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

export interface CardContentBodyProps {
  card: FormulaCardRecord;
  cardVariant?: CardVariant;
  isWide?: boolean;
  hideContext?: boolean;
  highlightTokens?: readonly string[];
  /** Format inline enumerations `(1) ... (2) ...` into `<ol>` lists (Focus Reader & Flashcard modals). */
  readableLists?: boolean;
  /** Disable 4L/3L line clamping on footer pods (Focus Reader & Flashcard modals). */
  unclampFooter?: boolean;
  /** Enable independent statement vs. equation blur-reveal in Self-Test mode. */
  isSelfTestActive?: boolean;
  /** Whole-card revealed override from parent FormulaCardView. */
  isParentRevealed?: boolean;
  /** Optional slot rendered between the math/code block and the disclosure strip (e.g. personal margin note editor). */
  betweenMediaAndDisclosure?: React.ReactNode;
  /** Increment to collapse Note/Steps drawers and reset reveal states. */
  resetNonce?: number;
}

/**
 * Single source of truth for card body presentation across Grid Cards,
 * Focus Reader Modal, and Random Flashcard Modal.
 */
export const CardContentBody = memo(function CardContentBody({
  card,
  cardVariant,
  isWide = false,
  hideContext = false,
  highlightTokens,
  readableLists = false,
  unclampFooter = false,
  isSelfTestActive = false,
  isParentRevealed = false,
  betweenMediaAndDisclosure,
  resetNonce = 0,
}: CardContentBodyProps) {
  const uid = useId();
  const [statementRevealed, setStatementRevealed] = useState<boolean>(false);
  const [formulaRevealed, setFormulaRevealed] = useState<boolean>(false);
  const [cardNoteOpen, setCardNoteOpen] = useState<boolean>(false);
  const [stepsOpen, setStepsOpen] = useState<boolean>(false);

  const hasHighlight = Boolean(highlightTokens && highlightTokens.length > 0);
  const activeHighlightTokens = hasHighlight ? highlightTokens : undefined;

  const presentation = useMemo(
    () => normalizeCardPresentation(card, cardVariant),
    [card, cardVariant]
  );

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

  const lastResetRef = useRef<number>(resetNonce);
  useEffect(() => {
    if (lastResetRef.current === resetNonce) return;
    lastResetRef.current = resetNonce;
    setCardNoteOpen(false);
    setStepsOpen(false);
    setStatementRevealed(false);
    setFormulaRevealed(false);
  }, [resetNonce]);

  useEffect(() => {
    if (!isSelfTestActive) {
      setStatementRevealed(false);
      setFormulaRevealed(false);
    }
  }, [isSelfTestActive]);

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

  const formattedStatementContent = useMemo(
    () =>
      presentation.statementContent && readableLists
        ? formatReadableLists(presentation.statementContent)
        : presentation.statementContent,
    [presentation.statementContent, readableLists]
  );

  const formattedCardNote = useMemo(
    () => (card.note && readableLists ? formatReadableLists(card.note) : card.note),
    [card.note, readableLists]
  );

  return (
    <>
      {formattedStatementContent ? (
        <div
          className={`fm-statement${statementRevealed || isParentRevealed ? ' is-revealed' : ''}`}
          role={isSelfTestActive ? 'button' : undefined}
          tabIndex={isSelfTestActive ? 0 : undefined}
          aria-pressed={isSelfTestActive ? statementRevealed || isParentRevealed : undefined}
          aria-label={
            isSelfTestActive
              ? statementRevealed || isParentRevealed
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
          className={`fm-math-stage${formulaRevealed || isParentRevealed ? ' is-revealed' : ''}`}
          role={isSelfTestActive ? 'button' : undefined}
          tabIndex={isSelfTestActive ? 0 : undefined}
          aria-pressed={isSelfTestActive ? formulaRevealed || isParentRevealed : undefined}
          aria-label={
            isSelfTestActive
              ? formulaRevealed || isParentRevealed
                ? `Hide content for ${card.title}`
                : `Reveal content for ${card.title}`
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
          <SecondaryMathText
            className={htmlMultiColClass}
            content={presentation.formulaHtmlContent}
            highlightTokens={activeHighlightTokens}
          />
        </div>
      ) : null}

      {card.rawLatex ? (
        <div
          className={`fm-math-stage${formulaRevealed || isParentRevealed ? ' is-revealed' : ''}`}
          role={isSelfTestActive ? 'button' : undefined}
          tabIndex={isSelfTestActive ? 0 : undefined}
          aria-pressed={isSelfTestActive ? formulaRevealed || isParentRevealed : undefined}
          aria-label={
            isSelfTestActive
              ? formulaRevealed || isParentRevealed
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
          className={`fm-math-stage${formulaRevealed || isParentRevealed ? ' is-revealed' : ''}`}
          role={isSelfTestActive ? 'button' : undefined}
          tabIndex={isSelfTestActive ? 0 : undefined}
          aria-pressed={isSelfTestActive ? formulaRevealed || isParentRevealed : undefined}
          aria-label={
            isSelfTestActive
              ? formulaRevealed || isParentRevealed
                ? `Hide code for ${card.title}`
                : `Reveal code for ${card.title}`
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
          <pre className="fmcode">
            <code
              dangerouslySetInnerHTML={{
                __html: highlightCppCodeToHtml(card.codeContent, activeHighlightTokens),
              }}
            />
          </pre>
        </div>
      ) : null}

      {betweenMediaAndDisclosure}

      {hasCardNote || hasSteps ? (
        <div className="fm-disclosure-group" onClick={(e) => e.stopPropagation()}>
          <div className="fm-disclosure-strip">
            {hasCardNote ? (
              <button
                type="button"
                className={`fm-disc-btn is-note${effectiveCardNoteOpen ? ' is-open' : ''}`}
                aria-expanded={effectiveCardNoteOpen}
                aria-controls={`${uid}-note`}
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
                aria-controls={`${uid}-steps`}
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
              id={`${uid}-note`}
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
              id={`${uid}-steps`}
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
                        content={readableLists ? formatReadableLists(step) : step}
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
        <div
          className={`fmdet${
            activeHighlightTokens &&
            activeHighlightTokens.length > 0 &&
            presentation.footerPods.some((pod) =>
              textMatchesHighlightTokens(pod.content, activeHighlightTokens)
            )
              ? ' has-hl'
              : ''
          }`}
        >
          {presentation.footerPods.map((pod) => (
            <ClampedSpecPod
              key={`${pod.podClassName}-${pod.label}`}
              podClassName={pod.podClassName}
              contentClassName={pod.contentClassName}
              label={pod.label}
              content={readableLists ? formatReadableLists(pod.content) : pod.content}
              highlightTokens={activeHighlightTokens}
              resetNonce={resetNonce}
              disableClamp={unclampFooter}
            />
          ))}
        </div>
      ) : null}
    </>
  );
});
