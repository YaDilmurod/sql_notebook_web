import React, { useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import type { CellData } from '../../types';
import DataTable from '../outputs/DataTable';
import { apiClient } from '../../api/client';
import type { SavedConnection } from '../../api/client';
import { Play, Square, Sparkles, History, Trash2, Database, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

const LiveTimer: React.FC<{ startTime: number }> = ({ startTime }) => {
  const [elapsed, setElapsed] = React.useState(Date.now() - startTime);
  React.useEffect(() => {
    const timer = setInterval(() => setElapsed(Date.now() - startTime), 100);
    return () => clearInterval(timer);
  }, [startTime]);
  return (
    <span style={{ fontVariantNumeric: 'tabular-nums', display: 'inline-block', minWidth: '36px' }}>
      {(elapsed / 1000).toFixed(1)}s
    </span>
  );
};
import { formatElapsed } from '../ui-utils';
import FkPreviewModal from '../outputs/FkPreviewModal';
import { getCaretCoordinates } from './caretHelper';
import AutocompleteDropdown from './AutocompleteDropdown';
import type { Suggestion } from './AutocompleteDropdown';
import { getSqlFunctions } from '../sql-functions';
import { highlightSql, highlightSqlWithSearch, highlightSqlWithError } from './sqlHighlighter';
import { parseSqlAliases, isExpectingTable, positionToLineCol, getErrorTokenRange, formatErrorWithPosition } from './sqlParser';
import { useSearchContext } from '../../context/SearchContext';
import '../../css/sql-error.css';

interface SqlCellProps {
  cell: CellData;
  updateCell: (id: string, updater: (cell: CellData) => CellData) => void;
  runSql: () => void;
  idx?: number;
  isConnected?: boolean;
  onPreviewTable?: (tableName: string) => void;
  isActive?: boolean;
  isIdeMode?: boolean;
  savedConnections?: SavedConnection[];
  onShowHistory?: (cellId: string) => void;
  prettifySql?: () => void;
}

const SqlCell: React.FC<SqlCellProps> = ({ 
  cell, updateCell, runSql, onPreviewTable, isActive, isIdeMode,
  savedConnections = [], onShowHistory, prettifySql
}) => {
  const [fkPreview, setFkPreview] = React.useState<{ schema: string, table: string, column: string, value: string } | null>(null);

  // Error position highlighting state — cleared on text edit, synced from _outputData
  const [errorHighlight, setErrorHighlight] = React.useState<{
    position: number;
    line: number;
    col: number;
    range: { start: number; end: number };
  } | null>(null);
  const errorDismissedRef = React.useRef(false);

  // Sync error highlight from execution results
  React.useEffect(() => {
    const pos = cell._outputData?.errorPosition;
    if (pos && cell._outputData?.error && !errorDismissedRef.current) {
      const code = cell.content || '';
      const { line, col } = positionToLineCol(code, pos);
      const range = getErrorTokenRange(code, pos);
      setErrorHighlight({ position: pos, line, col, range });
    } else if (!cell._outputData?.error) {
      setErrorHighlight(null);
      errorDismissedRef.current = false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cell._outputData?.errorPosition, cell._outputData?.error]);
  const { searchQuery, activeMatch } = useSearchContext();
  const isCellActiveMatch = activeMatch?.cellId === cell.id;
  const activeRange = isCellActiveMatch ? { start: activeMatch.matchStart, end: activeMatch.matchEnd } : null;

  const [showConnDropdown, setShowConnDropdown] = React.useState(false);
  const connDropdownRef = React.useRef<HTMLDivElement>(null);

  // Close connection dropdown on click outside
  React.useEffect(() => {
    if (!showConnDropdown) return;
    const handleClick = (e: MouseEvent) => {
      if (connDropdownRef.current && !connDropdownRef.current.contains(e.target as Node)) {
        setShowConnDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showConnDropdown]);

  const isRunning = cell._lastStatus?.type === 'running';

  const clearEditor = () => {
    if (window.confirm("Are you sure you want to clear the editor?")) {
      updateCell(cell.id, c => ({ ...c, content: '' }));
      if (textareaRef.current) {
        textareaRef.current.value = '';
        textareaRef.current.focus();
      }
    }
  };

  const renderIdeTopBar = () => {
    if (!isIdeMode) return null;
    
    const status = cell._lastStatus;
    const rowsCount = cell._outputData?.rows?.length;
    
    return (
      <div className="ide-editor-top-bar">
        <div className="ide-conn-selector" ref={connDropdownRef}>
          <button
            className={`ide-conn-btn ${cell.connectionOverride ? 'ide-conn-btn-override' : ''}`}
            onClick={() => setShowConnDropdown(!showConnDropdown)}
            title={cell.connectionOverride 
              ? `Connection Override: ${cell.connectionOverride.connectionName}${cell.connectionOverride.roleName ? ` (${cell.connectionOverride.roleName})` : ''}`
              : 'Using notebook default connection'}
          >
            <Database size={13} />
            <span>
              {cell.connectionOverride 
                ? (cell.connectionOverride.roleName 
                    ? `${cell.connectionOverride.connectionName} · ${cell.connectionOverride.roleName}`
                    : cell.connectionOverride.connectionName)
                : 'Default Connection'}
            </span>
          </button>
          {showConnDropdown && (
            <div className="ide-conn-dropdown">
              <button
                className={`ide-conn-dropdown-item ${!cell.connectionOverride ? 'active' : ''}`}
                onClick={() => {
                  updateCell(cell.id, c => {
                    // eslint-disable-next-line @typescript-eslint/no-unused-vars
                    const { connectionOverride: _, ...rest } = c;
                    return rest as CellData;
                  });
                  setShowConnDropdown(false);
                }}
              >
                <Database size={12} />
                <span>Default Connection</span>
              </button>
              {savedConnections.map(conn => {
                let roles: { id: string; roleName: string; username: string; password?: string }[] = [];
                try {
                  if (conn.credentials) roles = JSON.parse(conn.credentials);
                } catch { /* ignore */ }
                const isThisConn = cell.connectionOverride?.connectionId === conn.id;
                return (
                  <React.Fragment key={conn.id}>
                    <button
                      className={`ide-conn-dropdown-item ${isThisConn && !cell.connectionOverride?.roleId ? 'active' : ''}`}
                      onClick={() => {
                        updateCell(cell.id, c => ({
                          ...c,
                          connectionOverride: {
                            connectionId: conn.id,
                            connectionString: conn.connection_string,
                            connectionName: conn.name
                          }
                        }));
                        setShowConnDropdown(false);
                      }}
                    >
                      <Database size={12} />
                      <span>{conn.name}</span>
                      {roles.length > 0 && (
                        <span style={{ marginLeft: 'auto', fontSize: '9px', color: 'var(--text-muted)', opacity: 0.6 }}>
                          {roles.length} role{roles.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </button>
                    {roles.map(role => {
                      const baseCs = conn.connection_string;
                      const m = baseCs.match(/postgres(?:ql)?:\/\/([^:]+)(?::([^@]*))?@([^:]+)(?::(\d+))?\/(.+)/);
                      let roleConnStr = baseCs;
                      if (m) {
                        const host = m[3] || 'localhost';
                        const port = m[4] || '5432';
                        const database = m[5] || 'postgres';
                        roleConnStr = `postgres://${role.username}${role.password ? ':' + role.password : ''}@${host}:${port}/${database}`;
                      }
                      return (
                        <button
                          key={role.id}
                          className={`ide-conn-dropdown-item ide-conn-dropdown-role ${isThisConn && cell.connectionOverride?.roleId === role.id ? 'active' : ''}`}
                          onClick={() => {
                            updateCell(cell.id, c => ({
                              ...c,
                              connectionOverride: {
                                connectionId: conn.id,
                                connectionString: roleConnStr,
                                connectionName: conn.name,
                                roleId: role.id,
                                roleName: role.roleName
                              }
                            }));
                            setShowConnDropdown(false);
                          }}
                          style={{ paddingLeft: '28px' }}
                        >
                          <span style={{ fontSize: '10px', color: 'var(--primary)', fontWeight: 600, marginRight: '4px' }}>↳</span>
                          <span>{role.roleName}</span>
                          <span style={{ marginLeft: 'auto', fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                            {role.username}
                          </span>
                        </button>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>

        <div className="ide-divider-vertical" />

        <div className="ide-status-indicator">
          {isRunning && (
            <div className="ide-status-running">
              <Loader2 size={13} className="spin" />
              <span>Running...</span>
              {status?.startTime && (
                <LiveTimer startTime={status.startTime} />
              )}
            </div>
          )}
          {!isRunning && status?.type === 'success' && (
            <div className="ide-status-success">
              <CheckCircle2 size={13} className="text-success" />
              <span>
                Success
                {rowsCount !== undefined && ` (${rowsCount} rows)`}
                {cell._outputData?.elapsedMs !== undefined && ` in ${formatElapsed(cell._outputData.elapsedMs)}`}
              </span>
            </div>
          )}
          {!isRunning && status?.type === 'error' && (
            <div className="ide-status-error" title={status.text}>
              <AlertCircle size={13} className="text-danger" />
              <span className="ide-status-error-msg">
                {status.text || 'Query Execution Failed'}
                {errorHighlight && ` (Line ${errorHighlight.line}, Col ${errorHighlight.col})`}
              </span>
            </div>
          )}
          {!status && (
            <div className="ide-status-ready">
              <span className="ide-status-dot-ready" />
              <span>Ready</span>
            </div>
          )}
        </div>
      </div>
    );
  };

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

      if (textareaRef.current.value === (cell.content || '')) {
        return;
      }

      const start = textareaRef.current.selectionStart;
      const end = textareaRef.current.selectionEnd;
      const scrollTop = textareaRef.current.scrollTop;
      const scrollLeft = textareaRef.current.scrollLeft;
      textareaRef.current.value = cell.content || '';
      textareaRef.current.setSelectionRange(start, end);
      textareaRef.current.scrollTop = scrollTop;
      textareaRef.current.scrollLeft = scrollLeft;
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

  const checkAutocomplete = (target: HTMLTextAreaElement) => {
    const pos = target.selectionStart;
    const text = target.value;
    
    // Do not trigger autocomplete if the cursor is immediately followed by a word character (alphanumeric/underscore)
    if (pos < text.length && /[\w_]/.test(text[pos])) {
      closeAutocomplete();
      return;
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
        const sqlTypes: Suggestion[] = getSqlFunctions()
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
            
            const cache = apiClient.getSchemaCache();
            if (cache) {
              // Check if nameBeforeDot is a table alias or table name
              const table = cache.find(t => t.name.toUpperCase() === targetTableName);
              if (table) {
                isAfterDotSuggestions = true;
                dotSuggestions = table.columns.map(c => ({ label: c.name, kind: 'column' }));
              } else {
                // Check if nameBeforeDot is a schema name
                const tablesInSchema = cache.filter(t => t.schema && t.schema.toUpperCase() === nameBeforeDot);
                if (tablesInSchema.length > 0) {
                  isAfterDotSuggestions = true;
                  dotSuggestions = tablesInSchema.map(t => ({ label: t.name, kind: t.tableType || 'table' }));
                }
              }
            }
          }
        }
        
        if (isAfterDotSuggestions) {
          matched = sortSuggestions(dotSuggestions.filter(s => matchesSuggestion(s.label, matchWord)), matchWord).slice(0, 50);
        } else {
          // Check if we are expecting a table name
          const expectingTable = isExpectingTable(text, start);
          
          if (expectingTable) {
            // Only suggest schemas, tables/views/matviews and CTE aliases
            const list: Suggestion[] = [];
            const cache = apiClient.getSchemaCache();
            if (cache) {
              cache.forEach(t => {
                if (t.schema) {
                  list.push({ label: t.schema, kind: 'schema' });
                }
                list.push({ label: t.schema ? `${t.schema}.${t.name}` : t.name, kind: t.tableType || 'table' });
              });
            }
            aliases.forEach(a => {
              if (a.isCte) {
                list.push({ label: a.alias, kind: 'table' });
              }
            });
            // Deduplicate
            const unique = new Map<string, Suggestion>();
            list.forEach(s => unique.set(s.label.toUpperCase() + '-' + s.kind, s));
            const filteredSuggestions = Array.from(unique.values());
            matched = sortSuggestions(filteredSuggestions.filter(s => matchesSuggestion(s.label, matchWord)), matchWord).slice(0, 50);
          } else {
            // Suggest everything: schemas, tables, columns, keywords, and all table aliases.
            // If the query references specific tables on disk, only suggest columns from those tables to keep list relevant.
            const list: Suggestion[] = [];
            const cache = apiClient.getSchemaCache();
            
            const referencedTables = new Map<string, string>(); // tableName.toUpperCase() -> schema.toUpperCase()
            aliases.forEach(a => {
              if (!a.isCte && a.tableName) {
                referencedTables.set(a.tableName.toUpperCase(), a.schema?.toUpperCase() || '');
              }
            });

            const hasReferencedTables = referencedTables.size > 0;

            if (cache) {
              cache.forEach(t => {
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
                  t.columns.forEach(c => {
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
            getSqlFunctions().forEach(f => {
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
        const rect = target.getBoundingClientRect();
        setCoords({ top: rect.top + caret.top + caret.height, left: rect.left + caret.left });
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
    // Clear error highlights on any text edit — old position is no longer valid
    if (errorHighlight) {
      setErrorHighlight(null);
      errorDismissedRef.current = true;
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
    const funcDef = getSqlFunctions().find(f => f.name === suggestion.label);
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
      const overrideConnStr = currentCell.connectionOverride?.connectionString;
      const res = await apiClient.execute(
        currentCell.content, 
        currentCell.name || 'table', 
        isReset ? undefined : column, 
        isReset ? undefined : direction,
        undefined,
        undefined,
        500,
        undefined,
        overrideConnStr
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
      const overrideConnStr = currentCell.connectionOverride?.connectionString;
      const res = await apiClient.execute(currentCell.content, currentCell.name || 'table', undefined, undefined, expr, undefined, 500, undefined, overrideConnStr);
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
    const overrideConnStr = currentCell.connectionOverride?.connectionString;
    const res = await apiClient.execute(
      currentCell.content, 
      currentCell.name || 'table', 
      undefined, 
      undefined, 
      filterExpr, 
      true,
      undefined,
      columnName,
      overrideConnStr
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
    <div className={`sql-cell-container ${isIdeMode ? 'ide-mode-sql-cell' : ''}`} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, width: '100%' }}>
      <div 
        className={`sql-editor ${hasOutput ? 'has-output' : 'no-output'}`}
        style={isIdeMode ? {
          height: hasOutput ? '450px' : '100%',
          minHeight: '80px',
          resize: hasOutput ? 'vertical' : 'none',
          overflow: 'hidden',
          borderBottom: hasOutput ? '2px solid var(--border-color)' : 'none',
          borderRadius: 0,
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
          position: 'relative',
          backgroundColor: 'var(--bg-app)'
        } : {
          height: `${contentHeight}px`,
          borderBottom: hasOutput ? '1px solid var(--border-color)' : 'none', 
          borderBottomLeftRadius: hasOutput ? '0' : 'var(--border-radius-md)',
          borderBottomRightRadius: hasOutput ? '0' : 'var(--border-radius-md)',
          display: 'flex', 
          position: 'relative', 
          backgroundColor: 'var(--bg-app)' 
        }}
      >
        {isIdeMode && renderIdeTopBar()}

        <div className="sql-editor-workspace" style={{ display: 'flex', flex: 1, minHeight: 0, position: 'relative' }}>
          {isIdeMode && (
            <div className="ide-editor-left-toolbar">
              <button 
                className={`ide-toolbar-btn ide-btn-run ${isRunning ? 'disabled' : ''}`}
                onClick={runSql} 
                disabled={isRunning} 
                title="Execute Query (Cmd+Enter)"
              >
                <Play size={14} fill="currentColor" />
              </button>
              <button 
                className={`ide-toolbar-btn ide-btn-stop ${!isRunning ? 'disabled' : ''}`}
                onClick={async () => {
                  try {
                    await apiClient.cancelQuery(cell.connectionOverride?.connectionString);
                  } catch (err) {
                    console.error('Failed to cancel query', err);
                  }
                }} 
                disabled={!isRunning} 
                title="Cancel query execution"
              >
                <Square size={13} fill="currentColor" />
              </button>
              <button 
                className={`ide-toolbar-btn ide-btn-prettify ${!cell.content?.trim() ? 'disabled' : ''}`}
                onClick={prettifySql} 
                disabled={!cell.content?.trim() || !prettifySql} 
                title="Prettify SQL Code"
              >
                <Sparkles size={13} />
              </button>
              <button 
                className={`ide-toolbar-btn ide-btn-history ${!onShowHistory ? 'disabled' : ''}`}
                onClick={() => onShowHistory && onShowHistory(cell.id)} 
                disabled={!onShowHistory}
                title="Query History"
              >
                <History size={13} />
              </button>
              <div style={{ flex: 1 }} />
              <button 
                className={`ide-toolbar-btn ide-btn-clear ${!cell.content ? 'disabled' : ''}`}
                onClick={clearEditor} 
                disabled={!cell.content} 
                title="Clear Editor Text"
              >
                <Trash2 size={13} />
              </button>
            </div>
          )}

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
              <div key={i} className={errorHighlight && errorHighlight.line === i + 1 ? 'sql-error-line-number' : undefined}>{i + 1}</div>
            ))}
          </div>
          <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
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
              {errorHighlight
                ? highlightSqlWithError(cell.content || '', errorHighlight.range, searchQuery || undefined, activeRange)
                : searchQuery && searchQuery.length >= 2
                  ? highlightSqlWithSearch(cell.content || '', searchQuery, activeRange)
                  : highlightSql(cell.content || '')}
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
            {showAutocomplete && createPortal(
              <AutocompleteDropdown
                suggestions={suggestions}
                selectedIndex={selectedIndex}
                top={coords.top}
                left={coords.left}
                onSelect={insertSuggestion}
                position="fixed"
              />,
              document.body
            )}
          </div>
        </div>
      </div>
      
      {cell._outputData && !cell._outputData.error && (
        <div className="table-container" style={isIdeMode 
          ? { flex: 1, overflow: 'hidden', minHeight: 0, backgroundColor: 'var(--bg-surface)', display: 'flex', flexDirection: 'column' as const } 
          : { maxHeight: '460px', display: 'flex', flexDirection: 'column' as const, overflow: 'hidden' }
        }>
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
        </div>
      )}
      {cell._outputData && cell._outputData.error && (
        <div 
          onClick={handleErrorContainerClick}
          dangerouslySetInnerHTML={{ __html: formatErrorWithPosition(
            cell._outputData.error,
            cell._outputData.query || cell.content || '',
            cell._outputData.errorPosition
          ) }}
          style={isIdeMode ? {
            flex: 1,
            overflow: 'auto',
            padding: 16,
            color: 'var(--danger)',
            fontFamily: 'var(--font-mono)',
            fontSize: 'var(--text-md)',
            whiteSpace: 'pre-wrap',
            backgroundColor: 'var(--bg-surface)'
          } : {
            padding: 16,
            color: 'var(--danger)',
            fontFamily: 'var(--font-mono)',
            fontSize: 'var(--text-md)',
            whiteSpace: 'pre-wrap'
          }}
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



export default React.memo(SqlCell);
