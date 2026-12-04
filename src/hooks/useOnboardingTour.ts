import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { hasSeenOnboardingTour } from '../components/OnboardingTour';
import type { TopicSectionRecord } from '../utils/contentParser';
import type { CourseCode, PersistedAppState, TabMode } from '../utils/storageSafety';

export interface UseOnboardingTourOptions {
  isPdfFullscreenRef: React.MutableRefObject<boolean>;
  tab: TabMode;
  course: CourseCode;
  isGenSelected: boolean;
  fmSections: ReadonlyArray<TopicSectionRecord>;
  thmSections: ReadonlyArray<TopicSectionRecord>;
  setBentoOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPersisted: React.Dispatch<React.SetStateAction<PersistedAppState>>;
  setOpenTopics: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}

export function useOnboardingTour({
  isPdfFullscreenRef,
  tab,
  course,
  isGenSelected,
  fmSections,
  thmSections,
  setBentoOpen,
  setPersisted,
  setOpenTopics,
}: UseOnboardingTourOptions) {
  const [tourOpen, setTourOpen] = useState<boolean>(false);

  useEffect(() => {
    if (hasSeenOnboardingTour()) return;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return;
    }
    const timer = window.setTimeout(() => {
      if (!isPdfFullscreenRef.current) {
        setTourOpen(true);
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [isPdfFullscreenRef]);

  const handleTourStepEnter = useCallback(
    (stepId: string) => {
      if (stepId === 'dashboard') {
        setBentoOpen(true);
        setPersisted((prev) => (prev.tab === 'prac' ? { ...prev, tab: 'fm' } : prev));
      } else if (stepId === 'topic-actions') {
        setPersisted((prev) => (prev.tab === 'prac' ? { ...prev, tab: 'fm' } : prev));
      } else if (stepId === 'cards') {
        setPersisted((prev) => (prev.tab === 'prac' ? { ...prev, tab: 'fm' } : prev));
        setOpenTopics((prev) => {
          const activeList =
            tab === 'thm' && !isGenSelected ? thmSections : fmSections;
          const visibleCandidate = activeList.find(
            (s) => course === 'ALL' || s.course === course
          );
          if (!visibleCandidate) return prev;
          const anyAlreadyOpen = activeList.some(
            (s) => (course === 'ALL' || s.course === course) && prev[s.id]
          );
          if (anyAlreadyOpen) return prev;
          return { ...prev, [visibleCandidate.id]: true };
        });
      }
    },
    [tab, course, isGenSelected, fmSections, thmSections, setBentoOpen, setPersisted, setOpenTopics]
  );

  return {
    tourOpen,
    setTourOpen,
    handleTourStepEnter,
  };
}
