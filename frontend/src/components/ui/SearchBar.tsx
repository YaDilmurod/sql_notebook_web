import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Search, X, ChevronUp, ChevronDown } from 'lucide-react';
import type { CellData } from '../../types';

interface SearchMatch {
  cellId: string;
  cellName: string;
  cellType: string;
  lineNumber: number;
  lineContent: string;
  matchStart: number;
  matchEnd: number;
}

interface SearchBarProps {
  isOpen: boolean;
  onClose: () => void;
  cells: CellData[];
  setActiveCellId: (id: string | null) => void;
  onQueryChange?: (query: string) => void;
  onActiveMatchChange?: (match: SearchMatch | null) => void;
}

const SearchBar: React.FC<SearchBarProps> = ({ isOpen, onClose, cells, setActiveCellId, onQueryChange, onActiveMatchChange }) => {
  const [query, setQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Refs to avoid stale closures in callbacks
  const matchesRef = useRef<SearchMatch[]>([]);
  const activeMatchIdxRef = useRef(0);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [isOpen]);

  // Search logic
  const matches = useMemo((): SearchMatch[] => {
    if (!query || query.length < 2) return [];
    const q = query.toLowerCase();
    const results: SearchMatch[] = [];

    for (const cell of cells) {
      if (cell.type === 'connection' || cell.type === 'schema') continue;

      const content = cell.content || '';
      const cellName = cell.name || '';
      const cellIdx = cells.indexOf(cell);
      const displayName = cellName || `${cell.type}_${cellIdx}`;

      // Search cell name
      const nameIdx = cellName.toLowerCase().indexOf(q);
      if (nameIdx !== -1) {
        results.push({
          cellId: cell.id,
          cellName: displayName,
          cellType: cell.type,
          lineNumber: 0,
          lineContent: cellName,
          matchStart: nameIdx,
          matchEnd: nameIdx + query.length,
        });
      }

      // Search content lines
      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        let searchFrom = 0;
        while (true) {
          const idx = line.toLowerCase().indexOf(q, searchFrom);
          if (idx === -1) break;
          results.push({
            cellId: cell.id,
            cellName: displayName,
            cellType: cell.type,
            lineNumber: i + 1,
            lineContent: line,
            matchStart: idx,
            matchEnd: idx + query.length,
          });
          searchFrom = idx + 1;
        }
      }
    }

    return results;
  }, [query, cells]);

  // Keep refs in sync
  useEffect(() => {
    matchesRef.current = matches;
  }, [matches]);

  useEffect(() => {
    activeMatchIdxRef.current = activeMatchIdx;
    
    // Auto-scroll the active option in the dropdown list
    requestAnimationFrame(() => {
      const activeEl = document.querySelector('.search-bar-result-item.active');
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    });
  }, [activeMatchIdx]);

  // Scroll to a specific match
  const scrollToMatch = useCallback((match: SearchMatch) => {
    const el = document.getElementById(match.cellId);
    if (el) {
      // Use a small timeout to ensure DOM has settled after any state updates
      setTimeout(() => {
        if (match.lineNumber > 0) {
          const editor = el.querySelector('.sqlnb-editor-textarea')?.parentNode;
          if (editor) {
            const dummy = document.createElement('div');
            dummy.style.position = 'absolute';
            // Line height 21px, top padding 12px
            dummy.style.top = `${(match.lineNumber - 1) * 21 + 12}px`;
            dummy.style.height = '21px';
            editor.appendChild(dummy);
            dummy.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(() => { if (dummy.parentNode) dummy.remove(); }, 1000);
          } else {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        } else {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        
        // Flash animation
        el.classList.remove('search-highlight-flash');
        // Force reflow to restart animation
        void el.offsetWidth;
        el.classList.add('search-highlight-flash');
        setTimeout(() => el.classList.remove('search-highlight-flash'), 800);
      }, 10);
    }
  }, []);

  // Navigate to match by index — reads from refs so never stale
  const goToMatch = useCallback((idx: number) => {
    const currentMatches = matchesRef.current;
    if (currentMatches.length === 0) return;
    const wrappedIdx = ((idx % currentMatches.length) + currentMatches.length) % currentMatches.length;
    setActiveMatchIdx(wrappedIdx);
    activeMatchIdxRef.current = wrappedIdx;
    const match = currentMatches[wrappedIdx];
    if (!match) return;

    setActiveCellId(match.cellId);
    scrollToMatch(match);
    onActiveMatchChange?.(match);
  }, [setActiveCellId, scrollToMatch, onActiveMatchChange]);

  // Navigate: next / previous
  const goNext = useCallback(() => {
    goToMatch(activeMatchIdxRef.current + 1);
  }, [goToMatch]);

  const goPrev = useCallback(() => {
    goToMatch(activeMatchIdxRef.current - 1);
  }, [goToMatch]);

  // Keyboard handler
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown' || (e.key === 'Enter' && !e.shiftKey)) {
      e.preventDefault();
      goNext();
      return;
    }
    if (e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey)) {
      e.preventDefault();
      goPrev();
      return;
    }
  }, [onClose, goNext, goPrev]);

  // Sync query to parent for inline highlighting
  const handleQueryChange = useCallback((value: string) => {
    setQuery(value);
    onQueryChange?.(value);
  }, [onQueryChange]);

  // Clear query when closed
  useEffect(() => {
    if (!isOpen) {
      onQueryChange?.('');
      onActiveMatchChange?.(null);
    }
  }, [isOpen, onQueryChange, onActiveMatchChange]);

  // Reset index and navigate to first match when matches change
  useEffect(() => {
    setActiveMatchIdx(0);
    activeMatchIdxRef.current = 0;
    if (matches.length > 0) {
      const match = matches[0];
      setActiveCellId(match.cellId);
      scrollToMatch(match);
      onActiveMatchChange?.(match);
    } else {
      onActiveMatchChange?.(null);
    }
  }, [matches, setActiveCellId, scrollToMatch, onActiveMatchChange]);

  if (!isOpen) return null;

  return (
    <div className="search-bar-overlay">
      <div className="search-bar">
        <div className="search-bar-input-row">
          <Search size={14} className="search-bar-icon" />
          <input
            ref={inputRef}
            type="text"
            className="search-bar-input"
            placeholder="Search cells…"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoComplete="off"
          />
          {matches.length > 0 && (
            <span className="search-bar-count">
              {activeMatchIdx + 1} / {matches.length}
            </span>
          )}
          {query.length >= 2 && matches.length === 0 && (
            <span className="search-bar-count search-bar-no-results">
              No results
            </span>
          )}
          <div className="search-bar-nav-buttons">
            <button
              className="search-bar-nav-btn"
              onClick={goPrev}
              disabled={matches.length === 0}
              title="Previous match (↑ / Shift+Enter)"
            >
              <ChevronUp size={14} />
            </button>
            <button
              className="search-bar-nav-btn"
              onClick={goNext}
              disabled={matches.length === 0}
              title="Next match (↓ / Enter)"
            >
              <ChevronDown size={14} />
            </button>
          </div>
          <button
            className="search-bar-close-btn"
            onClick={onClose}
            title="Close (Esc)"
          >
            <X size={14} />
          </button>
        </div>

        {/* Results preview (compact list) */}
        {query.length >= 2 && matches.length > 0 && (
          <div className="search-bar-results">
            {matches.slice(0, 50).map((match, i) => (
              <button
                key={`${match.cellId}-${match.lineNumber}-${match.matchStart}-${i}`}
                className={`search-bar-result-item ${i === activeMatchIdx ? 'active' : ''}`}
                onClick={() => goToMatch(i)}
              >
                <span className="search-result-cell-name">{match.cellName}</span>
                {match.lineNumber > 0 && (
                  <span className="search-result-line-num">L{match.lineNumber}</span>
                )}
                <span className="search-result-preview">
                  {renderHighlighted(match.lineContent, match.matchStart, match.matchEnd)}
                </span>
              </button>
            ))}
            {matches.length > 50 && (
              <div className="search-bar-more">
                +{matches.length - 50} more results
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

function renderHighlighted(text: string, start: number, end: number) {
  const windowSize = 40;
  const contextStart = Math.max(0, start - windowSize);
  const contextEnd = Math.min(text.length, end + windowSize);
  const prefix = contextStart > 0 ? '…' : '';
  const suffix = contextEnd < text.length ? '…' : '';

  const before = text.slice(contextStart, start);
  const matched = text.slice(start, end);
  const after = text.slice(end, contextEnd);

  return (
    <>
      {prefix}{before}
      <mark className="search-result-mark">{matched}</mark>
      {after}{suffix}
    </>
  );
}

export default SearchBar;
