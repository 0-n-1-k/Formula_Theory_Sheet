import { useEffect, useMemo, useState } from 'react';
import { isEmbeddingModelLoaded } from '../utils/embeddingModel';
import {
  CONFIDENT_LEXICAL_THRESHOLD,
  rankBySemanticSimilarity,
  type SearchRankingMode,
} from '../utils/semanticSearch';

export function canAutoLoadSemanticModel(): boolean {
  if (typeof navigator === 'undefined') return true;
  const conn = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  if (!conn) return true;
  if (conn.saveData) return false;
  if (conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g') return false;
  return true;
}

export function useSemanticSearchState(
  deferredQuery: string,
  bestLexicalConfidence: number,
  searchDebugMode: SearchRankingMode
): Map<string, number> | null {
  const [semanticResult, setSemanticResult] = useState<{
    query: string;
    scores: Map<string, number>;
  } | null>(null);

  // Debounced semantic similarity scoring (220ms) — auto-activates only when lexical confidence is low
  useEffect(() => {
    const trimmed = deferredQuery.trim();
    if (
      trimmed.length < 3 ||
      searchDebugMode === 'lexical' ||
      (searchDebugMode !== 'semantic' &&
        bestLexicalConfidence >= CONFIDENT_LEXICAL_THRESHOLD) ||
      (!canAutoLoadSemanticModel() && !isEmbeddingModelLoaded())
    ) {
      if (trimmed.length < 3 || searchDebugMode === 'lexical') {
        setSemanticResult(null);
      }
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      rankBySemanticSimilarity(trimmed)
        .then((scores) => {
          if (!cancelled) {
            setSemanticResult({ query: trimmed, scores });
          }
        })
        .catch(() => {});
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [deferredQuery, searchDebugMode, bestLexicalConfidence]);

  return useMemo(
    () =>
      semanticResult && semanticResult.query === deferredQuery.trim()
        ? semanticResult.scores
        : null,
    [semanticResult, deferredQuery]
  );
}
