import React, { memo } from 'react';
import { useThemeMode } from '../hooks/useThemeMode';

/**
 * Isolated theme switch button subscribed directly to the external theme store.
 * Clicking it updates only this button and the settings menu row — never App.tsx or cards.
 */
export const ThemeToggleButton = memo(function ThemeToggleButton() {
  const { themeMode, toggleThemeMode } = useThemeMode();
  const isLight = themeMode === 'light';

  return (
    <button
      type="button"
      id="themeToggleBtn"
      className={`settings-icon-btn theme-toggle-btn${isLight ? ' is-light' : ''}`}
      aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
      aria-pressed={isLight}
      data-tip={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
      data-tip-tone="neutral"
      onClick={(e) => toggleThemeMode(e)}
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
              <circle
                className="theme-eclipse-cutout"
                cx="16.5"
                cy="9.5"
                r="5.5"
                fill="#000000"
              />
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
  );
});

export const ThemeSettingsMenuItem = memo(function ThemeSettingsMenuItem() {
  const { themeMode, toggleThemeMode } = useThemeMode();
  const isLight = themeMode === 'light';

  return (
    <button
      type="button"
      className={`dropdown-item${isLight ? ' active' : ''}`}
      role="menuitem"
      id="themeMenuBtn"
      onClick={(e) => toggleThemeMode(e)}
    >
      <span>Light mode</span>
      <span className={`settings-toggle-pill${isLight ? ' is-on' : ''}`}>
        {isLight ? 'ON' : 'OFF'}
      </span>
    </button>
  );
});
