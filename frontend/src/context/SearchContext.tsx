import React, { createContext, useContext } from 'react';

export interface SearchMatchInfo {
  cellId: string;
  matchStart: number;
  matchEnd: number;
}

interface SearchContextValue {
  searchQuery: string;
  activeMatch: SearchMatchInfo | null;
}

const SearchContext = createContext<SearchContextValue>({ searchQuery: '', activeMatch: null });

export const SearchProvider: React.FC<{ query: string; activeMatch?: SearchMatchInfo | null; children: React.ReactNode }> = ({ query, activeMatch = null, children }) => {
  return (
    <SearchContext.Provider value={{ searchQuery: query, activeMatch }}>
      {children}
    </SearchContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export function useSearchContext(): SearchContextValue {
  return useContext(SearchContext);
}
