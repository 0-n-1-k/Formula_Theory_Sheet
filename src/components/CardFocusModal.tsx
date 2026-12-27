import React, { memo, useEffect, useRef } from 'react';
import { useModalScrollLock } from '../hooks/useModalScrollLock';
import type { FormulaCardRecord } from '../utils/formulaSearch';
import type { CardVariant } from '../utils/theoremCardModel';
import { FormulaCardView } from './FormulaCardView';

export interface CardFocusModalProps {
  card: FormulaCardRecord | null;
  cardVariant?: CardVariant;
  cardIndex: number;
  totalInTopic: number;
  topicTitle: string;
  isLearned: boolean;
  isStarred: boolean;
  noteText: string;
  hideContext: boolean;
  highlightTokens?: readonly string[];
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleStar: (id: string) => void;
  onToggleLearned: (id: string, checked: boolean) => void;
  onCopyLatex: (latex: string) => void;
  onSaveNote: (id: string, note: string) => void;
  onCopyDeepLink: (card: FormulaCardRecord) => void;
}

export const CardFocusModal = memo(function CardFocusModal({
  card,
  cardVariant,
  cardIndex,
  totalInTopic,
  topicTitle,
  isLearned,
  isStarred,
  noteText,
  hideContext,
  highlightTokens,
  onClose,
  onPrev,
  onNext,
  onToggleStar,
  onToggleLearned,
  onCopyLatex,
  onSaveNote,
  onCopyDeepLink,
}: CardFocusModalProps) {
  const open = Boolean(card);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const hasPrev = cardIndex > 0;
  const hasNext = cardIndex >= 0 && cardIndex < totalInTopic - 1;

  // Scroll reader body back to top when stepping between cards
  useEffect(() => {
    if (card && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [card?.id]);

  useModalScrollLock(open);

  // Focus close button on open for keyboard accessibility
  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  // Keyboard navigation: Escape to close, ArrowLeft / ArrowRight to step cards
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      const isTyping =
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.isContentEditable);

      if (e.key === 'Escape') {
        if (isTyping) return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      if (isTyping) return;

      if (e.key === 'ArrowLeft' && hasPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowRight' && hasNext) {
        e.preventDefault();
        onNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, hasPrev, hasNext, onClose, onPrev, onNext]);

  return (
    <div
      className={`fcm card-focus-backdrop${open ? ' open' : ''}`}
      id="cardFocusModal"
      role="dialog"
      aria-modal="true"
      aria-label={card ? `Focused card: ${card.title}` : 'Focused card reader'}
      aria-hidden={!open}
      inert={!open}
      data-c={card?.course}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="fcb card-focus-box">
        <div className="card-focus-topbar">
          <div className="card-focus-meta">
            <span className="modal-eyebrow">FOCUS READER</span>
            {topicTitle ? (
              <span className="card-focus-topic" title={undefined}>
                {topicTitle}
              </span>
            ) : null}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="modal-close-btn"
            aria-label="Close focused card"
            data-tip="Close (Esc)"
            data-tip-tone="neutral"
            onClick={onClose}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5" />
            </svg>
          </button>
        </div>

        <div ref={scrollRef} className="card-focus-scroll">
          {card ? (
            <FormulaCardView
              key={card.id}
              card={card}
              cardIndex={cardIndex + 1}
              cardVariant={cardVariant}
              isFocusMode={true}
              isLearned={isLearned}
              isStarred={isStarred}
              noteText={noteText}
              selfTest={false}
              hideContext={hideContext}
              highlightTokens={highlightTokens}
              onToggleStar={onToggleStar}
              onToggleLearned={onToggleLearned}
              onCopyLatex={onCopyLatex}
              onSaveNote={onSaveNote}
              onCopyDeepLink={onCopyDeepLink}
            />
          ) : null}
        </div>

        {totalInTopic > 1 ? (
          <div className="card-focus-footer">
            <button
              type="button"
              className="card-focus-nav-btn"
              disabled={!hasPrev}
              aria-label="Previous card in topic"
              data-tip="Previous card (Left Arrow)"
              data-tip-tone="neutral"
              onClick={onPrev}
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
              <span>Prev</span>
            </button>

            <span className="card-focus-counter">
              {cardIndex + 1} / {totalInTopic}
            </span>

            <button
              type="button"
              className="card-focus-nav-btn"
              disabled={!hasNext}
              aria-label="Next card in topic"
              data-tip="Next card (Right Arrow)"
              data-tip-tone="neutral"
              onClick={onNext}
            >
              <span>Next</span>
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
                <path d="M6 3.5L10.5 8L6 12.5" />
              </svg>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
});
