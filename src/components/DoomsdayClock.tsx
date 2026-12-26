import React, { memo, useEffect, useState } from 'react';

function formatDoomsdayParts(examDate: string, nowMs: number) {
  if (!examDate) return null;
  const target = new Date(`${examDate}T09:00:00`);
  const diff = target.getTime() - nowMs;
  if (Number.isNaN(diff)) return null;
  const absDiff = Math.abs(diff);
  const totalSec = Math.floor(absDiff / 1000);
  const days = String(Math.floor(totalSec / 86400)).padStart(2, '0');
  const hrs = String(Math.floor((totalSec % 86400) / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  const prefix = diff >= 0 ? 'FINALS' : 'FINALS +';
  return { days, hrs, mins, secs, prefix };
}

export interface DoomsdayToggleButtonProps {
  examDate: string;
  goalOpen: boolean;
  onToggle: () => void;
}

export const DoomsdayToggleButton = memo(function DoomsdayToggleButton({
  examDate,
  goalOpen,
  onToggle,
}: DoomsdayToggleButtonProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) {
        setNowMs(Date.now());
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const parts = formatDoomsdayParts(examDate, nowMs);
  const isIconOnly = goalOpen || !parts;

  return (
    <button
      type="button"
      className={`goal-toggle-btn${goalOpen ? ' active' : ' is-closed-live'}${isIconOnly ? ' is-icon-only' : ''}`}
      id="goalToggleBtn"
      aria-label={
        isIconOnly
          ? 'Adjust exam date'
          : 'Toggle Study Progress and Exam Countdown Drawer'
      }
      aria-expanded={goalOpen}
      data-tip={goalOpen ? 'Hide exam countdown' : 'Set your exam date'}
      data-tip-tone="danger"
      onClick={onToggle}
    >
      {!goalOpen && parts ? (
        <span className="doomsday-btn-live">
          <span className="doomsday-tag">{parts.prefix}</span>
          <span className="doomsday-segments">
            <span className="dd-seg dd-seg-day">
              <span className="dd-val">{parts.days}</span>
              <span className="dd-unit">D</span>
            </span>
            <span className="dd-sep dd-sep-dh">:</span>
            <span className="dd-seg dd-seg-hr">
              <span className="dd-val">{parts.hrs}</span>
              <span className="dd-unit">H</span>
            </span>
            <span className="dd-sep dd-sep-min">:</span>
            <span className="dd-seg dd-seg-min">
              <span className="dd-val">{parts.mins}</span>
              <span className="dd-unit">M</span>
            </span>
            <span className="dd-sep dd-sep-sec">:</span>
            <span className="dd-seg dd-seg-sec">
              <span className="dd-val">{parts.secs}</span>
              <span className="dd-unit">S</span>
            </span>
          </span>
        </span>
      ) : (
        <span className="goal-calendar-icon" aria-hidden="true">
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
            <line x1="16" y1="2.5" x2="16" y2="6.5" />
            <line x1="8" y1="2.5" x2="8" y2="6.5" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
        </span>
      )}
    </button>
  );
});

export const DoomsdayDrawerClock = memo(function DoomsdayDrawerClock({
  examDate,
  goalOpen = true,
}: {
  examDate: string;
  goalOpen?: boolean;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!goalOpen || !examDate) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      if (!document.hidden) {
        setNowMs(Date.now());
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [goalOpen, examDate]);

  const parts = formatDoomsdayParts(examDate, nowMs);
  if (!parts) {
    return (
      <span id="cdt" className="is-static">
        <span className="doomsday-tag">FINALS</span>
        <span>Set exam date for countdown</span>
      </span>
    );
  }

  return (
    <span id="cdt" className="is-static">
      <span className="doomsday-tag">{parts.prefix}</span>
      <span className="doomsday-segments">
        <span className="dd-seg">
          <span className="dd-val">{parts.days}</span>
          <span className="dd-unit">D</span>
        </span>
        <span className="dd-sep">:</span>
        <span className="dd-seg">
          <span className="dd-val">{parts.hrs}</span>
          <span className="dd-unit">H</span>
        </span>
        <span className="dd-sep">:</span>
        <span className="dd-seg">
          <span className="dd-val">{parts.mins}</span>
          <span className="dd-unit">M</span>
        </span>
        <span className="dd-sep">:</span>
        <span className="dd-seg">
          <span className="dd-val">{parts.secs}</span>
          <span className="dd-unit">S</span>
        </span>
      </span>
    </span>
  );
});
