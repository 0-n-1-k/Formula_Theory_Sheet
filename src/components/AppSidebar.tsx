import React, { memo } from 'react';
import {
  TERM_REGISTRY,
  formatCompactTermCode,
  type TermConfig,
  type TermId,
} from '../termConfig';
import type { TopicSectionRecord } from '../utils/contentParser';
import { getPracticeCatalogForTerm, type PracticeSubModule } from '../utils/practiceCatalog';
import buetAsciiLogo from '../assets/buet-ascii-logo.svg';
import type { CourseCode, TabMode } from '../utils/storageSafety';

export interface SidebarNavGroup {
  course: string;
  badgeText: string;
  links: Array<{
    href: string;
    targetId: string;
    label: string;
    totalCards: number;
    cardIds: string[];
  }>;
}

export interface AppSidebarProps {
  activeTermConfig: TermConfig;
  sidebarOpen: boolean;
  course: CourseCode;
  activeCourseBadge: string;
  tab: TabMode;
  isGenSelected: boolean;
  phoneTermOpen: boolean;
  navF: ReadonlyArray<SidebarNavGroup>;
  navT: ReadonlyArray<SidebarNavGroup>;
  learnedMap: Readonly<Record<string, boolean>>;
  selectedTopicId: string;
  activePracticeModule: PracticeSubModule | undefined;
  sectionById: ReadonlyMap<string, TopicSectionRecord>;
  lazyCorpusLoading?: boolean;
  onCloseSidebar: () => void;
  onTogglePhoneTerm: () => void;
  onClosePhoneTerm: () => void;
  onSelectTerm: (termId: TermId) => void;
  onShowToast: (msg: string) => void;
  onSelectTopic: (targetId: string, href: string) => void;
  onOpenTopicContextMenu: (
    section: TopicSectionRecord,
    anchorX: number,
    anchorY: number,
    source: 'mouse' | 'touch' | 'keyboard',
    triggerEl: HTMLElement | null
  ) => void;
  onSelectPracticeModule: (modId: string) => void;
}

