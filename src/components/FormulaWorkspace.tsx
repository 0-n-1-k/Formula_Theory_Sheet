import React, { memo, useMemo } from 'react';
import type { TermConfig } from '../termConfig';
import type { TopicSectionRecord } from '../utils/contentParser';
import { groupVisibleSectionsByCourse } from '../utils/courseLedger';
import type { FormulaCardRecord } from '../utils/formulaSearch';
import type { CardVariant } from '../utils/theoremCardModel';
import {
  TopicSectionAccordion,
  type VisibleSectionCardItem,
} from './TopicSectionAccordion';
import { WorkspaceErrorBoundary } from './WorkspaceErrorBoundary';

export interface ComputedSectionDescriptor {
  section: TopicSectionRecord;
  visibleCards: VisibleSectionCardItem[];
  learnedInTopic: number;
  sectionHidden: boolean;
  maxSectionScore: number;
  sectionOrder: number;
}

export interface FormulaWorkspaceProps {
  activeTermConfig: TermConfig;
  rootId: 'fmroot' | 'thmroot';
  fallbackLabel: string;
  keyPrefix: string;
  hidden: boolean;
  computedSections: ReadonlyArray<ComputedSectionDescriptor>;
  hasActiveSearch: boolean;
  totalMatchedCardsForSearch: number;
  searchToggledTopics: Readonly<Record<string, boolean>>;
  openTopics: Readonly<Record<string, boolean>>;
  selectedTopicId: string;
  contextMenuTopicId: string | undefined;
  printOnlyTopicId: string | null;
  selfTest: boolean;
  notesMap: Readonly<Record<string, string>> | undefined;
  deepLinkFlashCardId: string;
  activeNavCardId: string;
  highlightTokens: ReadonlyArray<string> | undefined;
  resetNonce?: number;
  onToggleTopic: (topicId: string) => void;
  onOpenTopicContextMenu: (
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

export const FormulaWorkspace = memo(function FormulaWorkspace({
  activeTermConfig,
  rootId,
  fallbackLabel,
  keyPrefix,
  hidden,
  computedSections,
  hasActiveSearch,
  totalMatchedCardsForSearch,
  searchToggledTopics,
  openTopics,
  selectedTopicId,
  contextMenuTopicId,
  printOnlyTopicId,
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
}: FormulaWorkspaceProps) {
  const renderedLedgers = useMemo(() => {
    if (computedSections.length === 0) return [];
    const groups = groupVisibleSectionsByCourse(computedSections, activeTermConfig);
    if (groups.length === 0) return [];
    const showGroupHeaders = groups.length > 1;
    let globalVisibleIdx = 0;

    return groups.map((group) => (
      <section
        key={`${keyPrefix}group-${group.course}`}
        className="course-ledger-group"
        data-c={group.course}
      >
        {showGroupHeaders ? (
          <div className="course-ledger-head">
            <div className="course-ledger-left">
              <span className="course-ledger-dot" aria-hidden="true" />
              <span className="course-ledger-code">{group.meta.displayCode}</span>
              <span className="course-ledger-title">{group.meta.fullTitle}</span>
              <span className="course-ledger-count">
                {group.topicCount} {group.topicCount === 1 ? 'topic' : 'topics'}
              </span>
            </div>
            <div className="course-ledger-right">
              {group.meta.isReference ? (
                <span className="course-ledger-stat">
                  {group.totalVisibleCards} ref
                </span>
              ) : (
                <>
                  <span className="course-ledger-stat">
                    {group.learnedVisibleCards}/{group.totalVisibleCards} · {group.pct}%
                  </span>
                  <span className="course-ledger-bar" aria-hidden="true">
                    <span
                      className="course-ledger-bar-fill"
                      style={{ width: `${group.pct}%` }}
                    />
                  </span>
                </>
              )}
            </div>
          </div>
        ) : null}
        <div className="course-ledger-sheet">
          {group.items.map((item, secIdx) => {
            const currentVisibleIdx = globalVisibleIdx;
            globalVisibleIdx += 1;
            const defaultSearchOpen =
              totalMatchedCardsForSearch <= 60 || currentVisibleIdx < 6;
            const isSectionOpen = hasActiveSearch
              ? (searchToggledTopics[item.section.id] ?? defaultSearchOpen)
              : Boolean(openTopics[item.section.id]);

            return (
              <TopicSectionAccordion
                key={`${keyPrefix}${item.section.id}`}
                section={item.section}
                visibleCards={item.visibleCards}
                learnedInTopic={item.learnedInTopic}
                sectionHidden={false}
                isOpen={isSectionOpen}
                isIndexSelected={selectedTopicId === item.section.id}
                isContextMenuOpen={contextMenuTopicId === item.section.id}
                isPrintTarget={printOnlyTopicId === item.section.id}
                showCourseTag={false}
                chapterIndex={secIdx + 1}
                domId={item.section.id}
                keyPrefix={keyPrefix}
                selfTest={selfTest}
                notesMap={notesMap}
                deepLinkFlashCardId={deepLinkFlashCardId}
                activeNavCardId={activeNavCardId}
                highlightTokens={highlightTokens}
                resetNonce={resetNonce}
                onToggleTopic={onToggleTopic}
                onOpenTopicContextMenu={onOpenTopicContextMenu}
                onToggleStar={onToggleStar}
                onToggleLearned={onToggleLearned}
                onCopyLatex={onCopyLatex}
                onSaveNote={onSaveNote}
                onCopyDeepLink={onCopyDeepLink}
                onOpenFocusCard={onOpenFocusCard}
              />
            );
          })}
        </div>
      </section>
    ));
  }, [
    activeTermConfig,
    computedSections,
    keyPrefix,
    hasActiveSearch,
    totalMatchedCardsForSearch,
    searchToggledTopics,
    openTopics,
    selectedTopicId,
    contextMenuTopicId,
    printOnlyTopicId,
    selfTest,
    notesMap,
    deepLinkFlashCardId,
    activeNavCardId,
    highlightTokens,
    resetNonce,
    onToggleTopic,
    onOpenTopicContextMenu,
    onToggleStar,
    onToggleLearned,
    onCopyLatex,
    onSaveNote,
    onCopyDeepLink,
    onOpenFocusCard,
  ]);

  return (
    <WorkspaceErrorBoundary fallbackLabel={fallbackLabel}>
      <main id={rootId} hidden={hidden}>
        {renderedLedgers}
      </main>
    </WorkspaceErrorBoundary>
  );
});
