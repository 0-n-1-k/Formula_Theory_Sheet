import React, { memo } from 'react';
import {
  TERM_REGISTRY,
  formatCompactTermCode,
  type TermConfig,
  type TermId,
} from '../termConfig';
import { buildReportTypoUrl } from '../utils/activeRecall';
import buetAsciiLogo from '../assets/buet-ascii-logo.svg';
import type { PersistedAppState, TabMode } from '../utils/storageSafety';
import type { ThemeMode } from '../hooks/useThemeMode';
import {
  DoomsdayDrawerClock,
  DoomsdayToggleButton,
} from './DoomsdayClock';
import { PWAInstallMenuItem } from './PWAControls';

export interface CourseFilterBarProps {
  activeTermConfig: TermConfig;
  topChromeRef: React.RefObject<HTMLElement | null>;
  termSwitcherWrapRef: React.RefObject<HTMLDivElement | null>;
  toolsWrapRef: React.RefObject<HTMLDivElement | null>;
  sidebarOpen: boolean;
  termMenuOpen: boolean;
  toolsOpen: boolean;
  persisted: PersistedAppState;
  themeMode: ThemeMode;
  fmCount: number;
  thmCount: number;
  pracCount: number;
  masteryStats: { learnedCount: number; totalCount: number; pct: number };
  onToggleTheme: (event?: React.MouseEvent<HTMLElement>) => void;
  onToggleSidebar: () => void;
  onToggleTermMenu: () => void;
  onCloseTermMenu: () => void;
  onSelectTerm: (termId: TermId) => void;
  onBrandReset: () => void;
  onTabChange: (tab: TabMode) => void;
  onToggleGoal: () => void;
  onToggleTools: () => void;
  onCloseTools: () => void;
  onExpandCollapseAll: (expand: boolean) => void;
  onToggleSingleCol: () => void;
  onToggleHideDetails: () => void;
  onToggleSelfTest: () => void;
  onOpenShortcuts: () => void;
  onStartQuickTour: () => void;
  onPrintSheet: (mode: 'starred' | 'unlearned' | 'current') => void;
  onOpenBackupModal: () => void;
  onResetProgress: () => void;
  onExamDateChange: (examDate: string) => void;
  onShowToast: (msg: string) => void;
}

