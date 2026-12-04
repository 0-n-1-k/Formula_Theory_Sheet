import React, { memo } from 'react';
import {
  handleDeckTileEnter,
  handleDeckTileLeave,
  handleDeckTileMove,
} from '../utils/tileGlowPhysics';
import type { CourseCode, StatusFilter } from '../utils/storageSafety';

export interface CourseMasteryCell {
  code: string;
  badge: string;
  displayLabel: string;
  statLabel: string;
  title: string;
  total: number;
  learned: number;
  pct: number;
  isReference: boolean;
}

export interface CommandDeckProps {
  bentoOpen: boolean;
  course: CourseCode;
  activeCourseBadge: string;
  status: StatusFilter;
  selfTest: boolean;
  hideDetails: boolean;
  highYieldOnly: boolean;
  isCramSprintActive: boolean;
  openTopicCount: number;
  masteryStats: { learnedCount: number; totalCount: number; pct: number };
  filterSummary: {
    visibleCards: number;
    highYieldCountInScope: number;
    cramSprintRemainingCount: number;
    starredCountInScope: number;
  };
  courseMasteryBreakdown: ReadonlyArray<CourseMasteryCell>;
  onToggleBento: () => void;
  onCourseChange: (course: CourseCode) => void;
  onStatusChange: (status: StatusFilter) => void;
  onToggleHighYield: () => void;
  onClearHighYield: () => void;
  onToggleCramSprint: () => void;
  onToggleSelfTest: () => void;
  onPickRandomFlashcard: () => void;
  onToggleHideDetails: () => void;
  onCollapseAllTopics: () => void;
}