export const AppSidebar = memo(function AppSidebar({
  activeTermConfig,
  sidebarOpen,
  course,
  activeCourseBadge,
  tab,
  isGenSelected,
  phoneTermOpen,
  navF,
  navT,
  learnedMap,
  selectedTopicId,
  activePracticeModule,
  sectionById,
  lazyCorpusLoading = false,
  onCloseSidebar,
  onTogglePhoneTerm,
  onClosePhoneTerm,
  onSelectTerm,
  onShowToast,
  onSelectTopic,
  onOpenTopicContextMenu,
  onSelectPracticeModule,
}: AppSidebarProps) {
  const renderTopicNavList = (groups: ReadonlyArray<SidebarNavGroup>) => {
    if (lazyCorpusLoading) {
      return (
        <div className="fmnavrow">
          <b>{activeTermConfig.compactCode} INDEX</b>
          <p className="fmnav-empty">Loading course modules...</p>
        </div>
      );
    }

    const hasVisibleGroup = groups.some(
      (group) => course === 'ALL' || group.course === course
    );

    if (!hasVisibleGroup && course !== 'ALL') {
      return (
        <div className="fmnavrow" data-c={course}>
          <b>{activeCourseBadge}</b>
          <p className="fmnav-empty">No cards ingested for this course yet.</p>
        </div>
      );
    }

    return groups.map((group) => {
      const rowHidden = course !== 'ALL' && group.course !== course;
      return (
        <div
          key={group.course}
          className={`fmnavrow${rowHidden ? ' hidden' : ''}`}
          data-c={group.course}
          hidden={rowHidden}
        >
          <b>{group.badgeText}</b>
          {group.links.map((link, idx) => {
            const learnedInTopic =
              group.course === 'GEN'
                ? 0
                : link.cardIds.reduce(
                    (acc, cid) => acc + (learnedMap[cid] ? 1 : 0),
                    0
                  );
            const countLabel =
              group.course === 'GEN'
                ? `${link.totalCards}`
                : `${learnedInTopic}/${link.totalCards}`;
            return (
              <a
                key={link.href}
                href={link.href}
                className={`fmlink${selectedTopicId === link.targetId ? ' active' : ''}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectTopic(link.targetId, link.href);
                }}
                onContextMenu={(e) => {
                  const targetSec = sectionById.get(link.targetId);
                  if (!targetSec) return;
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenTopicContextMenu(
                    targetSec,
                    e.clientX,
                    e.clientY,
                    'mouse',
                    e.currentTarget
                  );
                }}
              >
                <span className="fmlink-idx">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="fmlink-title">{link.label}</span>
                <span
                  className={`fmlink-meta${
                    group.course !== 'GEN' &&
                    link.totalCards > 0 &&
                    learnedInTopic === link.totalCards
                      ? ' is-complete'
                      : ''
                  }`}
                >
                  {countLabel}
                </span>
              </a>
            );
          })}
        </div>
      );
    });
  };

  return (
    <aside
      className={`sidebar${sidebarOpen ? ' mobile-open' : ''}`}
      id="sidebar"
      aria-label="Topic Navigation"
    >
      <div className="focus-pill">
        <span className="focus-pill-left">
          <span className="focus-pill-tag">INDEX</span>
          <strong id="focusPillText">
            {course === 'ALL' ? 'ALL' : activeCourseBadge}
          </strong>
        </span>
        <button
          type="button"
          className="sb-close-btn sidebar-close-btn"
          id="sidebarCloseBtn"
          aria-label="Close Topic Index Sidebar"
          data-tip="Close index"
          data-tip-tone="neutral"
          onClick={onCloseSidebar}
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

      <div className="sidebar-phone-controls" aria-label="Mobile Term Archive Controls">
        <div className="sb-phone-brand-row">
          <a
            href="https://www.buet.ac.bd/web/#/"
            target="_blank"
            rel="noopener noreferrer"
            className="buet-ascii-link sb-phone-logo"
            aria-label="Official BUET Website (buet.ac.bd)"
            data-tip="Visit BUET's official website"
            data-tip-tone="danger"
          >
            <img
              src={buetAsciiLogo}
              alt="BUET Emblem"
              className="buet-ascii-logo"
              width={40}
              height={40}
            />
          </a>
          <button
            type="button"
            className={`ntype-emblem sb-phone-term-btn${phoneTermOpen ? ' active' : ''}`}
            aria-label="Toggle BUET EEE Term Archive in Index Menu"
            aria-expanded={phoneTermOpen}
            onClick={onTogglePhoneTerm}
          >
            <span className="term-switcher-code">
              {formatCompactTermCode(activeTermConfig.shortCode)}
            </span>
            <svg
              className="term-switcher-chevron"
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3 4.5L6 7.5L9 4.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        {phoneTermOpen ? (
          <div className="sb-phone-term-list" role="menu" aria-label="Semesters">
            <div className="term-switcher-header">
              <span className="term-switcher-eyebrow">SEMESTERS</span>
              <span className="term-switcher-current">
                {formatCompactTermCode(activeTermConfig.shortCode)}
              </span>
            </div>
            {Object.values(TERM_REGISTRY).map((termItem) => {
              const isCurrentTerm = termItem.termId === activeTermConfig.termId;
              const isSelectable = Boolean(termItem.isAvailable);
              const hasDeployedUrl = Boolean(termItem.deployedUrl);
              const compactCode = formatCompactTermCode(termItem.shortCode);
              const summaryText = termItem.archiveLabel.replace(
                /\s*\(([^)]+)\)\s*$/,
                ' — $1'
              );
              const rowStateCls = isCurrentTerm
                ? ' is-active'
                : isSelectable || hasDeployedUrl
                ? ' is-open'
                : ' is-soon';

              return (
                <button
                  key={termItem.termId}
                  type="button"
                  role="menuitem"
                  className={`term-switcher-item${rowStateCls}`}
                  onClick={() => {
                    onClosePhoneTerm();
                    if (isCurrentTerm) {
                      onShowToast(`${compactCode} is already active`);
                    } else if (isSelectable) {
                      onSelectTerm(termItem.termId);
                    } else if (termItem.deployedUrl) {
                      window.location.href = termItem.deployedUrl;
                    } else {
                      onShowToast(`${compactCode} semester archive coming soon`);
                    }
                  }}
                >
                  <div className="term-switcher-meta">
                    <span className="term-switcher-title">{compactCode}</span>
                    <span className="term-switcher-summary">{summaryText}</span>
                  </div>
                  {isCurrentTerm ? (
                    <span className="term-switcher-pill is-active">
                      <span className="term-switcher-dot" aria-hidden="true" />
                      <span>Active</span>
                    </span>
                  ) : isSelectable ? (
                    <span className="term-switcher-pill is-open">Switch</span>
                  ) : hasDeployedUrl ? (
                    <span className="term-switcher-pill is-open">Open</span>
                  ) : (
                    <span className="term-switcher-pill is-soon">Soon</span>
                  )}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <nav className="fmnav" id="navF" hidden={tab !== 'fm' && !isGenSelected}>
        {renderTopicNavList(navF)}
      </nav>
      <nav className="fmnav" id="navT" hidden={tab !== 'thm' || isGenSelected}>
        {renderTopicNavList(navT)}
      </nav>
      <nav
        className="fmnav"
        id="navP"
        aria-label="Practice Modules Index"
        hidden={tab !== 'prac' || isGenSelected}
      >
        {(() => {
          const termPracticeGroups = getPracticeCatalogForTerm(activeTermConfig);
          if (termPracticeGroups.length === 0) {
            return (
              <div className="fmnavrow">
                <b>{activeTermConfig.compactCode} PRACTICE</b>
                <p style={{ margin: '6px 0 0', fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  No practice modules compiled for {activeTermConfig.compactCode} yet.
                </p>
              </div>
            );
          }
          return termPracticeGroups.map((group) => {
            const rowHidden = course !== 'ALL' && group.course !== course;
            return (
              <div
                key={group.course}
                className={`fmnavrow${rowHidden ? ' hidden' : ''}`}
                data-c={group.course}
                hidden={rowHidden}
              >
                <b>{group.badge}</b>
                {group.modules.map((mod, idx) => (
                  <a
                    key={mod.id}
                    href={`#prac-${mod.id}`}
                    data-mod-id={mod.id}
                    className={`fmlink${activePracticeModule?.id === mod.id ? ' active' : ''}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onSelectPracticeModule(mod.id);
                      if (typeof window !== 'undefined' && window.innerWidth <= 1024) {
                        onCloseSidebar();
                      }
                    }}
                  >
                    <span className="fmlink-idx">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="fmlink-title">{mod.title}</span>
                    {mod.pdfUrl ? (
                      <span className="fmlink-meta fmlink-meta-pdf">
                        <span className="fmlink-pdf-dot" aria-hidden="true" />
                        PDF
                      </span>
                    ) : null}
                  </a>
                ))}
              </div>
            );
          });
        })()}
      </nav>
    </aside>
  );
});