export const CourseFilterBar = memo(function CourseFilterBar({
  activeTermConfig,
  topChromeRef,
  termSwitcherWrapRef,
  toolsWrapRef,
  sidebarOpen,
  termMenuOpen,
  toolsOpen,
  persisted,
  themeMode,
  fmCount,
  thmCount,
  pracCount,
  masteryStats,
  onToggleTheme,
  onToggleSidebar,
  onToggleTermMenu,
  onCloseTermMenu,
  onSelectTerm,
  onBrandReset,
  onTabChange,
  onToggleGoal,
  onToggleTools,
  onCloseTools,
  onExpandCollapseAll,
  onToggleSingleCol,
  onToggleHideDetails,
  onToggleSelfTest,
  onOpenShortcuts,
  onStartQuickTour,
  onPrintSheet,
  onOpenBackupModal,
  onResetProgress,
  onExamDateChange,
  onShowToast,
}: CourseFilterBarProps) {
  return (
    <header className="top-chrome" ref={topChromeRef}>
      <div className="hd">
        <div className="hd-left">
          <button
            type="button"
            id="sbBtn"
            className={`sb-btn fm-index-trigger${sidebarOpen ? ' is-hidden' : ''}`}
            aria-label="Toggle Quick Index"
            aria-expanded={sidebarOpen}
            aria-hidden={sidebarOpen}
            tabIndex={sidebarOpen ? -1 : 0}
            data-tip="Browse all topics"
            data-tip-tone="course"
            onClick={onToggleSidebar}
          >
            <svg
              className="sb-index-icon"
              viewBox="0 0 18 18"
              width="18"
              height="18"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M2.75 4.25H4.5M7 4.25H15.25M2.75 9H4.5M7 9H14M2.75 13.75H4.5M7 13.75H12.75"
                stroke="currentColor"
                strokeWidth="1.65"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <div className="brand-wrap">
            <div className="term-switcher-wrap" ref={termSwitcherWrapRef}>
              <button
                type="button"
                id="termSwitcherBtn"
                className={`ntype-emblem${termMenuOpen ? ' active' : ''}`}
                aria-label="Open BUET EEE Semester Switcher"
                aria-expanded={termMenuOpen}
                aria-haspopup="menu"
                aria-controls="termSwitcherMenu"
                data-tip={termMenuOpen ? undefined : 'Switch semester'}
                data-tip-tone="course"
                onClick={onToggleTermMenu}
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
              <div
                className={`term-switcher-menu${termMenuOpen ? ' open' : ''}`}
                id="termSwitcherMenu"
                role="menu"
                aria-label="Semesters"
                aria-hidden={!termMenuOpen}
                inert={!termMenuOpen}
              >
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
                      data-term-id={termItem.termId}
                      className={`term-switcher-item${rowStateCls}`}
                      onClick={() => {
                        onCloseTermMenu();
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
            </div>
            <a
              href="https://www.buet.ac.bd/web/#/"
              target="_blank"
              rel="noopener noreferrer"
              className="buet-ascii-link"
              id="buetAsciiLink"
              aria-label="Official BUET Website (buet.ac.bd)"
              data-tip="Visit BUET's official website"
              data-tip-tone="danger"
            >
              <img
                src={buetAsciiLogo}
                alt="BUET Emblem"
                className="buet-ascii-logo"
                id="buetAsciiArt"
                width={48}
                height={48}
              />
            </a>
            <div
              className="brand-titles"
              id="brandResetBtn"
              role="button"
              tabIndex={0}
              data-tip="Return home"
              data-tip-tone="course"
              aria-label={`${activeTermConfig.brandTitle}: Return to Formulas for all courses and retract all sections`}
              onClick={onBrandReset}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onBrandReset();
                }
              }}
            >
              <h1 className="brand-title">
                <span className="brand-title-full">{activeTermConfig.brandTitle}</span>
                <span className="brand-title-short">
                  BUET EEE · {activeTermConfig.compactCode.replace(/\s*·\s*/g, '/')}
                </span>
              </h1>
              <p className="brand-sub">{activeTermConfig.brandSubtitle}</p>
            </div>
          </div>
        </div>
        <div className="hd-right">
          <div className="tabs" role="tablist" aria-label="Reference Sheet Mode">
            <button
              type="button"
              className={`tab${persisted.tab === 'fm' ? ' active' : ''}`}
              id="tabFm"
              role="tab"
              aria-selected={persisted.tab === 'fm'}
              aria-label="View Formulas Sheet"
              onClick={() => onTabChange('fm')}
            >
              <span>Formulas</span>
              <span className="tn" id="cntFm">
                {fmCount}
              </span>
            </button>
            <button
              type="button"
              className={`tab${persisted.tab === 'thm' ? ' active' : ''}`}
              id="tabThm"
              role="tab"
              aria-selected={persisted.tab === 'thm'}
              aria-label="View Theorems and Definitions Sheet"
              onClick={() => onTabChange('thm')}
            >
              <span className="tab-label-full">Theorems &amp; Definitions</span>
              <span className="tab-label-short">Theorems</span>
              <span className="tn" id="cntThm">
                {thmCount}
              </span>
            </button>
            <button
              type="button"
              className={`tab${persisted.tab === 'prac' ? ' active' : ''}`}
              id="tabPrac"
              role="tab"
              aria-selected={persisted.tab === 'prac'}
              aria-label="View Course Practice Modules and Fullscreen PDF Reader"
              onClick={() => onTabChange('prac')}
            >
              <span>Practice</span>
              <span className="tn" id="cntPrac">
                {pracCount}
              </span>
            </button>
          </div>
          <DoomsdayToggleButton
            examDate={persisted.examDate}
            goalOpen={persisted.goalOpen}
            onToggle={onToggleGoal}
          />
          <button
            type="button"
            id="themeToggleBtn"
            className={`settings-icon-btn theme-toggle-btn${themeMode === 'light' ? ' is-light' : ''}`}
            aria-label={themeMode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            aria-pressed={themeMode === 'light'}
            data-tip={themeMode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            data-tip-tone="neutral"
            onClick={(e) => onToggleTheme(e)}
          >
            <span className="theme-switch-track" aria-hidden="true">
              <span className="theme-switch-thumb">
                <svg
                  className="theme-eclipse-svg"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <mask id="themeEclipseMask">
                    <rect x="0" y="0" width="24" height="24" fill="#ffffff" />
                    <circle className="theme-eclipse-cutout" cx="16.5" cy="9.5" r="5.5" fill="#000000" />
                  </mask>
                  <circle
                    className="theme-eclipse-core"
                    cx="12"
                    cy="12"
                    r="5.2"
                    fill="currentColor"
                    mask="url(#themeEclipseMask)"
                  />
                  <g
                    className="theme-eclipse-rays"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  >
                    <line x1="12" y1="2.2" x2="12" y2="4.4" />
                    <line x1="12" y1="19.6" x2="12" y2="21.8" />
                    <line x1="2.2" y1="12" x2="4.4" y2="12" />
                    <line x1="19.6" y1="12" x2="21.8" y2="12" />
                    <line x1="5.07" y1="5.07" x2="6.63" y2="6.63" />
                    <line x1="17.37" y1="17.37" x2="18.93" y2="18.93" />
                    <line x1="17.37" y1="6.63" x2="18.93" y2="5.07" />
                    <line x1="5.07" y1="18.93" x2="6.63" y2="17.37" />
                  </g>
                </svg>
              </span>
            </span>
          </button>
          <div
            ref={toolsWrapRef}
            className={`tools-menu-wrap${toolsOpen ? ' open' : ''}`}
          >
            <button
              type="button"
              id="settingsBtn"
              className={`settings-icon-btn${toolsOpen ? ' active' : ''}`}
              aria-label="Open Settings Menu"
              aria-expanded={toolsOpen}
              aria-controls="settingsMenu"
              data-tip={toolsOpen ? undefined : 'Settings'}
              data-tip-tone="neutral"
              onClick={onToggleTools}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.85"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="3.2" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
            <div
              id="settingsMenu"
              className={`tools-dropdown settings-menu${toolsOpen ? ' open' : ''}`}
              role="menu"
              aria-hidden={!toolsOpen}
              inert={!toolsOpen}
            >
              <div className="dropdown-sec-label">TOPICS</div>
              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                onClick={() => onExpandCollapseAll(true)}
              >
                <span>Open all topics</span>
              </button>
              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                onClick={() => onExpandCollapseAll(false)}
              >
                <span>Close all topics</span>
              </button>
              <div className="dropdown-divider" />
              <div className="dropdown-sec-label">READING &amp; DISPLAY</div>
              <button
                type="button"
                className={`dropdown-item${themeMode === 'light' ? ' active' : ''}`}
                role="menuitem"
                id="themeMenuBtn"
                onClick={(e) => onToggleTheme(e)}
              >
                <span>Light mode</span>
                <span className={`settings-toggle-pill${themeMode === 'light' ? ' is-on' : ''}`}>
                  {themeMode === 'light' ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                type="button"
                className={`dropdown-item${persisted.singleCol ? ' active' : ''}`}
                role="menuitem"
                onClick={onToggleSingleCol}
              >
                <span>Wide cards (1 per row)</span>
                <span className={`settings-toggle-pill${persisted.singleCol ? ' is-on' : ''}`}>
                  {persisted.singleCol ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                type="button"
                className={`dropdown-item${persisted.hideDetails ? ' active' : ''}`}
                role="menuitem"
                onClick={onToggleHideDetails}
              >
                <span>Formula-only view</span>
                <span className={`settings-toggle-pill${persisted.hideDetails ? ' is-on' : ''}`}>
                  {persisted.hideDetails ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                type="button"
                className={`dropdown-item${persisted.selfTest ? ' active' : ''}`}
                role="menuitem"
                onClick={onToggleSelfTest}
              >
                <span>Blur formulas (self-test)</span>
                <span className={`settings-toggle-pill${persisted.selfTest ? ' is-on' : ''}`}>
                  {persisted.selfTest ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                id="shortcutsMenuBtn"
                onClick={onOpenShortcuts}
              >
                <span>Keyboard shortcuts</span>
                <kbd className="settings-kbd">?</kbd>
              </button>
              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                id="quickTourMenuBtn"
                onClick={onStartQuickTour}
              >
                <span>How to use this site</span>
              </button>
              <div className="dropdown-divider" />
              <div className="dropdown-sec-label">PRINT &amp; OFFLINE</div>
              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                id="printStarredBtn"
                onClick={() => onPrintSheet('starred')}
              >
                <span>Print starred cards</span>
              </button>
              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                id="printUnlearnedBtn"
                onClick={() => onPrintSheet('unlearned')}
              >
                <span>Print unlearned cards</span>
              </button>
              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                id="printCurrentBtn"
                onClick={() => onPrintSheet('current')}
              >
                <span>Print current view</span>
              </button>
              <PWAInstallMenuItem
                onCloseMenu={onCloseTools}
                onInstalled={() => onShowToast('APP INSTALLED FOR OFFLINE USE')}
                onNotify={onShowToast}
              />
              <div className="dropdown-divider" />
              <div className="dropdown-sec-label">BACKUP &amp; FEEDBACK</div>
              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                aria-label="Back up or restore progress"
                onClick={onOpenBackupModal}
              >
                <span>Back up or restore progress</span>
              </button>
              <a
                href={buildReportTypoUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="dropdown-item"
                role="menuitem"
                onClick={onCloseTools}
              >
                <span>Report a mistake</span>
              </a>
              <button
                type="button"
                className="dropdown-item danger"
                role="menuitem"
                onClick={onResetProgress}
              >
                <span>Reset all progress</span>
              </button>
            </div>
          </div>
        </div>
      </div>
      <div
        className={`goal-collapse-shell${persisted.goalOpen ? ' is-open' : ''}`}
        aria-hidden={!persisted.goalOpen}
        inert={!persisted.goalOpen}
      >
        <div className="goal-collapse-inner">
          <div className="goal">
            <div className="goal-progress-wrap">
              <span className="goal-field-label">Mastery target</span>
              <div
                id="pb"
                role="progressbar"
                aria-label="Overall Mastery Progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={masteryStats.pct}
              >
                <div id="pf" style={{ width: `${masteryStats.pct}%` }} />
              </div>
              <span id="ptxt">
                {masteryStats.learnedCount} / {masteryStats.totalCount} ({masteryStats.pct}%)
              </span>
            </div>
            <div className="cdrow">
              <label className="goal-field-label" htmlFor="examDateInput">
                Exam date
              </label>
              <input
                id="examDateInput"
                type="date"
                value={persisted.examDate || ''}
                aria-label="Term final exam date"
                onChange={(e) => onExamDateChange(e.target.value)}
              />
              <DoomsdayDrawerClock examDate={persisted.examDate} goalOpen={persisted.goalOpen} />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
});
