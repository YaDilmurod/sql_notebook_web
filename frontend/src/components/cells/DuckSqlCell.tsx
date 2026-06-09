import React from 'react';
import type { CellData } from '../../types';
import DataTable from '../outputs/DataTable';
import { apiClient } from '../../api/client';
import { formatElapsed } from '../ui-utils';
import FkPreviewModal from '../outputs/FkPreviewModal';
import { getCaretCoordinates } from './caretHelper';
import AutocompleteDropdown from './AutocompleteDropdown';
import type { Suggestion } from './AutocompleteDropdown';
import { getSqlFunctions } from '../sql-functions';
import { highlightSql } from './sqlHighlighter';
import { parseSqlAliases, isExpectingTable, formatErrorText } from './sqlParser';

interface DuckSqlCellProps {
  cell: CellData;
  updateCell: (id: string, updater: (cell: CellData) => CellData) => void;
  runSql: () => void;
  idx?: number;
  isConnected?: boolean;
  onPreviewTable?: (tableName: string) => void;
  isActive?: boolean;
}

const DuckSqlCell: React.FC<DuckSqlCellProps> = ({ cell, updateCell, runSql, onPreviewTable, isActive }) => {
  const [fkPreview, setFkPreview] = React.useState<{ schema: string, table: string, column: string, value: string } | null>(null);

  // Autocomplete State
  const [showAutocomplete, setShowAutocomplete] = React.useState(false);
  const [suggestions, setSuggestions] = React.useState<Suggestion[]>([]);
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [coords, setCoords] = React.useState({ top: 0, left: 0 });
  const [currentWordInfo, setCurrentWordInfo] = React.useState({ word: '', start: 0, end: 0 });
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = React.useRef<HTMLDivElement>(null);
  const highlightRef = React.useRef<HTMLPreElement>(null);
  const [lineCount, setLineCount] = React.useState((cell.content || '').split('\n').length || 1);
  const localValuesRef = React.useRef<Set<string>>(new Set());
  const cellRef = React.useRef(cell);
  React.useEffect(() => {
    cellRef.current = cell;
  }, [cell]);

  const [prevIsActive, setPrevIsActive] = React.useState<boolean | undefined>(isActive);

  if (isActive !== prevIsActive) {
    setPrevIsActive(isActive);
    if (!isActive) {
      setShowAutocomplete(false);
      setSelectedIndex(0);
    }
  }

  // Close autocomplete and blur textarea when cell is externally deselected
  React.useEffect(() => {
    if (!isActive) {
      if (textareaRef.current && document.activeElement === textareaRef.current) {
        textareaRef.current.blur();
      }
    }
  }, [isActive]);

  React.useEffect(() => {
    if (textareaRef.current) {
      if (localValuesRef.current.has(cell.content || '')) {
        localValuesRef.current.delete(cell.content || '');
        setLineCount((cell.content || '').split('\n').length || 1);
        return;
      }

      const start = textareaRef.current.selectionStart;
      const end = textareaRef.current.selectionEnd;
      textareaRef.current.value = cell.content || '';
      textareaRef.current.setSelectionRange(start, end);
      setLineCount((cell.content || '').split('\n').length || 1);
      localValuesRef.current.clear();
    }
  }, [cell.id, cell.content]);

  const matchesSuggestion = (label: string, query: string): boolean => {
    const labelUpper = label.toUpperCase();
    const queryUpper = query.toUpperCase();
    if (labelUpper.startsWith(queryUpper)) return true;
    
    // Check dot notation (e.g. schema.table matching 'table')
    const dotIndex = labelUpper.indexOf('.');
    if (dotIndex !== -1) {
      const tablePart = labelUpper.substring(dotIndex + 1);
      if (tablePart.startsWith(queryUpper)) return true;
    }
    
    // Check words separated by space (e.g. 'MATERIALIZED' in 'CREATE MATERIALIZED VIEW')
    const words = labelUpper.split(' ');
    for (const word of words) {
      if (word.startsWith(queryUpper)) return true;
    }
    
    return false;
  };

  const sortSuggestions = (suggestions: Suggestion[], query: string) => {
    const q = query.toUpperCase();
    return suggestions.sort((a, b) => {
      const aUpper = a.label.toUpperCase();
      const bUpper = b.label.toUpperCase();
      if (aUpper === q && bUpper !== q) return -1;
      if (bUpper === q && aUpper !== q) return 1;
      const aStarts = aUpper.startsWith(q);
      const bStarts = bUpper.startsWith(q);
      if (aStarts && !bStarts) return -1;
      if (bStarts && !aStarts) return 1;
      const aWordStarts = aUpper.split(' ').some(w => w.startsWith(q));
      const bWordStarts = bUpper.split(' ').some(w => w.startsWith(q));
      if (aWordStarts && !bWordStarts) return -1;
      if (bWordStarts && !aWordStarts) return 1;
      return a.label.length - b.label.length || aUpper.localeCompare(bUpper);
    });
  };

  const closeAutocomplete = () => {
    setShowAutocomplete(false);
    setSelectedIndex(0);
  };

  const checkAutocomplete = async (target: HTMLTextAreaElement) => {
    const pos = target.selectionStart;
    const text = target.value;
    
    // Do not trigger autocomplete if the cursor is immediately followed by a word character (alphanumeric/underscore)
    if (pos < text.length && /[\w_]/.test(text[pos])) {
      closeAutocomplete();
      return;
    }
    
    // Check if we are inside a string literal typing a path
    const textBeforeCursor = text.substring(0, pos);
    const lastQuoteIndex = textBeforeCursor.lastIndexOf("'");
    if (lastQuoteIndex !== -1) {
      const textAfterLastQuote = textBeforeCursor.substring(lastQuoteIndex + 1);
      if (textAfterLastQuote.indexOf("'") === -1) {
        const textBeforeQuote = textBeforeCursor.substring(0, lastQuoteIndex).trim();
        const isFileFunction = textBeforeQuote.match(/(st_read|read_csv_auto|read_parquet|read_json_auto)\s*\($/i);
        const isExplicitPath = textAfterLastQuote.startsWith('/') || textAfterLastQuote.startsWith('./') || textAfterLastQuote.startsWith('../') || textAfterLastQuote.startsWith('~/');
        
        if (isExplicitPath || (isFileFunction && textAfterLastQuote.length >= 3)) {
          // Fetch path suggestions
          const fileSuggestions = await apiClient.suggestFilePaths(textAfterLastQuote);
        if (fileSuggestions.length > 0) {
          const matched: Suggestion[] = fileSuggestions.map(s => ({
            label: s.isDirectory ? s.name + '/' : s.name,
            kind: s.isDirectory ? 'schema' : 'table', // Reuse schema icon for folder, table icon for file
            insertText: s.isDirectory ? s.path + '/' : s.path
          }));
          const caret = getCaretCoordinates(target, pos);
          setCoords({ top: caret.top + caret.height, left: caret.left });
          setSuggestions(matched);
          setSelectedIndex(0);
          
          // Current word for path is just the part after the last slash, or the whole thing if no slash
          const lastSlash = textAfterLastQuote.lastIndexOf('/');
          const wordStart = lastQuoteIndex + 1 + (lastSlash !== -1 ? lastSlash + 1 : 0);
          setCurrentWordInfo({ word: text.substring(wordStart, pos), start: wordStart, end: pos });
          setShowAutocomplete(true);
          return;
        }
      }
    }
  }
    
    // Find the current word
    let start = pos - 1;
    while (start >= 0 && /[\w_]/.test(text[start])) {
      start--;
    }
    start++;
    
    const word = text.substring(start, pos);
    const isCast = start >= 2 && text[start - 1] === ':' && text[start - 2] === ':';
    const isAfterDot = start >= 1 && text[start - 1] === '.';

    if (word.length > 0 || isCast || isAfterDot) {
      const matchWord = word.toUpperCase();
      let matched: Suggestion[];

      if (isCast) {
        const sqlTypes: Suggestion[] = getSqlFunctions('duckdb')
          .filter(f => f.category === 'Data Types')
          .map(f => ({ label: f.name, kind: 'type' }));
        matched = sortSuggestions(sqlTypes.filter(s => matchesSuggestion(s.label, matchWord)), matchWord).slice(0, 50);
      } else {
        // 1. Parse aliases from the query
        const aliases = parseSqlAliases(text);
        
        // 2. Check if we are typing after a dot (e.g. alias.col or schema.table)
        let isAfterDotSuggestions = false;
        let dotSuggestions: Suggestion[] = [];
        if (isAfterDot) {
          let aliasStart = start - 2;
          while (aliasStart >= 0 && /[\w_]/.test(text[aliasStart])) {
            aliasStart--;
          }
          aliasStart++;
          const nameBeforeDot = text.substring(aliasStart, start - 1).toUpperCase();
          if (nameBeforeDot.length > 0) {
            const matchingAlias = aliases.find(a => a.alias.toUpperCase() === nameBeforeDot);
            const targetTableName = matchingAlias ? matchingAlias.tableName.toUpperCase() : nameBeforeDot;
            
            const cache: any = null; // DuckDB shouldn't autocomplete Postgres tables
            if (cache) {
              // Check if nameBeforeDot is a table alias or table name
              const table = cache.find((t: any) => t.name.toUpperCase() === targetTableName);
              if (table) {
                isAfterDotSuggestions = true;
                dotSuggestions = table.columns.map((c: any) => ({ label: c.name, kind: 'column' }));
              } else {
                // Check if nameBeforeDot is a schema name
                const tablesInSchema = cache.filter((t: any) => t.schema && t.schema.toUpperCase() === nameBeforeDot);
                if (tablesInSchema.length > 0) {
                  isAfterDotSuggestions = true;
                  dotSuggestions = tablesInSchema.map((t: any) => ({ label: t.name, kind: t.tableType || 'table' }));
                }
              }
            }
          }
        }
        
        if (isAfterDotSuggestions) {
          matched = sortSuggestions(dotSuggestions.filter((s: any) => matchesSuggestion(s.label, matchWord)), matchWord).slice(0, 50);
        } else {
          // Check if we are expecting a table name
          const expectingTable = isExpectingTable(text, start);
          
          if (expectingTable) {
            // Only suggest schemas, tables/views/matviews and CTE aliases
            const list: Suggestion[] = [];
            const cache: any = null; // DuckDB shouldn't autocomplete Postgres tables
            if (cache) {
              cache.forEach((t: any) => {
                if (t.schema) {
                  list.push({ label: t.schema, kind: 'schema' });
                }
                list.push({ label: t.schema ? `${t.schema}.${t.name}` : t.name, kind: t.tableType || 'table' });
              });
            }
            aliases.forEach((a: any) => {
              if (a.isCte) {
                list.push({ label: a.alias, kind: 'table' });
              }
            });
            // Deduplicate
            const unique = new Map<string, Suggestion>();
            list.forEach((s: any) => unique.set(s.label.toUpperCase() + '-' + s.kind, s));
            const filteredSuggestions = Array.from(unique.values());
            matched = sortSuggestions(filteredSuggestions.filter((s: any) => matchesSuggestion(s.label, matchWord)), matchWord).slice(0, 50);
          } else {
            // Suggest everything: schemas, tables, columns, keywords, and all table aliases.
            // If the query references specific tables on disk, only suggest columns from those tables to keep list relevant.
            const list: Suggestion[] = [];
            const cache: any = null; // DuckDB shouldn't autocomplete Postgres tables
            
            const referencedTables = new Map<string, string>(); // tableName.toUpperCase() -> schema.toUpperCase()
            aliases.forEach((a: any) => {
              if (!a.isCte && a.tableName) {
                referencedTables.set(a.tableName.toUpperCase(), a.schema?.toUpperCase() || '');
              }
            });

            const hasReferencedTables = referencedTables.size > 0;

            if (cache) {
              cache.forEach((t: any) => {
                if (t.schema) {
                  list.push({ label: t.schema, kind: 'schema' });
                }
                list.push({ label: t.schema ? `${t.schema}.${t.name}` : t.name, kind: t.tableType || 'table' });
                
                const isReferenced = (() => {
                  if (!referencedTables.has(t.name.toUpperCase())) return false;
                  const reqSchema = referencedTables.get(t.name.toUpperCase());
                  if (!reqSchema) return true; // match any schema if none was explicitly requested
                  return t.schema?.toUpperCase() === reqSchema;
                })();

                if (!hasReferencedTables || isReferenced) {
                  t.columns.forEach((c: any) => {
                    list.push({ label: c.name, kind: 'column' });
                  });
                }
              });
            }
            // Add all table aliases
            aliases.forEach(a => {
              list.push({ label: a.alias, kind: 'table' });
            });
            
            // Add functions/keywords
            getSqlFunctions('duckdb').forEach(f => {
              list.push({ label: f.name, kind: 'keyword', description: f.doc });
            });
            const keywords = ['SELECT', 'FROM', 'WHERE', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'TABLE', 'JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'ON', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET', 'AS', 'AND', 'OR', 'NOT', 'IN', 'IS NULL', 'IS NOT NULL', 'NULL', 'DISTINCT', 'DISTINCT ON', 'WITH', 'UNION', 'ALL'];
            keywords.forEach(k => list.push({ label: k, kind: 'keyword' }));
            
            // Deduplicate
            const unique = new Map<string, Suggestion>();
            list.forEach(s => unique.set(s.label.toUpperCase() + '-' + s.kind, s));
            const filteredSuggestions = Array.from(unique.values());
            matched = sortSuggestions(filteredSuggestions.filter(s => matchesSuggestion(s.label, matchWord)), matchWord).slice(0, 50);
          }
        }
      }
      
      if (matched.length > 0) {
        const caret = getCaretCoordinates(target, pos);
        setCoords({ top: caret.top + caret.height, left: caret.left });
        setSuggestions(matched);
        setSelectedIndex(0);
        setCurrentWordInfo({ word, start, end: pos });
        setShowAutocomplete(true);
      } else {
        closeAutocomplete();
      }
    } else {
      closeAutocomplete();
    }
  };

  const handleEditorChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    localValuesRef.current.add(e.target.value);
    if (localValuesRef.current.size > 50) {
      const first = localValuesRef.current.values().next().value;
      if (first !== undefined) {
        localValuesRef.current.delete(first);
      }
    }
    updateCell(cell.id, c => ({ ...c, content: e.target.value }));
    checkAutocomplete(e.target);
    setLineCount(e.target.value.split('\n').length || 1);
  };

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = e.currentTarget.scrollTop;
    }
    if (highlightRef.current) {
      highlightRef.current.scrollTop = e.currentTarget.scrollTop;
      highlightRef.current.scrollLeft = e.currentTarget.scrollLeft;
    }
    if (showAutocomplete) {
      setShowAutocomplete(false);
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      closeAutocomplete();
    }
  };

  const insertSuggestion = React.useCallback((suggestion: Suggestion) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    
    // Insert text
    let insertText = suggestion.insertText || suggestion.label;
    
    // For functions, add parens if not present (only if the function definition starts with 'name(')
    const funcDef = getSqlFunctions('duckdb').find(f => f.name === suggestion.label);
    const needsParens = funcDef && funcDef.insertText.startsWith(funcDef.name + '(');
    if (suggestion.kind === 'keyword' && needsParens) {
       insertText += '()';
    }

    const start = currentWordInfo.start;
    const end = currentWordInfo.end;
    
    textarea.focus();
    // Select the word range to be replaced
    textarea.setSelectionRange(start, end);
    
    // Execute insertText command. This inserts the text and natively registers 
    // it in the browser's undo/redo history stack (enabling Cmd+Z).
    document.execCommand('insertText', false, insertText);
    
    closeAutocomplete();

    // Fix cursor position
    const newPos = start + insertText.length;
    // if function, put cursor inside parens
    const finalPos = insertText.endsWith('()') ? newPos - 1 : newPos;

    textarea.setSelectionRange(finalPos, finalPos);
  }, [currentWordInfo]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (showAutocomplete && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => (prev - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertSuggestion(suggestions[selectedIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeAutocomplete();
        return;
      }
    }

    if (!showAutocomplete && e.key === 'Escape') {
      e.stopPropagation();
      e.currentTarget.blur();
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      runSql();
    }

    if (!showAutocomplete && e.key === 'Tab') {
      e.preventDefault();
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const val = textarea.value;

      if (start === end) {
        if (e.shiftKey) {
          const lineStart = val.lastIndexOf('\n', start - 1) + 1;
          const spacesToRemove = Math.min(2, start - lineStart);
          let removed = 0;
          for (let i = 0; i < spacesToRemove; i++) {
            if (val[start - 1 - i] === ' ') removed++;
            else break;
          }
          if (removed > 0) {
            const newValue = val.substring(0, start - removed) + val.substring(end);
            updateCell(cell.id, c => ({ ...c, content: newValue }));
            requestAnimationFrame(() => {
              if (textareaRef.current) {
                textareaRef.current.setSelectionRange(start - removed, start - removed);
              }
            });
          }
        } else {
          const newValue = val.substring(0, start) + '  ' + val.substring(end);
          updateCell(cell.id, c => ({ ...c, content: newValue }));
          requestAnimationFrame(() => {
            if (textareaRef.current) {
              textareaRef.current.setSelectionRange(start + 2, start + 2);
            }
          });
        }
      } else {
        const startLineStart = val.lastIndexOf('\n', start - 1) + 1;
        const endLineEnd = val.indexOf('\n', end);
        const actualEndLineEnd = endLineEnd !== -1 ? endLineEnd : val.length;
        const linesStr = val.substring(startLineStart, actualEndLineEnd);
        const lines = linesStr.split('\n');
        
        let newLinesStr = '';
        if (e.shiftKey) {
          newLinesStr = lines.map(l => l.startsWith('  ') ? l.substring(2) : (l.startsWith(' ') ? l.substring(1) : l)).join('\n');
        } else {
          newLinesStr = lines.map(l => '  ' + l).join('\n');
        }
        
        const newValue = val.substring(0, startLineStart) + newLinesStr + val.substring(actualEndLineEnd);
        updateCell(cell.id, c => ({ ...c, content: newValue }));
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            textareaRef.current.setSelectionRange(startLineStart, startLineStart + newLinesStr.length);
          }
        });
      }
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLTextAreaElement>) => {
    if (e.metaKey || e.ctrlKey) {
      const textarea = e.currentTarget;
      const pos = textarea.selectionStart;
      const content = cell.content || '';

      const regex = /(?:"[^"]+"|[\w_$]+)(?:\.(?:"[^"]+"|[\w_$]+))*/g;
      let match;
      while ((match = regex.exec(content)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        if (pos >= start && pos <= end) {
          if (onPreviewTable) {
            let tblName = match[0];
            if (tblName.startsWith('"') && tblName.endsWith('"')) {
              tblName = tblName.slice(1, -1);
            }
            onPreviewTable(tblName);
          }
          break;
        }
      }
    }
  };

  const handleSort = React.useCallback(async (column: string, direction: string) => {
    const currentCell = cellRef.current;
    updateCell(currentCell.id, c => ({ ...c, _lastStatus: { type: 'running', text: 'Sorting...', startTime: Date.now() } }));
    try {
      const isReset = direction === 'RESET';
      const res = await apiClient.executeDuckDb(
        currentCell.content, 
        currentCell.name || 'table', 
        isReset ? undefined : column, 
        isReset ? undefined : direction
      );
      if (res.error) {
        const isCancelled = res.error.includes('canceling statement due to user request') || res.error.includes('Connection terminated unexpectedly');
        updateCell(currentCell.id, c => ({ 
          ...c, 
          _outputData: isCancelled ? { ...res, error: 'Query cancelled by user' } : res,
          _lastStatus: { type: 'error', text: isCancelled ? `Cancelled (${formatElapsed(res.elapsedMs)})` : `Failed (${formatElapsed(res.elapsedMs)})` } 
        }));
      } else {
        updateCell(currentCell.id, c => ({ 
          ...c, 
          _outputData: res, 
          _lastStatus: { 
            type: 'success', 
            text: isReset 
              ? `Sort reset in ${formatElapsed(res.elapsedMs)}` 
              : `Sorted by ${column} ${direction} in ${formatElapsed(res.elapsedMs)}` 
          } 
        }));
      }
    } catch {
      updateCell(currentCell.id, c => ({ ...c, _lastStatus: { type: 'error', text: 'Sort Failed' } }));
    }
  }, [updateCell]);

  const handleFilter = React.useCallback(async (expr: string) => {
    const currentCell = cellRef.current;
    updateCell(currentCell.id, c => ({ ...c, _lastStatus: { type: 'running', text: 'Filtering...', startTime: Date.now() } }));
    try {
      const res = await apiClient.executeDuckDb(currentCell.content, currentCell.name || 'table', undefined, undefined, expr);
      if (res.error) {
        const isCancelled = res.error.includes('canceling statement due to user request') || res.error.includes('Connection terminated unexpectedly');
        updateCell(currentCell.id, c => ({ 
          ...c, 
          _outputData: isCancelled ? { ...res, error: 'Query cancelled by user' } : res,
          _lastStatus: { type: 'error', text: isCancelled ? `Cancelled (${formatElapsed(res.elapsedMs)})` : `Failed (${formatElapsed(res.elapsedMs)})` } 
        }));
      } else {
        updateCell(currentCell.id, c => ({ 
          ...c, 
          _outputData: res, 
          _lastStatus: { 
            type: 'success', 
            text: expr 
              ? `Filtered in ${formatElapsed(res.elapsedMs)}` 
              : `Filter cleared in ${formatElapsed(res.elapsedMs)}` 
          } 
        }));
      }
    } catch {
      updateCell(currentCell.id, c => ({ ...c, _lastStatus: { type: 'error', text: 'Filter Failed' } }));
    }
  }, [updateCell]);

  const handleProfileColumn = React.useCallback(async (columnName: string, filterExpr?: string) => {
    const currentCell = cellRef.current;
    const res = await apiClient.executeDuckDb(
      currentCell.content, 
      currentCell.name || 'table', 
      undefined, 
      undefined, 
      filterExpr, 
      true,
      undefined,
      columnName
    );
    if (res.error) throw new Error(res.error);
    if (!res.rows || res.rows.length === 0) throw new Error('No profile data returned');
    return res.rows[0];
  }, []);

  const handleFkClick = React.useCallback((schema: string, table: string, column: string, value: string) => {
    setFkPreview({ schema, table, column, value });
  }, []);

  const handleErrorContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const linkEl = target.closest('.db-object-link');
    if (linkEl) {
      const name = linkEl.getAttribute('data-name');
      const type = linkEl.getAttribute('data-type') || 'unknown';
      if (name) {
        window.dispatchEvent(
          new CustomEvent('open-ddl', {
            detail: { tableName: name, tableType: type, schemaName: 'public' }
          })
        );
      }
    }
  };

  const contentHeight = lineCount * 21 + 32;

  const hasOutput = !!cell._outputData;

  return (
    <div>
      <div 
        className={`sql-editor ${hasOutput ? 'has-output' : 'no-output'}`}
        style={{ 
          height: `${contentHeight}px`,
          borderBottom: hasOutput ? '1px solid var(--border-color)' : 'none', 
          borderBottomLeftRadius: hasOutput ? '0' : 'var(--border-radius-md)',
          borderBottomRightRadius: hasOutput ? '0' : 'var(--border-radius-md)',
          display: 'flex', 
          position: 'relative', 
          backgroundColor: 'var(--bg-app)' 
        }}
      >
        <div 
          ref={lineNumbersRef}
          style={{
            padding: '12px 8px',
            fontFamily: 'var(--font-mono)',
            fontSize: 'var(--text-base)',
            lineHeight: '1.5',
            color: 'var(--text-muted)',
            backgroundColor: 'var(--bg-app)',
            borderRight: '1px solid var(--border-color)',
            textAlign: 'right',
            userSelect: 'none',
            overflow: 'hidden',
            width: '40px',
            flexShrink: 0,
            borderBottomLeftRadius: hasOutput ? '0' : 'var(--border-radius-md)'
          }}
        >
          {Array.from({ length: lineCount }).map((_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <div style={{ flex: 1, position: 'relative' }}>
          <pre
            ref={highlightRef}
            aria-hidden="true"
            style={{
              margin: 0,
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              padding: '12px 16px',
              fontFamily: 'var(--font-mono)',
              fontSize: 'var(--text-base)',
              lineHeight: '1.5',
              letterSpacing: 'inherit',
              wordSpacing: 'inherit',
              tabSize: 4,
              MozTabSize: 4,
              whiteSpace: 'pre',
              overflowWrap: 'normal',
              overflowX: 'hidden',
              overflowY: 'hidden',
              boxSizing: 'border-box',
              pointerEvents: 'none',
              color: 'var(--text-main)',
              borderBottomRightRadius: hasOutput ? '0' : 'var(--border-radius-md)'
            }}
          >
            {highlightSql(cell.content || '')}
          </pre>
          <textarea
            className="sqlnb-editor-textarea"
            id={`sqlnb-textarea-${cell.id}`}
            ref={textareaRef}
            defaultValue={cell.content}
            onChange={handleEditorChange}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            onKeyUp={handleKeyUp}
            onClick={(e) => {
              handleClick(e);
              closeAutocomplete();
            }}
            onDrop={(e) => {
              const target = e.currentTarget;
              requestAnimationFrame(() => {
                const newValue = target.value;
                updateCell(cell.id, c => ({ ...c, content: newValue }));
                localValuesRef.current.add(newValue);
                setLineCount(newValue.split('\n').length || 1);
                target.focus();
              });
            }}
            onBlur={() => {
              // Delay blur to allow autocomplete clicks
              setTimeout(() => setShowAutocomplete(false), 200);
            }}
            spellCheck={false}
            style={{
              display: 'block',
              margin: 0,
              width: '100%',
              height: '100%',
              padding: '12px 16px',
              fontFamily: 'var(--font-mono)',
              fontSize: 'var(--text-base)',
              lineHeight: '1.5',
              letterSpacing: 'inherit',
              wordSpacing: 'inherit',
              tabSize: 4,
              MozTabSize: 4,
              color: 'transparent',
              WebkitTextFillColor: 'transparent',
              caretColor: 'var(--text-main)',
              backgroundColor: 'transparent',
              border: 'none',
              resize: 'none',
              outline: 'none',
              whiteSpace: 'pre',
              overflowWrap: 'normal',
              overflowX: 'auto',
              overflowY: 'auto',
              boxSizing: 'border-box',
              borderBottomRightRadius: hasOutput ? '0' : 'var(--border-radius-md)'
            }}
            placeholder="Enter SQL script here..."
          />
          {showAutocomplete && (
            <AutocompleteDropdown
              suggestions={suggestions}
              selectedIndex={selectedIndex}
              top={coords.top}
              left={coords.left}
              onSelect={insertSuggestion}
            />
          )}
        </div>
      </div>
      
      {cell._outputData && !cell._outputData.error && (
        <DataTable 
          idx={(() => {
            const parsed = parseInt(cell.id);
            if (!isNaN(parsed)) return parsed;
            let hash = 0;
            for (let i = 0; i < cell.id.length; i++) {
              hash = (hash << 5) - hash + cell.id.charCodeAt(i);
              hash |= 0;
            }
            return Math.abs(hash);
          })()} 
          data={cell._outputData} 
          onSort={handleSort}
          onFilter={handleFilter}
          onProfile={handleProfileColumn}
          onFkClick={handleFkClick}
          lastStatus={cell._lastStatus}
        />
      )}
      {cell._outputData && cell._outputData.error && (
        <div 
          onClick={handleErrorContainerClick}
          dangerouslySetInnerHTML={{ __html: formatErrorText(cell._outputData.error) }}
          style={{ padding: 16, color: 'var(--danger)', fontFamily: 'var(--font-mono)', fontSize: 'var(--text-md)', whiteSpace: 'pre-wrap' }}
        />
      )}
      {fkPreview && (
        <FkPreviewModal
          schema={fkPreview.schema}
          table={fkPreview.table}
          column={fkPreview.column}
          value={fkPreview.value}
          onClose={() => setFkPreview(null)}
        />
      )}
    </div>
  );
};



export default React.memo(DuckSqlCell);
