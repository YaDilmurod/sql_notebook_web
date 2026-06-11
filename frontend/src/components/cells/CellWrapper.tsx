import React, { useState, useEffect } from 'react';
import { CELL_TYPES } from '../../types';
import type { CellData } from '../../types';
import type { SavedConnection } from '../../api/client';
import { ChevronDownIcon, MoveDownIcon, MoveUpIcon, DeleteIcon } from '../ui/Icons';
import InformationCell from './InformationCell';
import SqlCell from './SqlCell';
import ChartCell from './ChartCell';
import SummaryCell from './SummaryCell';

const LiveTimer: React.FC<{ startTime: number, text: string }> = ({ startTime, text }) => {
  const [elapsed, setElapsed] = useState(Date.now() - startTime);
  useEffect(() => {
    const timer = setInterval(() => setElapsed(Date.now() - startTime), 100);
    return () => clearInterval(timer);
  }, [startTime]);
  return (
    <>
      {text}{text ? ' ' : ''}<span style={{ fontVariantNumeric: 'tabular-nums', display: 'inline-block', minWidth: '40px', textAlign: text ? 'left' : 'center' }}>({(elapsed / 1000).toFixed(1)}s)</span>
    </>
  );
};

import { format as formatSql } from 'sql-formatter';
import { useToast } from '../../context/ToastContext';
import Modal from '../ui/Modal';
import Input from '../ui/Input';
import { Edit2, Play, Loader2, Square, History, Database, Maximize2 } from 'lucide-react';
import { getQueryAtCursor } from './sqlParser';
import { apiClient } from '../../api/client';

interface CellWrapperProps {
  cell: CellData;
  idx: number;
  cells: CellData[];
  setCells: React.Dispatch<React.SetStateAction<CellData[]>>;
  updateCell: (id: string, updater: (cell: CellData) => CellData) => void;
  isConnected: boolean;
  saveHistorySnapshot: () => void;
  onPreviewTable: (tableName: string) => void;
  executeCell: (cellId: string, queryOverride?: string) => Promise<void>;
  activeCellId: string | null;
  setActiveCellId: (id: string | null) => void;
  savedConnections: SavedConnection[];
  onShowHistory?: (cellId: string) => void;
  isIdeMode?: boolean;
  onToggleIdeMode?: (cellId: string) => void;
}

