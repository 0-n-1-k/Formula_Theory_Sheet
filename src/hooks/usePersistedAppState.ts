import { useCallback, useEffect, useRef, useState } from 'react';
import { clearOnboardingTourSeen } from '../components/OnboardingTour';
import {
  ACTIVE_STORAGE_KEY,
  DEFAULT_APP_STATE,
  MAX_CARD_NOTE_LENGTH,
  safeReadStorage,
  safeWriteStorage,
  sanitizePersistedState,
  updateSearchHistoryList,
  validateJsonImportPayload,
  type PersistedAppState,
  type StatusFilter,
} from '../utils/storageSafety';

export interface UsePersistedAppStateOptions {
  allowedCourseCodes: ReadonlyArray<string>;
  showToast: (msg: string) => void;
}

export function usePersistedAppState({
  allowedCourseCodes,
  showToast,
}: UsePersistedAppStateOptions) {
  const [persisted, setPersisted] = useState<PersistedAppState>(() =>
    safeReadStorage(
      ACTIVE_STORAGE_KEY,
      DEFAULT_APP_STATE,
      undefined,
      allowedCourseCodes
    )
  );

  const storageWarnedRef = useRef<boolean>(false);
  const suppressNextStorageWriteRef = useRef<boolean>(false);

  useEffect(() => {
    if (suppressNextStorageWriteRef.current) {
      suppressNextStorageWriteRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      const saved = safeWriteStorage(
        ACTIVE_STORAGE_KEY,
        persisted,
        undefined,
        allowedCourseCodes
      );
      if (!saved && !storageWarnedRef.current) {
        storageWarnedRef.current = true;
        showToast('STORAGE FULL OR PRIVATE MODE — PROGRESS NOT SAVED');
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [persisted, allowedCourseCodes, showToast]);

  // Multi-tab progress sync via storage event
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key !== ACTIVE_STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        const incoming = sanitizePersistedState(
          parsed,
          DEFAULT_APP_STATE,
          allowedCourseCodes
        );
        suppressNextStorageWriteRef.current = true;
        setPersisted((prev) => ({
          ...prev,
          learned: incoming.learned,
          starred: incoming.starred,
          notes: incoming.notes,
          examDate: incoming.examDate,
          searchHistory: incoming.searchHistory,
        }));
      } catch {
        // Ignore malformed cross-tab storage payloads
      }
    };
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, [allowedCourseCodes]);

  useEffect(() => {
    document.body.dataset.course = persisted.course;
  }, [persisted.course]);

  // Sync body classes for Self-Test, Hide Details, and Single-Column Layout
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.classList.toggle('self-test', Boolean(persisted.selfTest));
  }, [persisted.selfTest]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.classList.toggle('single-col', Boolean(persisted.singleCol));
  }, [persisted.singleCol]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.classList.toggle('hide-details', Boolean(persisted.hideDetails));
  }, [persisted.hideDetails]);

  const recordSearchHistory = useCallback((rawQuery: string) => {
    const trimmed = (rawQuery || '').trim();
    if (trimmed.length < 2) return;
    setPersisted((prev) => {
      const nextHistory = updateSearchHistoryList(prev.searchHistory, trimmed);
      return { ...prev, searchHistory: nextHistory };
    });
  }, []);

  const handleClearAllHistory = useCallback(() => {
    setPersisted((prev) => ({ ...prev, searchHistory: [] }));
  }, []);

  const handleDeleteHistoryItem = useCallback((itemToRemove: string) => {
    setPersisted((prev) => ({
      ...prev,
      searchHistory: (prev.searchHistory || []).filter(
        (item) => item.toLowerCase() !== itemToRemove.toLowerCase()
      ),
    }));
  }, []);

  const handleStatusChange = useCallback((status: StatusFilter) => {
    setPersisted((prev) => ({ ...prev, status }));
  }, []);

  const handleToggleGoal = useCallback(() => {
    setPersisted((prev) => ({ ...prev, goalOpen: !prev.goalOpen }));
  }, []);

  const handleToggleStar = useCallback((id: string) => {
    setPersisted((prev) => {
      const nextStarred = { ...prev.starred };
      if (nextStarred[id]) delete nextStarred[id];
      else nextStarred[id] = true;
      return { ...prev, starred: nextStarred };
    });
  }, []);

  const handleToggleLearned = useCallback((id: string, checked: boolean) => {
    setPersisted((prev) => {
      const nextLearned = { ...prev.learned };
      if (checked) nextLearned[id] = true;
      else delete nextLearned[id];
      return { ...prev, learned: nextLearned };
    });
  }, []);

  const handleSaveNote = useCallback(
    (id: string, rawNote: string) => {
      const trimmed = rawNote.trim().slice(0, MAX_CARD_NOTE_LENGTH);
      setPersisted((prev) => {
        const nextNotes = { ...(prev.notes || {}) };
        if (trimmed.length === 0) {
          delete nextNotes[id];
        } else {
          nextNotes[id] = trimmed;
        }
        return { ...prev, notes: nextNotes };
      });
      showToast(trimmed.length > 0 ? 'MARGIN NOTE SAVED' : 'MARGIN NOTE CLEARED');
    },
    [showToast]
  );

  const handleToggleSelfTest = useCallback(() => {
    setPersisted((prev) => {
      const next = !prev.selfTest;
      if (typeof document !== 'undefined') {
        document.body.classList.toggle('self-test', next);
      }
      showToast(next ? 'SELF-TEST BLUR ENABLED' : 'SELF-TEST BLUR DISABLED');
      return { ...prev, selfTest: next };
    });
  }, [showToast]);

  const handleToggleHideDetails = useCallback(() => {
    setPersisted((prev) => {
      const next = !prev.hideDetails;
      if (typeof document !== 'undefined') {
        document.body.classList.toggle('hide-details', next);
      }
      showToast(next ? 'DETAILS HIDDEN' : 'DETAILS VISIBLE');
      return { ...prev, hideDetails: next };
    });
  }, [showToast]);

  const handleToggleSingleCol = useCallback(() => {
    setPersisted((prev) => {
      const next = !prev.singleCol;
      if (typeof document !== 'undefined') {
        document.body.classList.toggle('single-col', next);
      }
      showToast(next ? 'SINGLE-COLUMN VIEW' : 'MULTI-COLUMN GRID VIEW');
      return { ...prev, singleCol: next };
    });
  }, [showToast]);

  const resetProgress = useCallback(
    (onAfterReset?: () => void) => {
      if (!window.confirm('Reset all learned and starred progress? This cannot be undone.')) {
        return;
      }
      clearOnboardingTourSeen();
      setPersisted((prev) => ({
        ...prev,
        learned: {},
        starred: {},
      }));
      onAfterReset?.();
      showToast('PROGRESS RESET COMPLETE');
    },
    [showToast]
  );

  const applyImportedJson = useCallback(
    (rawJson: string, allKnownCardIds: ReadonlySet<string>): boolean => {
      const validation = validateJsonImportPayload(rawJson, allKnownCardIds);
      if (!validation.ok || !validation.data) {
        showToast(validation.error || 'INVALID JSON FORMAT');
        return false;
      }
      setPersisted((prev) => ({
        ...prev,
        learned: validation.data!.learned,
        starred: validation.data!.starred,
        notes: validation.data!.notes ?? prev.notes,
        examDate: validation.data!.examDate ?? prev.examDate,
      }));
      const stats = validation.stats;
      if (stats) {
        const ignoredTotal =
          stats.ignoredLearnedCount + stats.ignoredStarredCount + stats.ignoredNotesCount;
        const notesSuffix = stats.notesCount > 0 ? `, ${stats.notesCount} NOTES` : '';
        const baseMsg = `RESTORED ${stats.learnedCount} LEARNED, ${stats.starredCount} STARRED${notesSuffix}`;
        showToast(ignoredTotal > 0 ? `${baseMsg} (${ignoredTotal} IGNORED)` : baseMsg);
      } else {
        showToast('PROGRESS RESTORED');
      }
      return true;
    },
    [showToast]
  );

  return {
    persisted,
    setPersisted,
    recordSearchHistory,
    handleClearAllHistory,
    handleDeleteHistoryItem,
    handleStatusChange,
    handleToggleGoal,
    handleToggleStar,
    handleToggleLearned,
    handleSaveNote,
    handleToggleSelfTest,
    handleToggleHideDetails,
    handleToggleSingleCol,
    resetProgress,
    applyImportedJson,
  };
}
