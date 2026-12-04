import type React from 'react';
import { useCallback, useState } from 'react';
import {
  createFlashcardQueue,
  gradeFlashcardQueue,
  type FlashcardQueueState,
} from '../utils/activeRecall';
import type { TopicSectionRecord } from '../utils/contentParser';
import type { FormulaCardRecord } from '../utils/formulaSearch';
import type { PersistedAppState } from '../utils/storageSafety';
import type { IndexedCardEntry } from './usePdfFullscreenHud';

export interface UseFlashcardQueueOptions {
  visibleIds: ReadonlyArray<string>;
  activeIndexedPool: ReadonlyArray<IndexedCardEntry>;
  cardById: ReadonlyMap<string, FormulaCardRecord>;
  setPersisted: React.Dispatch<React.SetStateAction<PersistedAppState>>;
  setToolsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  showToast: (msg: string) => void;
}

export function useFlashcardQueue({
  visibleIds,
  activeIndexedPool,
  cardById,
  setPersisted,
  setToolsOpen,
  setSidebarOpen,
  showToast,
}: UseFlashcardQueueOptions) {
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [modalMode, setModalMode] = useState<'flashcard' | 'io'>('io');
  const [activeFlashcard, setActiveFlashcard] = useState<FormulaCardRecord | null>(null);
  const [flashcardQueue, setFlashcardQueue] = useState<FlashcardQueueState>({
    queue: [],
    reviewedCount: 0,
    gotItCount: 0,
    requeuedIds: {},
  });
  const [flashcardRevealed, setFlashcardRevealed] = useState<boolean>(false);
  const [flashcardTopicScope, setFlashcardTopicScope] = useState<TopicSectionRecord | null>(null);
  const [importJsonText, setImportJsonText] = useState<string>('');

  const pickRandomFlashcard = useCallback(() => {
    const visibleSet = new Set(visibleIds);
    const pool = activeIndexedPool
      .map((item) => item.card)
      .filter((c) => visibleSet.has(c.id));
    if (pool.length === 0) {
      showToast('NO VISIBLE CARDS IN CURRENT FILTER');
      return;
    }
    const nextQueue = createFlashcardQueue(
      pool.map((c) => c.id),
      { currentCardId: activeFlashcard?.id ?? null }
    );
    const firstCard = nextQueue.queue[0] ? cardById.get(nextQueue.queue[0]) || pool[0] : pool[0];
    setFlashcardTopicScope(null);
    setFlashcardQueue(nextQueue);
    setActiveFlashcard(firstCard);
    setFlashcardRevealed(false);
    setModalMode('flashcard');
    setToolsOpen(false);
    setModalOpen(true);
  }, [visibleIds, activeIndexedPool, activeFlashcard, cardById, setToolsOpen, showToast]);

  const startTopicQuiz = useCallback(
    (section: TopicSectionRecord) => {
      if (section.cards.length === 0) {
        showToast('NO CARDS IN THIS TOPIC');
        return;
      }
      const nextQueue = createFlashcardQueue(
        section.cards.map((c) => c.id),
        { currentCardId: null }
      );
      const firstCard = nextQueue.queue[0]
        ? cardById.get(nextQueue.queue[0]) || section.cards[0]
        : section.cards[0];
      setFlashcardTopicScope(section);
      setFlashcardQueue(nextQueue);
      setActiveFlashcard(firstCard);
      setFlashcardRevealed(false);
      setModalMode('flashcard');
      setToolsOpen(false);
      setSidebarOpen(false);
      setModalOpen(true);
    },
    [cardById, setToolsOpen, setSidebarOpen, showToast]
  );

  const handleGradeFlashcard = useCallback(
    (grade: 'review' | 'got-it') => {
      if (!activeFlashcard) return;
      const result = gradeFlashcardQueue(flashcardQueue, grade);
      const gradedCard = result.gradedCardId ? cardById.get(result.gradedCardId) : activeFlashcard;

      if (result.gradedCardId) {
        if (grade === 'review') {
          setPersisted((prev) => ({
            ...prev,
            starred: { ...prev.starred, [result.gradedCardId!]: true },
          }));
          showToast('STARRED & RE-QUEUED FOR SOONER REVIEW');
        } else {
          if (gradedCard?.course !== 'GEN') {
            setPersisted((prev) => ({
              ...prev,
              learned: { ...prev.learned, [result.gradedCardId!]: true },
            }));
          }
          showToast(
            result.nextCardId ? 'MARKED LEARNED — NEXT CARD' : 'DECK COMPLETE — ALL CARDS MASTERED'
          );
        }
      }

      setFlashcardQueue(result.nextState);
      setFlashcardRevealed(false);
      setActiveFlashcard(result.nextCardId ? cardById.get(result.nextCardId) || null : null);
    },
    [activeFlashcard, flashcardQueue, cardById, setPersisted, showToast]
  );

  const handleSkipFlashcard = useCallback(() => {
    if (flashcardQueue.queue.length <= 1) {
      setFlashcardRevealed(false);
      return;
    }
    const [current, ...rest] = flashcardQueue.queue;
    const rotated = [...rest, current];
    setFlashcardQueue((prev) => ({ ...prev, queue: rotated }));
    setFlashcardRevealed(false);
    setActiveFlashcard(cardById.get(rotated[0]) || null);
  }, [flashcardQueue.queue, cardById]);

  const openBackupModal = useCallback(
    (jsonText: string) => {
      setActiveFlashcard(null);
      setModalMode('io');
      setImportJsonText(jsonText);
      setToolsOpen(false);
      setModalOpen(true);
    },
    [setToolsOpen]
  );

  return {
    modalOpen,
    setModalOpen,
    modalMode,
    setModalMode,
    activeFlashcard,
    setActiveFlashcard,
    flashcardQueue,
    flashcardRevealed,
    setFlashcardRevealed,
    flashcardTopicScope,
    importJsonText,
    setImportJsonText,
    pickRandomFlashcard,
    startTopicQuiz,
    openBackupModal,
    handleGradeFlashcard,
    handleSkipFlashcard,
  };
}
