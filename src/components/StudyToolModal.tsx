import React, { memo } from 'react';
import type { FlashcardQueueState } from '../utils/activeRecall';
import type { TopicSectionRecord } from '../utils/contentParser';
import type { FormulaCardRecord } from '../utils/formulaSearch';
import { highlightCppCodeToHtml } from '../utils/mathParser';
import { copyTextToClipboard } from '../utils/storageSafety';
import { KatexMathBlock } from './math/KatexMathBlock';
import { SecondaryMathText } from './math/SecondaryMathText';

export interface StudyToolModalProps {
  modalOpen: boolean;
  modalMode: 'flashcard' | 'io';
  activeFlashcard: FormulaCardRecord | null;
  flashcardQueue: FlashcardQueueState;
  flashcardRevealed: boolean;
  flashcardTopicScope: TopicSectionRecord | null;
  importJsonText: string;
  notesMap: Readonly<Record<string, string>> | undefined;
  courseBadgeByCode: ReadonlyMap<string, string>;
  topicTitleById: ReadonlyMap<string, string>;
  onClose: () => void;
  onRevealFlashcard: () => void;
  onSkipFlashcard: () => void;
  onGradeFlashcard: (grade: 'review' | 'got-it') => void;
  onRestartDeck: () => void;
  onImportJsonChange: (text: string) => void;
  onImportSubmit: () => void;
  onShowToast: (msg: string) => void;
}

