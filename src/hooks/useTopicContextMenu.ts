import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { TopicContextMenuState } from '../components/TopicContextMenu';
import type { TopicSectionRecord } from '../utils/contentParser';
import { getCourseLedgerMeta } from '../utils/courseLedger';
import { copyTextToClipboard, type PersistedAppState, type TabMode } from '../utils/storageSafety';
import {
  buildTopicDeepLinkUrl,
  formatTopicFormulasForCopy,
} from '../utils/topicContextMenu';

export interface UseTopicContextMenuOptions {
  courseBadgeByCode: ReadonlyMap<string, string>;
  isGenSelected: boolean;
  tab: TabMode;
  fmSections: ReadonlyArray<TopicSectionRecord>;
  thmSections: ReadonlyArray<TopicSectionRecord>;
  genSections: ReadonlyArray<TopicSectionRecord>;
  hasActiveSearch: boolean;
  setPersisted: React.Dispatch<React.SetStateAction<PersistedAppState>>;
  setToolsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setTermMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setOpenTopics: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setSearchToggledTopics: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  pulseSelectedTopic: (topicId: string) => void;
  startTopicQuiz: (section: TopicSectionRecord) => void;
  showToast: (msg: string) => void;
}

export function useTopicContextMenu({
  courseBadgeByCode,
  isGenSelected,
  tab,
  fmSections,
  thmSections,
  genSections,
  hasActiveSearch,
  setPersisted,
  setToolsOpen,
  setTermMenuOpen,
  setSidebarOpen,
  setOpenTopics,
  setSearchToggledTopics,
  pulseSelectedTopic,
  startTopicQuiz,
  showToast,
}: UseTopicContextMenuOptions) {
  const [topicContextMenu, setTopicContextMenu] = useState<TopicContextMenuState | null>(null);
  const [printOnlyTopicId, setPrintOnlyTopicId] = useState<string | null>(null);
  const printTimerRef = useRef<number | null>(null);
  const printFallbackTimerRef = useRef<number | null>(null);
  const printCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (printTimerRef.current !== null) window.clearTimeout(printTimerRef.current);
      if (printFallbackTimerRef.current !== null) {
        window.clearTimeout(printFallbackTimerRef.current);
      }
      if (printCleanupRef.current) {
        window.removeEventListener('afterprint', printCleanupRef.current);
        printCleanupRef.current = null;
      }
    };
  }, []);

  const handleOpenTopicContextMenu = useCallback(
    (
      section: TopicSectionRecord,
      anchorX: number,
      anchorY: number,
      source: 'mouse' | 'touch' | 'keyboard',
      triggerEl: HTMLElement | null
    ) => {
      let liveSignal = '';
      if (triggerEl && typeof window !== 'undefined') {
        try {
          liveSignal = window
            .getComputedStyle(triggerEl)
            .getPropertyValue('--course-signal')
            .trim();
        } catch {
          liveSignal = '';
        }
      }
      setToolsOpen(false);
      setTermMenuOpen(false);
      setTopicContextMenu({
        section,
        courseBadge:
          courseBadgeByCode.get(section.course) ||
          getCourseLedgerMeta(section.course).displayCode,
        anchorX,
        anchorY,
        source,
        courseSignal: liveSignal,
        triggerEl,
      });
    },
    [courseBadgeByCode, setToolsOpen, setTermMenuOpen]
  );

  const handleCloseTopicContextMenu = useCallback(() => {
    setTopicContextMenu(null);
  }, []);

  const handleTopicMarkAllLearned = useCallback(
    (section: TopicSectionRecord) => {
      if (section.course === 'GEN' || section.cards.length === 0) return;
      setPersisted((prev) => {
        const nextLearned = { ...prev.learned };
        for (const card of section.cards) {
          nextLearned[card.id] = true;
        }
        return { ...prev, learned: nextLearned };
      });
      showToast(`MARKED ${section.cards.length} LEARNED // ${section.title}`);
    },
    [setPersisted, showToast]
  );

  const handleTopicMarkAllUnlearned = useCallback(
    (section: TopicSectionRecord) => {
      if (section.course === 'GEN' || section.cards.length === 0) return;
      setPersisted((prev) => {
        const nextLearned = { ...prev.learned };
        for (const card of section.cards) {
          delete nextLearned[card.id];
        }
        return { ...prev, learned: nextLearned };
      });
      showToast(`CLEARED LEARNED // ${section.title}`);
    },
    [setPersisted, showToast]
  );

  const handleTopicStarAll = useCallback(
    (section: TopicSectionRecord) => {
      if (section.cards.length === 0) return;
      setPersisted((prev) => {
        const nextStarred = { ...prev.starred };
        for (const card of section.cards) {
          nextStarred[card.id] = true;
        }
        return { ...prev, starred: nextStarred };
      });
      showToast(`STARRED ${section.cards.length} CARDS // ${section.title}`);
    },
    [setPersisted, showToast]
  );

  const handleTopicUnstarAll = useCallback(
    (section: TopicSectionRecord) => {
      if (section.cards.length === 0) return;
      setPersisted((prev) => {
        const nextStarred = { ...prev.starred };
        for (const card of section.cards) {
          delete nextStarred[card.id];
        }
        return { ...prev, starred: nextStarred };
      });
      showToast(`UNSTARRED ALL // ${section.title}`);
    },
    [setPersisted, showToast]
  );

  const handleTopicQuiz = useCallback(
    (section: TopicSectionRecord) => {
      startTopicQuiz(section);
    },
    [startTopicQuiz]
  );

  const handleTopicFocusOnly = useCallback(
    (section: TopicSectionRecord) => {
      const targetSections = isGenSelected
        ? genSections
        : tab === 'thm'
        ? [...thmSections, ...genSections]
        : [...fmSections, ...genSections];
      setOpenTopics((prev) => {
        const next = { ...prev };
        for (const sec of targetSections) {
          next[sec.id] = sec.id === section.id;
        }
        next[section.id] = true;
        return next;
      });
      if (hasActiveSearch) {
        setSearchToggledTopics(() => {
          const next: Record<string, boolean> = {};
          for (const sec of targetSections) {
            next[sec.id] = sec.id === section.id;
          }
          return next;
        });
      }
      setSidebarOpen(false);
      pulseSelectedTopic(section.id);
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          document.getElementById(section.id)?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        });
      }
      showToast(`FOCUSED // ${section.title}`);
    },
    [
      isGenSelected,
      tab,
      fmSections,
      thmSections,
      genSections,
      hasActiveSearch,
      setOpenTopics,
      setSearchToggledTopics,
      setSidebarOpen,
      pulseSelectedTopic,
      showToast,
    ]
  );

  const handleTopicCopyLink = useCallback(
    async (section: TopicSectionRecord) => {
      const pathname =
        typeof window !== 'undefined' && window.location?.pathname
          ? window.location.pathname
          : '/';
      const currentSearch =
        typeof window !== 'undefined' && window.location?.search
          ? new URLSearchParams(window.location.search)
          : new URLSearchParams();
      const termParam = currentSearch.get('term');
      const searchSuffix = termParam ? `?term=${encodeURIComponent(termParam)}` : '';
      const url = buildTopicDeepLinkUrl(section.id, undefined, `${pathname}${searchSuffix}`);
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(
          null,
          '',
          `${pathname}${searchSuffix}#${encodeURIComponent(section.id)}`
        );
      }
      const ok = await copyTextToClipboard(url);
      showToast(ok ? `COPIED LINK // #${section.id}` : 'TOPIC HASH UPDATED IN ADDRESS BAR');
    },
    [showToast]
  );

  const handleTopicCopyAllFormulas = useCallback(
    async (section: TopicSectionRecord, courseBadge: string) => {
      const { text, count } = formatTopicFormulasForCopy(section, courseBadge);
      if (count === 0) {
        showToast('NO FORMULAS TO COPY');
        return;
      }
      const ok = await copyTextToClipboard(text);
      showToast(
        ok ? `COPIED ${count} FORMULAS // ${section.title}` : 'COPY FAILED — SELECT MANUALLY'
      );
    },
    [showToast]
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (printOnlyTopicId) {
      document.body.dataset.printTopic = printOnlyTopicId;
    } else {
      delete document.body.dataset.printTopic;
    }
    return () => {
      delete document.body.dataset.printTopic;
    };
  }, [printOnlyTopicId]);

  const handleTopicPrint = useCallback(
    (section: TopicSectionRecord) => {
      if (typeof window === 'undefined') return;
      setSidebarOpen(false);
      setOpenTopics((prev) => ({ ...prev, [section.id]: true }));
      if (hasActiveSearch) {
        setSearchToggledTopics((prev) => ({ ...prev, [section.id]: true }));
      }
      setPrintOnlyTopicId(section.id);
      showToast(`PREPARING A4 PRINT // ${section.title}`);

      const cleanup = () => {
        setPrintOnlyTopicId(null);
        window.removeEventListener('afterprint', cleanup);
        if (printTimerRef.current !== null) {
          window.clearTimeout(printTimerRef.current);
          printTimerRef.current = null;
        }
        if (printFallbackTimerRef.current !== null) {
          window.clearTimeout(printFallbackTimerRef.current);
          printFallbackTimerRef.current = null;
        }
        if (printCleanupRef.current === cleanup) printCleanupRef.current = null;
      };
      printCleanupRef.current?.();
      printCleanupRef.current = cleanup;
      window.addEventListener('afterprint', cleanup);

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          printTimerRef.current = window.setTimeout(() => {
            printTimerRef.current = null;
            window.print();
            // Fallback cleanup if browser suppresses afterprint event
            printFallbackTimerRef.current = window.setTimeout(cleanup, 1500);
          }, 120);
        });
      });
    },
    [hasActiveSearch, setSidebarOpen, setOpenTopics, setSearchToggledTopics, showToast]
  );

  return {
    topicContextMenu,
    printOnlyTopicId,
    handleOpenTopicContextMenu,
    handleCloseTopicContextMenu,
    handleTopicMarkAllLearned,
    handleTopicMarkAllUnlearned,
    handleTopicStarAll,
    handleTopicUnstarAll,
    handleTopicQuiz,
    handleTopicFocusOnly,
    handleTopicCopyLink,
    handleTopicCopyAllFormulas,
    handleTopicPrint,
  };
}