export const CommandDeck = memo(function CommandDeck({
  bentoOpen,
  course,
  activeCourseBadge,
  status,
  selfTest,
  hideDetails,
  highYieldOnly,
  isCramSprintActive,
  openTopicCount,
  masteryStats,
  filterSummary,
  courseMasteryBreakdown,
  onToggleBento,
  onCourseChange,
  onStatusChange,
  onToggleHighYield,
  onClearHighYield,
  onToggleCramSprint,
  onToggleSelfTest,
  onPickRandomFlashcard,
  onToggleHideDetails,
  onCollapseAllTopics,
}: CommandDeckProps) {
  return (
    <section
      id="commandDeck"
      className={`command-deck${bentoOpen ? ' is-open' : ' is-collapsed'}`}
      data-course={course}
      aria-label="Study Overview Command Deck"
    >
      <div
        className="command-deck-header"
        role="button"
        tabIndex={0}
        aria-expanded={bentoOpen}
        onClick={onToggleBento}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleBento();
          }
        }}
      >
        <div className="command-deck-title-group">
          <span className="command-deck-led" aria-hidden="true" />
          <span className="command-deck-eyebrow">DASHBOARD</span>
        </div>

        <div className="command-deck-center">
          <span className="command-deck-scope">
            {course === 'ALL' ? 'ALL COURSES' : activeCourseBadge}
          </span>
          {isCramSprintActive ? (
            <button
              type="button"
              id="cramSprintActivePill"
              className="deck-active-pill cram-sprint-pill"
              onClick={(e) => {
                e.stopPropagation();
                onToggleCramSprint();
              }}
              data-tip="Exit last-night sprint"
              data-tip-tone="course"
            >
              EXAM SPRINT: {filterSummary.cramSprintRemainingCount} LEFT ×
            </button>
          ) : (
            <>
              {highYieldOnly ? (
                <button
                  type="button"
                  className="deck-active-pill high-yield"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClearHighYield();
                  }}
                  data-tip="Show all topics again"
                  data-tip-tone="course"
                >
                  5/5 HIGH-YIELD ×
                </button>
              ) : null}
              {status !== 'all' ? (
                <button
                  type="button"
                  className="deck-active-pill status-pill"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStatusChange('all');
                  }}
                  data-tip="Show all cards again"
                  data-tip-tone="course"
                >
                  {status.toUpperCase()} ×
                </button>
              ) : null}
            </>
          )}
        </div>

        <div className="command-deck-Telemetry-right">
          <div className="command-deck-inline-progress" aria-hidden="true">
            <div className="command-deck-inline-bar">
              <div
                className="command-deck-inline-fill"
                style={{ width: `${masteryStats.pct}%` }}
              />
            </div>
            <span className="command-deck-inline-Label">
              {masteryStats.learnedCount}/{masteryStats.totalCount} ({masteryStats.pct}%)
            </span>
          </div>

          <span className="command-deck-chevron" aria-hidden="true" />
        </div>
      </div>

      <div
        className={`command-deck-collapse${bentoOpen ? ' is-open' : ''}`}
        aria-hidden={!bentoOpen}
        inert={!bentoOpen}
      >
        <div className="command-deck-collapse-inner">
          <div className="command-deck-grid">
            <div
              className="deck-tile bento-mastery-pod"
              onMouseEnter={handleDeckTileEnter}
              onMouseMove={handleDeckTileMove}
              onMouseLeave={handleDeckTileLeave}
            >
              <div className="bento-kpi-row">
                <div className="bento-kpi-main">
                  <span className="bento-kpi-num">{masteryStats.pct}%</span>
                  <span className="bento-kpi-sub">
                    {masteryStats.learnedCount} of {masteryStats.totalCount} mastered
                  </span>
                </div>
                <div className="bento-kpi-meter" aria-hidden="true">
                  <div
                    className="bento-kpi-fill"
                    style={{ width: `${masteryStats.pct}%` }}
                  />
                </div>
              </div>
              <div
                className="bento-course-matrix"
                role="group"
                aria-label="Quick Course Filter Matrix"
              >
                {courseMasteryBreakdown.map((item) => {
                  const isSelected = course === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      data-c={item.code}
                      className={`bento-course-cell${isSelected ? ' active' : ''}${item.code === 'GEN' ? ' is-gen' : ''}${item.isReference ? ' is-ref' : ''}`}
                      aria-pressed={isSelected}
                      data-tip={item.title}
                      data-tip-tone="course"
                      onClick={() =>
                        onCourseChange(
                          item.code === 'ALL'
                            ? 'ALL'
                            : isSelected
                            ? 'ALL'
                            : (item.code as CourseCode)
                        )
                      }
                    >
                      <div className="bento-course-top">
                        <span className="bento-course-code">{item.displayLabel}</span>
                        <span className="bento-course-pct">{item.statLabel}</span>
                      </div>
                      <div className="bento-course-bar">
                        <div
                          className="bento-course-bar-fill"
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className="deck-tile bento-radar-pod"
              onMouseEnter={handleDeckTileEnter}
              onMouseMove={handleDeckTileMove}
              onMouseLeave={handleDeckTileLeave}
            >
              <div
                className="bento-status-strip"
                role="group"
                aria-label="Filter by learning status"
              >
                {(['all', 'starred', 'unlearned'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`bento-status-btn${status === st ? ' active' : ''}`}
                    data-status={st}
                    aria-pressed={status === st}
                    aria-label={`Filter status: ${st}`}
                    data-tip={
                      st === 'all'
                        ? 'Show all cards'
                        : st === 'starred'
                        ? 'Show starred cards only'
                        : 'Show unlearned cards only'
                    }
                    data-tip-tone="course"
                    onClick={() => onStatusChange(st)}
                  >
                    <span>{st.charAt(0).toUpperCase() + st.slice(1)}</span>
                    {st === 'starred' ? (
                      <span className="bento-chip-count">
                        {filterSummary.starredCountInScope}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
              <div className="bento-radar-actions bento-quick-filters">
                <button
                  type="button"
                  className={`bento-action-chip high-yield${highYieldOnly ? ' active' : ''}`}
                  data-tip={
                    highYieldOnly
                      ? 'Show all syllabus topics'
                      : 'Filter to 5/5 high-yield finals topics'
                  }
                  data-tip-tone="course"
                  onClick={onToggleHighYield}
                >
                  <span className="bento-chip-label">
                    {highYieldOnly ? '● 5/5 HIGH-YIELD' : '○ 5/5 HIGH-YIELD'}
                  </span>
                  <span className="bento-chip-count">
                    {filterSummary.highYieldCountInScope}
                  </span>
                </button>
                <button
                  type="button"
                  id="cramSprintBtn"
                  className={`bento-action-chip cram-sprint${isCramSprintActive ? ' active' : ''}`}
                  aria-pressed={isCramSprintActive}
                  data-tip="Focus on high-yield unlearned cards"
                  data-tip-tone="course"
                  onClick={onToggleCramSprint}
                >
                  <span className="bento-chip-label">
                    {isCramSprintActive ? '● EXAM SPRINT' : '○ EXAM SPRINT'}
                  </span>
                  <span className="bento-chip-count">
                    {filterSummary.cramSprintRemainingCount} LEFT
                  </span>
                </button>
              </div>
            </div>

            <div
              className="deck-tile bento-launchpad-pod"
              onMouseEnter={handleDeckTileEnter}
              onMouseMove={handleDeckTileMove}
              onMouseLeave={handleDeckTileLeave}
            >
              <div className="bento-launch-grid">
                <button
                  type="button"
                  className={`bento-launch-btn${selfTest ? ' active' : ''}`}
                  aria-pressed={selfTest}
                  data-tip={
                    selfTest
                      ? 'Disable formula blur'
                      : 'Blur formulas for active recall'
                  }
                  data-tip-tone="course"
                  onClick={onToggleSelfTest}
                >
                  <span className="bento-launch-title">Self-Test Blur</span>
                  <span className="bento-launch-meta">
                    <span className="launch-led" aria-hidden="true" />
                    <span>{selfTest ? 'ACTIVE · CLICK TO REVEAL' : 'OFF'}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="bento-launch-btn"
                  data-tip="Quiz a random card from current scope"
                  data-tip-tone="course"
                  onClick={onPickRandomFlashcard}
                >
                  <span className="bento-launch-title">Random Flashcard</span>
                  <span className="bento-launch-meta">
                    {`${filterSummary.visibleCards} IN DECK`}
                  </span>
                </button>
                <button
                  type="button"
                  className={`bento-launch-btn${hideDetails ? ' active' : ''}`}
                  aria-pressed={hideDetails}
                  data-tip={
                    hideDetails
                      ? 'Show context & strategy footers'
                      : 'Hide context & strategy footers'
                  }
                  data-tip-tone="course"
                  onClick={onToggleHideDetails}
                >
                  <span className="bento-launch-title">Formula-Only View</span>
                  <span className="bento-launch-meta">
                    <span className="launch-led" aria-hidden="true" />
                    <span>{hideDetails ? 'ACTIVE · CONTEXT HIDDEN' : 'OFF'}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className={`bento-launch-btn${openTopicCount === 0 ? ' is-idle' : ''}`}
                  disabled={openTopicCount === 0}
                  data-tip="Collapse all open topics"
                  data-tip-tone="course"
                  onClick={onCollapseAllTopics}
                >
                  <span className="bento-launch-title">Fold All Topics</span>
                  <span className="bento-launch-meta">
                    {openTopicCount > 0 ? `${openTopicCount} OPEN` : 'ALL FOLDED'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});
