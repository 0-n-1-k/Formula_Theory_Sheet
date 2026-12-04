import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { tokenizeSearchQuery } from '../utils/formulaSearch';

export function useSearchBar() {
  const [searchInput, setSearchInput] = useState<string>('');
  const deferredQuery = useDeferredValue(searchInput);
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [searchToggledTopics, setSearchToggledTopics] = useState<Record<string, boolean>>({});
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const deferredTokens = useMemo(
    () => tokenizeSearchQuery(deferredQuery),
    [deferredQuery]
  );

  // Clear temporary search accordion overrides when search query is cleared
  useEffect(() => {
    if (deferredTokens.length === 0) {
      setSearchToggledTopics((prev) =>
        Object.keys(prev).length > 0 ? {} : prev
      );
    }
  }, [deferredTokens.length]);

  const hasQuery = searchInput.trim().length > 0;
  const showSearchDropdown = searchFocused && searchInput.trim() === '';

  return {
    searchInput,
    setSearchInput,
    deferredQuery,
    deferredTokens,
    searchFocused,
    setSearchFocused,
    searchToggledTopics,
    setSearchToggledTopics,
    searchInputRef,
    hasQuery,
    showSearchDropdown,
  };
}
