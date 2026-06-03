import React, { useState, useRef, useEffect } from 'react';
import type { Suggestion } from '../../cells/AutocompleteDropdown';

interface FilterBarProps {
  idx: number;
  columns: string[];
  activeFilter: string;
  onFilter: (expr: string) => void;
  setAcState: React.Dispatch<React.SetStateAction<{
    show: boolean;
    suggestions: Suggestion[];
    selectedIndex: number;
    coords: { top: number; left: number };
    width: number;
    onSelect: (s: Suggestion) => void;
  }>>;
}

const FilterBar: React.FC<FilterBarProps> = ({
  idx,
  columns,
  activeFilter,
  onFilter,
  setAcState
}) => {
  const [prevActiveFilter, setPrevActiveFilter] = useState(activeFilter);
  const [inputValue, setInputValue] = useState(activeFilter);

  if (activeFilter !== prevActiveFilter) {
    setPrevActiveFilter(activeFilter);
    setInputValue(activeFilter);
  }

  const inputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<string[]>([]);
  const selectedSuggestIndexRef = useRef<number>(0);

  const [showHistory, setShowHistory] = useState(false);
  const [historyList, setHistoryList] = useState<string[]>([]);
  const [dropdownCoords, setDropdownCoords] = useState<{ top: number; right: number } | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const historyBtnRef = useRef<HTMLButtonElement>(null);

  const getFilterHistory = (): string[] => {
    try {
      const historyJson = localStorage.getItem('sqlnb_filter_history') || '[]';
      return JSON.parse(historyJson);
    } catch {
      return [];
    }
  };

  const saveFilterToHistory = (expr: string) => {
    if (!expr) return;
    try {
      const historyJson = localStorage.getItem('sqlnb_filter_history') || '[]';
      const history: string[] = JSON.parse(historyJson);
      const filtered = history.filter(item => item !== expr);
      filtered.unshift(expr);
      const limited = filtered.slice(0, 20);
      localStorage.setItem('sqlnb_filter_history', JSON.stringify(limited));
    } catch (err) {
      console.error('Failed to save filter to history', err);
    }
  };

  useEffect(() => {
    if (!showHistory) return;

    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        dropdownRef.current && !dropdownRef.current.contains(target) &&
        historyBtnRef.current && !historyBtnRef.current.contains(target)
      ) {
        setShowHistory(false);
      }
    };

    const handleScrollOrResize = () => {
      setShowHistory(false);
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [showHistory]);

  const handleToggleHistory = () => {
    if (!showHistory) {
      setHistoryList(getFilterHistory());
      if (historyBtnRef.current) {
        const rect = historyBtnRef.current.getBoundingClientRect();
        setDropdownCoords({
          top: rect.bottom,
          right: window.innerWidth - rect.right
        });
      }
    }
    setShowHistory(!showHistory);
  };

  const handleSelectHistory = (expr: string) => {
    setInputValue(expr);
    onFilter(expr);
    setShowHistory(false);
  };

  const showSuggestions = (list: string[]) => {
    suggestionsRef.current = list;
    if (list.length === 0) {
      setAcState(prev => ({ ...prev, show: false, suggestions: [] }));
      return;
    }

    selectedSuggestIndexRef.current = Math.min(selectedSuggestIndexRef.current, list.length - 1);
    if (selectedSuggestIndexRef.current < 0) selectedSuggestIndexRef.current = 0;

    if (!inputRef.current) return;
    const rect = inputRef.current.getBoundingClientRect();
    const estHeight = Math.min(200, list.length * 28 + 2);
    const top = rect.top - estHeight - 4;
    const left = rect.left;
    const width = rect.width;

    const mappedSuggestions: Suggestion[] = list.map(col => ({
      label: col,
      kind: 'column'
    }));

    setAcState({
      show: true,
      suggestions: mappedSuggestions,
      selectedIndex: selectedSuggestIndexRef.current,
      coords: { top, left },
      width,
      onSelect: (suggestion) => {
        insertSuggestion(suggestion.label);
      }
    });
  };

  const hideSuggestions = () => {
    setAcState(prev => ({ ...prev, show: false }));
    suggestionsRef.current = [];
  };

  const getWordAtCaret = (input: HTMLInputElement) => {
    const value = input.value;
    const caretPos = input.selectionStart || 0;

    let start = caretPos - 1;
    while (start >= 0 && /[\w_]/.test(value[start])) {
      start--;
    }
    start++;

    const word = value.substring(start, caretPos);
    return { word, start, end: caretPos };
  };

  const insertSuggestion = (suggestedWord: string) => {
    if (!inputRef.current) return;
    const { start, end } = getWordAtCaret(inputRef.current);
    const val = inputRef.current.value;

    let insertText = suggestedWord;
    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(suggestedWord) === false) {
      insertText = `"${suggestedWord}"`;
    }

    const newVal = val.substring(0, start) + insertText + val.substring(end);
    setInputValue(newVal);

    const newCaretPos = start + insertText.length;
    
    // Focus and update selection in requestAnimationFrame to ensure DOM is updated
    requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.setSelectionRange(newCaretPos, newCaretPos);
        inputRef.current.focus();
      }
    });

    hideSuggestions();
  };

  const checkAutocomplete = () => {
    if (!inputRef.current) return;
    const { word } = getWordAtCaret(inputRef.current);
    if (!word) {
      hideSuggestions();
      return;
    }

    const matches = columns.filter(h => h.toLowerCase().startsWith(word.toLowerCase()));
    showSuggestions(matches);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const list = suggestionsRef.current;
    if (list.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        selectedSuggestIndexRef.current = (selectedSuggestIndexRef.current + 1) % list.length;
        showSuggestions(list);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        selectedSuggestIndexRef.current = (selectedSuggestIndexRef.current - 1 + list.length) % list.length;
        showSuggestions(list);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        insertSuggestion(list[selectedSuggestIndexRef.current]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        hideSuggestions();
        return;
      }
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const trimmed = inputValue.trim();
      onFilter(trimmed);
      if (trimmed) {
        saveFilterToHistory(trimmed);
      }
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (inputValue.trim()) {
        onFilter('');
      } else if (inputRef.current) {
        inputRef.current.blur();
      }
    }
  };

  const handleApply = () => {
    const trimmed = inputValue.trim();
    onFilter(trimmed);
    if (trimmed) {
      saveFilterToHistory(trimmed);
    }
  };

  const handleClear = () => {
    onFilter('');
  };

  return (
    <div
      className="sqlnb-filter-bar"
      data-filter-bar={idx}
      style={{
        borderTop: '1px solid var(--border-color)',
        borderBottom: 'none',
        borderLeft: 'none',
        borderRight: 'none',
        position: 'relative'
      }}
    >
      <div className="sqlnb-filter-icon" title="WHERE clause filter">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
        </svg>
      </div>
      <input // ignore-reusable
        ref={inputRef}
        className="sqlnb-filter-input"
        data-filter-input={idx}
        type="text"
        placeholder="Enter a WHERE clause to filter results  (e.g.  status = 'active'  AND  id > 10)"
        spellCheck="false"
        autoComplete="off"
        value={inputValue}
        onChange={(e) => {
          setInputValue(e.target.value);
          // Trigger check after value updates
          setTimeout(checkAutocomplete, 0);
        }}
        onClick={checkAutocomplete}
        onKeyDown={handleKeyDown}
        onBlur={() => setTimeout(hideSuggestions, 200)}
      />
      <button 
        ref={historyBtnRef}
        className="sqlnb-filter-history-btn" 
        title="View filter history"
        onClick={handleToggleHistory}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'transparent',
          border: 'none',
          color: 'var(--text-subtle)',
          cursor: 'pointer',
          padding: '0 8px',
          height: '100%',
          outline: 'none',
          transition: 'color 0.15s ease'
        }}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <polyline points="12 6 12 12 16 14"/>
        </svg>
      </button>
      <button className="sqlnb-filter-apply" data-filter-apply={idx} title="Apply filter (Enter)" onClick={handleApply}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
          <path d="M8 5v14l11-7z" />
        </svg>
      </button>
      {activeFilter && (
        <>
          <button className="sqlnb-filter-clear" data-filter-clear={idx} title="Clear filter (Escape)" onClick={handleClear} style={{ display: 'flex' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
          <span className="sqlnb-filter-active-badge">FILTERED</span>
        </>
      )}

      {showHistory && dropdownCoords && (
        <div 
          ref={dropdownRef}
          className="sqlnb-filter-history-dropdown"
          style={{
            top: `${dropdownCoords.top}px`,
            right: `${dropdownCoords.right}px`
          }}
        >
          <div style={{ padding: '6px 12px', fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)', userSelect: 'none' }}>
            Filter History
          </div>
          {historyList.length === 0 ? (
            <div style={{ padding: '8px 12px', fontSize: 'var(--text-sm)', color: 'var(--text-muted)', userSelect: 'none' }}>
              No history yet.
            </div>
          ) : (
            historyList.map((expr, hIdx) => (
              <div
                key={hIdx}
                onClick={() => handleSelectHistory(expr)}
                className="sqlnb-filter-history-item"
                title={expr}
              >
                {expr}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default FilterBar;
