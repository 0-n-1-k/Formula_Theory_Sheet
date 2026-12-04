import React, { memo } from 'react';
import type { TheoremCategoryFilter } from '../utils/formulaSearch';
import type { CourseCode, StatusFilter, TabMode } from '../utils/storageSafety';

export interface SearchBarProps {
  fmbarRef: React.RefObject<HTMLElement | null>;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  hidden: boolean;
  searchInput: string;
  hasQuery: boolean;
  isZeroMatch: boolean;
  searchFocused: boolean;
  showSearchDropdown: boolean;
  hasDeferredTokens: boolean;
  course: CourseCode;
  status: StatusFilter;
  tab: TabMode;
  isGenSelected: boolean;
  visibleCards: number;
  totalCardsInScope: number;
  genMatchedCardsCount: number;
  genTotalCount: number;
  searchHistory: ReadonlyArray<string> | undefined;
  quickShortcuts: ReadonlyArray<string>;
  thmFilter: TheoremCategoryFilter;
  onSearchChange: (value: string) => void;
  onSearchFocus: () => void;
  onSearchBlur: () => void;
  onSearchSubmit: (value: string) => void;
  onClearSearch: () => void;
  onClearAllHistory: () => void;
  onSelectHistoryOrShortcut: (query: string) => void;
  onDeleteHistoryItem: (item: string) => void;
  onToggleThmFilter: (next: 'theorems' | 'definitions') => void;
}

export const SearchBar = memo(function SearchBar({
  fmbarRef,
  searchInputRef,
  hidden,
  searchInput,
  hasQuery,
  isZeroMatch,
  searchFocused,
  showSearchDropdown,
  hasDeferredTokens,
  course,
  status,
  tab,
  isGenSelected,
  visibleCards,
  totalCardsInScope,
  genMatchedCardsCount,
  genTotalCount,
  searchHistory,
  quickShortcuts,
  thmFilter,
  onSearchChange,
  onSearchFocus,
  onSearchBlur,
  onSearchSubmit,
  onClearSearch,
  onClearAllHistory,
  onSelectHistoryOrShortcut,
  onDeleteHistoryItem,
  onToggleThmFilter,
}: SearchBarProps) {
  return (
    <section
      id="fmbar"
      ref={fmbarRef}
      aria-label="Search and Study Controls"
      hidden={hidden}
    >
      <div className="fmbar-inner">
        <div className="controls-utility-row">
          <div
            className={`search-wrap${hasQuery ? ' has-query' : ''}${isZeroMatch ? ' zero-match' : ''}`}
            role="search"
          >
            <input
              ref={searchInputRef}
              type="search"
              id="fmq"
              maxLength={120}
              value={searchInput}
              onFocus={onSearchFocus}
              onBlur={onSearchBlur}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchInput.trim().length >= 2) {
                  onSearchSubmit(searchInput);
                }
              }}
              placeholder="Search formulas, theories or definitions"
              aria-label="Search formulas, theories or definitions (Press / or Ctrl+K to focus)"
              autoComplete="off"
              spellCheck={false}
            />
            <span className="search-right-meta">
              <button
                type="button"
                className="search-clear-btn"
                aria-label="Clear search query"
                hidden={!searchInput}
                onClick={onClearSearch}
              >
                CLR
              </button>
              <kbd
                className="search-kbd-hint"
                aria-hidden="true"
                hidden={searchFocused || hasQuery}
              >
                /
              </kbd>
              <span className="fmstat" role="status" aria-live="polite">
                {(hasDeferredTokens || status === 'starred') && course === 'ALL'
                  ? `${visibleCards + genMatchedCardsCount} / ${
                      totalCardsInScope + (genMatchedCardsCount > 0 ? genTotalCount : 0)
                    }`
                  : `${visibleCards} / ${totalCardsInScope}`}
              </span>
            </span>

            <div
              className={`search-history-dropdown${showSearchDropdown ? ' open' : ''}`}
              role="listbox"
              aria-label="Recent searches and quick shortcuts"
              aria-hidden={!showSearchDropdown}
              inert={!showSearchDropdown}
              onMouseDown={(e) => e.preventDefault()}
            >
              {(searchHistory?.length ?? 0) > 0 ? (
                <>
                  <div className="sh-header">
                    <span className="sh-label">RECENT SEARCHES</span>
                    <button
                      type="button"
                      className="sh-clear-all"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={onClearAllHistory}
                    >
                      [CLEAR ALL]
                    </button>
                  </div>
                  <div className="sh-list">
                    {(searchHistory || []).map((histItem) => (
                      <div key={histItem} className="sh-item">
                        <button
                          type="button"
                          className="sh-item-query"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => onSelectHistoryOrShortcut(histItem)}
                        >
                          {histItem}
                        </button>
                        <button
                          type="button"
                          className="sh-item-del"
                          aria-label={`Remove ${histItem} from search history`}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => onDeleteHistoryItem(histItem)}
                        >
                          [×]
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              ) : null}

              <div className="sh-shortcuts">
                <span className="sh-label">QUICK SHORTCUTS:</span>
                {quickShortcuts.map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    className="sh-shortcut-pill"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onSelectHistoryOrShortcut(sc)}
                  >
                    {sc}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="utility-pods">
            <div
              className="chip-group"
              id="thmTypeGroup"
              role="group"
              aria-label="Filter Theorems and Definitions by category"
              hidden={tab !== 'thm' || isGenSelected}
            >
              <button
                type="button"
                className={`chip-btn${thmFilter === 'theorems' ? ' active' : ''}`}
                id="btnFilterTheorems"
                data-thm-type="theorems"
                aria-pressed={thmFilter === 'theorems'}
                aria-label="Keep Theorems, Laws, Principles and everything else"
                onClick={() => onToggleThmFilter('theorems')}
              >
                Theorems &amp; Laws
              </button>
              <button
                type="button"
                className={`chip-btn${thmFilter === 'definitions' ? ' active' : ''}`}
                id="btnFilterDefinitions"
                data-thm-type="definitions"
                aria-pressed={thmFilter === 'definitions'}
                aria-label="Keep Definitions only"
                onClick={() => onToggleThmFilter('definitions')}
              >
                Definitions
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});