const CellWrapper: React.FC<CellWrapperProps> = ({ 
  cell, idx, cells, setCells, updateCell, isConnected, saveHistorySnapshot, onPreviewTable, executeCell,
  activeCellId, setActiveCellId, savedConnections, onShowHistory, isIdeMode, onToggleIdeMode
}) => {

  const toast = useToast();
  const toolbarRef = React.useRef<HTMLDivElement>(null);
  const [isToolbarVisible, setIsToolbarVisible] = React.useState(true);

  React.useEffect(() => {
    if (!toolbarRef.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsToolbarVisible(entry.isIntersecting),
      { threshold: 0 }
    );
    observer.observe(toolbarRef.current);
    return () => observer.disconnect();
  }, []);

  const cellsRef = React.useRef(cells);
  React.useEffect(() => {
    cellsRef.current = cells;
  }, [cells]);
  const [isRenameModalOpen, setIsRenameModalOpen] = React.useState(false);
  const [tempName, setTempName] = React.useState('');
  const [isRunHovered, setIsRunHovered] = React.useState(false);
  const [isLeftRunHovered, setIsLeftRunHovered] = React.useState(false);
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

  const meta = CELL_TYPES[cell.type] || { label: 'Unknown', badgeClass: '', needsConnection: false };
  const isSystemCell = cell.type === 'connection' || cell.type === 'schema';
  const disabled = !isConnected && meta.needsConnection;

  const toggleCollapse = () => {
    updateCell(cell.id, c => ({ ...c, _collapsed: !c._collapsed }));
  };

  const moveCell = (direction: 'up' | 'down') => {
    saveHistorySnapshot();
    setCells(prev => {
      const copy = [...prev];
      const currentIdx = copy.findIndex(c => c.id === cell.id);
      if (currentIdx === -1) return prev;
      const targetIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1;
      if (targetIdx < 0 || targetIdx >= copy.length) return prev;
      [copy[currentIdx], copy[targetIdx]] = [copy[targetIdx], copy[currentIdx]];
      return copy;
    });
  };

  const deleteCell = () => {
    saveHistorySnapshot();
    setCells(prev => prev.filter(c => c.id !== cell.id));
    toast.info("Cell deleted");
  };

  const runSql = React.useCallback(async () => {
    if (disabled) return;
    
    const currentCells = cellsRef.current;
    if (cell.type === 'chart' || cell.type === 'summary') {
      let ds = '';
      try { ds = JSON.parse(cell.content || '{}').ds; } catch { /* ignore */ }
      
      const availableDs = currentCells.filter(c => c.type === 'sql').map(c => c.name || `table_${currentCells.indexOf(c)}`);
      if (!ds || !availableDs.includes(ds)) {
        const beforeCells = currentCells.slice(0, idx).reverse().filter(c => c.type === 'sql');
        if (beforeCells.length > 0) ds = beforeCells[0].name || `table_${currentCells.indexOf(beforeCells[0])}`;
        else if (availableDs.length > 0) ds = availableDs[0];
      }

      const sourceCell = currentCells.find(c => c.type === 'sql' && (c.name || `table_${currentCells.indexOf(c)}`) === ds);
      if (sourceCell) {
        updateCell(cell.id, c => ({ ...c, _lastStatus: { type: 'running', text: 'Refreshing...', startTime: Date.now() } }));
        await executeCell(sourceCell.id);
        updateCell(cell.id, c => ({ ...c, _lastStatus: { type: 'success', text: 'Refreshed' } }));
        setTimeout(() => updateCell(cell.id, c => ({ ...c, _lastStatus: undefined })), 2000);
      } else {
        updateCell(cell.id, c => ({ ...c, _lastStatus: { type: 'error', text: 'Source not found' } }));
      }
      return;
    }

    let queryToRun = cell.content;
    const ta = document.getElementById(`sqlnb-textarea-${cell.id}`) as HTMLTextAreaElement;
    if (ta) {
      if (ta.selectionStart !== ta.selectionEnd) {
        queryToRun = ta.value.substring(ta.selectionStart, ta.selectionEnd);
      } else {
        queryToRun = getQueryAtCursor(ta.value, ta.selectionStart);
      }
    }

    await executeCell(cell.id, queryToRun);
  }, [disabled, cell.id, cell.type, updateCell, executeCell, idx, cell.content]);

  const prettifySql = React.useCallback(() => {
    if (cell.type !== 'sql') return;
    const currentValue = cell.content || '';
    if (!currentValue.trim()) return;
    try {
      const formatted = formatSql(currentValue, {
        language: 'postgresql',
        tabWidth: 2,
        indentStyle: 'standard',
        keywordCase: 'upper',
        dataTypeCase: 'upper',
        functionCase: 'upper',
        logicalOperatorNewline: 'before',
        linesBetweenQueries: 1,
      });
      if (formatted !== currentValue) {
        saveHistorySnapshot();
        const ta = document.getElementById(`sqlnb-textarea-${cell.id}`) as HTMLTextAreaElement;
        if (ta) {
          ta.focus();
          ta.setSelectionRange(0, ta.value.length);
          document.execCommand('insertText', false, formatted);
          ta.setSelectionRange(0, 0);
        } else {
          updateCell(cell.id, c => ({ ...c, content: formatted }));
        }
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error('SQL Formatting failed:', e);
      toast.error(`SQL Formatting failed: ${msg}`);
    }
  }, [cell.id, cell.type, cell.content, updateCell, toast, saveHistorySnapshot]);

  const renderContent = () => {
    if (cell.type === 'information') {
      return <InformationCell cell={cell} updateCell={updateCell} isActive={activeCellId === cell.id} />;
    }
    if (cell.type === 'sql') {
      return (
        <SqlCell 
          cell={cell} 
          updateCell={updateCell} 
          idx={idx} 
          isConnected={isConnected} 
          onPreviewTable={onPreviewTable}
          runSql={runSql}
          isActive={activeCellId === cell.id}
          isIdeMode={isIdeMode}
          savedConnections={savedConnections}
          onShowHistory={onShowHistory}
          prettifySql={prettifySql}
        />
      );
    }
    if (cell.type === 'chart') {
      return <ChartCell cell={cell} updateCell={updateCell} cells={cells} idx={idx} />;
    }
    if (cell.type === 'summary') {
      return <SummaryCell cell={cell} updateCell={updateCell} cells={cells} idx={idx} />;
    }
    return <div style={{ padding: 16 }}>Not Implemented: {cell.type}</div>;
  };

  return (
    <div style={isIdeMode 
      ? { display: 'flex', flexDirection: 'row', gap: '8px', alignItems: 'stretch', position: 'relative', height: '100%', width: '100%', overflow: 'hidden' }
      : { display: 'flex', flexDirection: 'row', gap: '8px', alignItems: 'flex-start', position: 'relative' }
    }>
      {!isIdeMode && (
        <div style={{ width: '32px', flexShrink: 0, position: 'sticky', top: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', zIndex: 10 }}>
          {!isToolbarVisible && (cell.type === 'sql' || cell.type === 'chart' || cell.type === 'summary') && (
            <>
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  if (cell._lastStatus?.type === 'running') {
                    try {
                      await apiClient.cancelQuery(cell.connectionOverride?.connectionString);
                    } catch (err) {
                      console.error('Failed to cancel query', err);
                    }
                  } else {
                    runSql();
                  }
                }}
                title={cell._lastStatus?.type === 'running' ? "Stop Query" : (cell.type === 'sql' ? "Run (Cmd+Enter)" : "Run source SQL to refresh data")}
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                  color: cell._lastStatus?.type === 'running' 
                    ? (isLeftRunHovered ? 'var(--danger)' : 'var(--text-muted)')
                    : 'var(--primary)',
                  cursor: 'pointer',
                  padding: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 'var(--border-radius-sm)',
                  transition: 'background-color 0.2s, color 0.2s, border-color 0.2s',
                  boxShadow: '0 2px 4px color-mix(in srgb, var(--bg-app) 10%, transparent)'
                }}
                onMouseOver={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-surface-hover)';
                  e.currentTarget.style.borderColor = cell._lastStatus?.type === 'running' ? 'var(--danger)' : 'var(--primary)';
                  setIsLeftRunHovered(true);
                }}
                onMouseOut={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-surface)';
                  e.currentTarget.style.borderColor = 'var(--border-color)';
                  setIsLeftRunHovered(false);
                }}
              >
                {cell._lastStatus?.type === 'running' ? (
                  isLeftRunHovered ? <Square size={16} fill="currentColor" /> : <Loader2 size={16} className="spin" />
                ) : (
                  <Play size={16} fill="currentColor" />
                )}
              </button>
              {cell._lastStatus?.type === 'running' && cell._lastStatus.startTime && (
                <span style={{ 
                  fontSize: 'var(--text-xs)', 
                  color: 'var(--text-muted)', 
                  fontFamily: 'var(--font-mono)',
                  whiteSpace: 'nowrap',
                  marginTop: '-2px'
                }}>
                  <LiveTimer startTime={cell._lastStatus.startTime} text="" />
                </span>
              )}
            </>
          )}
        </div>
      )}
      <div 
        id={cell.id} 
        className={`cell ${cell._collapsed && !isIdeMode ? 'collapsed' : ''} ${activeCellId === cell.id ? 'active' : ''} ${isIdeMode ? 'ide-mode-cell' : ''}`}
        onClick={() => setActiveCellId(cell.id)}
        style={isIdeMode ? { flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden', border: 'none', borderRadius: 0, margin: 0, boxShadow: 'none' } : { flex: 1, minWidth: 0 }}
      >
        {!isIdeMode && (
        <div className="cell-toolbar" ref={toolbarRef}>
        {!isSystemCell && (
          <button 
            className="cell-collapse-btn" 
            title={cell._collapsed ? 'Expand' : 'Collapse'}
            onClick={toggleCollapse}
          >
            <ChevronDownIcon className={`cell-collapse-chevron ${cell._collapsed ? 'collapsed' : ''}`} />
          </button>
        )}
        
        <div className={`cell-badge ${meta.badgeClass}`}>
          {meta.label}
        </div>
        
        {/* Interactive Cell Name Display (matches project name style) */}
        {cell.type === 'sql' && (
          <div 
            onClick={() => {
              setTempName(cell.name || `table_${idx}`);
              setIsRenameModalOpen(true);
            }}
            className="cell-name-display"
            title="Click to rename cell"
            style={{ marginLeft: '8px' }}
          >
            <span>{cell.name || `table_${idx}`}</span>
            <Edit2 size={12} style={{ color: 'var(--text-muted)' }} />
          </div>
        )}

        {/* Per-cell Connection Selector */}
        {cell.type === 'sql' && (
          <div className="cell-conn-selector" ref={connDropdownRef}>
            <button
              className={`cell-conn-btn ${cell.connectionOverride ? 'cell-conn-btn-override' : ''}`}
              onClick={() => setShowConnDropdown(!showConnDropdown)}
              title={cell.connectionOverride 
                ? `Using: ${cell.connectionOverride.connectionName}${cell.connectionOverride.roleName ? ` (${cell.connectionOverride.roleName})` : ''}`
                : 'Using default connection'}
            >
              <Database size={12} />
              <span>
                {cell.connectionOverride 
                  ? (cell.connectionOverride.roleName 
                      ? `${cell.connectionOverride.connectionName} · ${cell.connectionOverride.roleName}`
                      : cell.connectionOverride.connectionName)
                  : 'Default'}
              </span>
            </button>
            {showConnDropdown && (
              <div className="cell-conn-dropdown">
                <button
                  className={`cell-conn-dropdown-item ${!cell.connectionOverride ? 'active' : ''}`}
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
                  <span>Default (main panel)</span>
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
                        className={`cell-conn-dropdown-item ${isThisConn && !cell.connectionOverride?.roleId ? 'active' : ''}`}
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
                        // Build connection string with this role's credentials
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
                            className={`cell-conn-dropdown-item cell-conn-dropdown-role ${isThisConn && cell.connectionOverride?.roleId === role.id ? 'active' : ''}`}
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
        )}

        {/* Run Button (placed after initial buttons on the left to avoid toast overlap) */}
        {(cell.type === 'sql' || cell.type === 'chart' || cell.type === 'summary') && (
          <div style={{ display: 'flex', alignItems: 'center', marginLeft: '12px' }}>
            <button 
              className="btn-action btn-run-cell" 
              onClick={async () => {
                if (cell._lastStatus?.type === 'running') {
                  try {
                    await apiClient.cancelQuery(cell.connectionOverride?.connectionString);
                  } catch (e) {
                    console.error('Failed to cancel query', e);
                  }
                } else {
                  runSql();
                }
              }}
              onMouseEnter={() => setIsRunHovered(true)}
              onMouseLeave={() => setIsRunHovered(false)}
              title={cell._lastStatus?.type === 'running' ? "Stop Query" : (cell.type === 'sql' ? "Run (Cmd+Enter)" : "Run source SQL to refresh data")} 
              style={{ 
                color: cell._lastStatus?.type === 'running' 
                  ? (isRunHovered ? 'var(--danger)' : 'var(--text-muted)')
                  : 'var(--primary)', 
                fontWeight: 600, 
                display: 'flex', 
                alignItems: 'center', 
                gap: '4px' 
              }}
            >
              {cell._lastStatus?.type === 'running' ? (
                isRunHovered ? <Square size={14} fill="currentColor" /> : <Loader2 size={14} className="spin" />
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
              )}
              {cell._lastStatus?.type === 'running' ? (isRunHovered ? 'Stop' : 'Running') : 'Run'}
            </button>
            {cell._lastStatus && (
              <span style={{ 
                marginLeft: '8px', 
                fontSize: 'var(--text-sm)',
                fontWeight: 500,
                color: cell._lastStatus.type === 'error' ? 'var(--danger)' : (cell._lastStatus.type === 'running' ? 'var(--primary)' : 'var(--text-muted)')
              }}>
                {cell._lastStatus.type === 'running' && cell._lastStatus.startTime ? (
                  <LiveTimer startTime={cell._lastStatus.startTime} text={cell._lastStatus.text} />
                ) : (
                  cell._lastStatus.text
                )}
              </span>
            )}
          </div>
        )}

        {/* Spacer & Status */}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '12px', marginRight: '12px' }}>
          {/* Status Text (Schema/Chart/Summary) */}
          <span className="cell-status" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
            {/* Status text will go here */}
          </span>
        </div>
        
        <div className="cell-actions">
          {/* Cell specific actions go here (Run, Refresh, etc) */}

          {cell.type === 'sql' && onToggleIdeMode && (
            <button className="btn-action" onClick={() => onToggleIdeMode(cell.id)} title="Expand to IDE Mode">
              <Maximize2 size={14} /> Expand
            </button>
          )}

          {cell.type === 'sql' && onShowHistory && (
            <button className="btn-action" onClick={() => onShowHistory(cell.id)} title="View run history for this cell" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <History size={14} /> History
            </button>
          )}

          {cell.type === 'sql' && (
            <button className="btn-action" onClick={prettifySql} title="Format SQL (Prettify)">Prettify</button>
          )}
          
          {!isSystemCell && (
            <>
              {idx > 0 && (
                <button className="btn-icon" onClick={() => moveCell('up')}>
                  <MoveUpIcon />
                </button>
              )}
              {idx < cells.length - 1 && (
                <button className="btn-icon" onClick={() => moveCell('down')}>
                  <MoveDownIcon />
                </button>
              )}
              <button className="btn-icon btn-delete" onClick={deleteCell}>
                <DeleteIcon />
              </button>
            </>
          )}
        </div>
      </div>
      )}
      
      {(!cell._collapsed || isIdeMode) && (
        <div className="cell-content">
          {renderContent()}
        </div>
      )}

      {isRenameModalOpen && (
        <Modal
          id={`rename-cell-${cell.id}`}
          title="Rename SQL Cell"
          isOpen={isRenameModalOpen}
          onClose={() => setIsRenameModalOpen(false)}
          size="sm"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px' }}>
            <div className="conn-modal-field" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-muted)' }}>Cell/Output Name</label>
              <Input
                type="text"
                value={tempName}
                onChange={(e) => setTempName(e.target.value)}
                placeholder="Enter new cell name"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    updateCell(cell.id, c => ({ ...c, name: tempName }));
                    setIsRenameModalOpen(false);
                  }
                }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button className="conn-modal-cancel-btn" onClick={() => setIsRenameModalOpen(false)}>
                Cancel
              </button>
              <button 
                className="btn-primary" 
                onClick={() => {
                  updateCell(cell.id, c => ({ ...c, name: tempName }));
                  setIsRenameModalOpen(false);
                }}
              >
                Rename
              </button>
            </div>
          </div>
        </Modal>
      )}
      </div>
    </div>
  );
};

const areEqual = (prevProps: CellWrapperProps, nextProps: CellWrapperProps) => {
  if (prevProps.cell !== nextProps.cell) return false;
  if (prevProps.idx !== nextProps.idx) return false;
  if (prevProps.isConnected !== nextProps.isConnected) return false;
  if (prevProps.activeCellId !== nextProps.activeCellId) return false;
  
  const wasActive = prevProps.activeCellId === prevProps.cell.id;
  const isActive = nextProps.activeCellId === nextProps.cell.id;
  if (wasActive !== isActive) return false;
  
  if (prevProps.cells.length !== nextProps.cells.length) return false;
  if (prevProps.savedConnections !== nextProps.savedConnections) return false;

  // Chart and summary cells need to update if the list of SQL cells or their names/outputs changed
  if (prevProps.cell.type === 'chart' || prevProps.cell.type === 'summary') {
    if (prevProps.cells !== nextProps.cells) return false;
  }

  return true;
};

export default React.memo(CellWrapper, areEqual);