export const StudyToolModal = memo(function StudyToolModal({
  modalOpen,
  modalMode,
  activeFlashcard,
  flashcardQueue,
  flashcardRevealed,
  flashcardTopicScope,
  importJsonText,
  notesMap,
  courseBadgeByCode,
  topicTitleById,
  onClose,
  onRevealFlashcard,
  onSkipFlashcard,
  onGradeFlashcard,
  onRestartDeck,
  onImportJsonChange,
  onImportSubmit,
  onShowToast,
}: StudyToolModalProps) {
  return (
    <div
      className={`fcm${modalOpen ? ' open' : ''}`}
      id="appModal"
      role="dialog"
      aria-modal="true"
      aria-label="Study Tool Modal"
      aria-hidden={!modalOpen}
      inert={!modalOpen}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="fcb"
        data-c={
          modalMode === 'flashcard'
            ? activeFlashcard?.course || flashcardTopicScope?.course
            : undefined
        }
      >
        <div className="fc-modal-head">
          <div className="fc-modal-head-left">
            <span className="modal-eyebrow">
              {modalMode === 'flashcard' ? 'ACTIVE RECALL' : 'PROGRESS BACKUP'}
            </span>
            {modalMode === 'flashcard' ? (
              <>
                {activeFlashcard || flashcardTopicScope ? (
                  <span className="fc-course-pill">
                    {courseBadgeByCode.get(
                      activeFlashcard?.course || flashcardTopicScope!.course
                    ) ||
                      activeFlashcard?.course ||
                      flashcardTopicScope!.course}
                  </span>
                ) : null}
                <span className="fc-queue-stat">
                  {flashcardQueue.queue.length} left · {flashcardQueue.gotItCount} got it
                </span>
              </>
            ) : (
              <span className="fc-modal-sub">Import / Export JSON</span>
            )}
          </div>
          <button
            type="button"
            className="modal-close-btn"
            id="modalClose"
            aria-label="Close"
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

        {modalMode === 'flashcard' ? (
          activeFlashcard ? (
            <div className="fcbody">
              <div className="fc-meta-row">
                <span className="fc-topic-eyebrow">
                  <span className="fc-topic-code">{activeFlashcard.course}</span>
                  <span className="fc-topic-sep" aria-hidden="true">
                    ·
                  </span>
                  <span className="fc-topic-name">
                    {activeFlashcard.topicTitle ||
                      topicTitleById.get(activeFlashcard.topicId) ||
                      activeFlashcard.topicId}
                  </span>
                </span>
                {activeFlashcard.badge ? (
                  <span className="thty">{activeFlashcard.badge}</span>
                ) : null}
                {flashcardQueue.requeuedIds[activeFlashcard.id] ? (
                  <span className="fc-requeue-badge">
                    Retry #{flashcardQueue.requeuedIds[activeFlashcard.id]}
                  </span>
                ) : null}
              </div>

              <div className="fc-card-title">
                <SecondaryMathText className="" as="span" content={activeFlashcard.title} />
              </div>

              {!flashcardRevealed ? (
                <div className="fc-front" id="fcFrontStage">
                  <p className="fc-front-prompt">
                    Recall the exact equation, sign conventions, and derivation before revealing.
                  </p>
                  <div className="fc-front-actions">
                    <button
                      type="button"
                      id="fcRevealBtn"
                      className="fc-btn fc-reveal-btn"
                      onClick={onRevealFlashcard}
                    >
                      <span>Reveal Answer</span>
                      <kbd className="shortcut-kbd">Space</kbd>
                    </button>
                    <button
                      type="button"
                      id="fcSkipBtn"
                      className="fc-btn fc-skip-btn"
                      onClick={onSkipFlashcard}
                    >
                      <span>Skip</span>
                      <kbd className="shortcut-kbd">S</kbd>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="fc-back" id="fcBackStage">
                  {activeFlashcard.htmlContent ? (
                    <SecondaryMathText
                      className="fmhtml"
                      content={activeFlashcard.htmlContent}
                    />
                  ) : null}
                  {activeFlashcard.rawLatex ? (
                    <KatexMathBlock
                      latex={activeFlashcard.rawLatex}
                      displayMode={activeFlashcard.fmmDisplayMode ?? true}
                    />
                  ) : null}
                  {activeFlashcard.codeContent ? (
                    <pre className="fmcode">
                      <code
                        dangerouslySetInnerHTML={{
                          __html: highlightCppCodeToHtml(activeFlashcard.codeContent),
                        }}
                      />
                    </pre>
                  ) : null}
                  {activeFlashcard.steps && activeFlashcard.steps.length > 0 ? (
                    <details className="fmd" open>
                      <summary>
                        <span className="fmd-summary-text">
                          {activeFlashcard.stepsSummary || 'Derivation & Steps'}
                        </span>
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
                        {activeFlashcard.steps.map((st, idx) => (
                          <li key={idx}>
                            <SecondaryMathText className="" as="span" content={st} />
                          </li>
                        ))}
                      </ol>
                    </details>
                  ) : null}
                  {activeFlashcard.bodyText || activeFlashcard.useText ? (
                    <div className="fmdet">
                      {activeFlashcard.bodyText ? (
                        <div className="fm-spec-pod fmw-pod">
                          <span className="fm-spec-label">PARAMETERS // CONTEXT</span>
                          <SecondaryMathText
                            className="fmw"
                            content={activeFlashcard.bodyText}
                          />
                        </div>
                      ) : null}
                      {activeFlashcard.useText ? (
                        <div className="fm-spec-pod fmu-pod">
                          <span className="fm-spec-label">APPLICATION // STRATEGY</span>
                          <SecondaryMathText
                            className="fmu"
                            content={activeFlashcard.useText}
                          />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  {notesMap?.[activeFlashcard.id] ? (
                    <div className="fm-personal-note">
                      <div className="fm-personal-note-head">
                        <span className="fm-personal-note-label">MY MARGIN NOTE</span>
                      </div>
                      <p className="fm-personal-note-body">
                        {notesMap[activeFlashcard.id]}
                      </p>
                    </div>
                  ) : null}

                  <div className="fc-grade-bar">
                    <button
                      type="button"
                      id="fcGradeReviewBtn"
                      className="fc-grade-btn fc-grade-review"
                      onClick={() => onGradeFlashcard('review')}
                    >
                      <span className="fc-grade-main">
                        <kbd className="shortcut-kbd">1</kbd>
                        <span>Needs Review</span>
                      </span>
                      <span className="fc-grade-sub">Auto-star · re-queue</span>
                    </button>
                    <button
                      type="button"
                      id="fcGradeGotItBtn"
                      className="fc-grade-btn fc-grade-gotit"
                      onClick={() => onGradeFlashcard('got-it')}
                    >
                      <span className="fc-grade-main">
                        <kbd className="shortcut-kbd">2</kbd>
                        <span>Got It</span>
                      </span>
                      <span className="fc-grade-sub">Mark learned · next</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="fc-complete" id="fcDeckComplete">
              <div className="fc-course-pill">Deck Complete</div>
              <p className="fc-complete-text">
                You cleared all cards in this active-recall deck ({flashcardQueue.gotItCount}{' '}
                mastered across {flashcardQueue.reviewedCount} checks).
              </p>
              <div className="fc-complete-actions">
                <button
                  type="button"
                  className="fc-btn fc-skip-btn"
                  onClick={onClose}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="fc-btn fc-reveal-btn"
                  onClick={onRestartDeck}
                >
                  {flashcardTopicScope ? 'Quiz Topic Again' : 'Start Fresh Deck'}
                </button>
              </div>
            </div>
          )
        ) : (
          <div className="fc-json-panel">
            <textarea
              aria-label="Backup JSON state"
              className="fc-json-textarea"
              value={importJsonText}
              onChange={(e) => onImportJsonChange(e.target.value)}
            />
            <div className="fc-json-actions">
              <button
                type="button"
                className="fc-btn fc-skip-btn"
                onClick={async () => {
                  const ok = await copyTextToClipboard(importJsonText);
                  onShowToast(ok ? 'BACKUP JSON COPIED' : 'COPY FAILED — SELECT MANUALLY');
                }}
              >
                Copy JSON
              </button>
              <button
                type="button"
                className="fc-btn fc-reveal-btn"
                aria-label="Import JSON state"
                onClick={onImportSubmit}
              >
                Import State
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
