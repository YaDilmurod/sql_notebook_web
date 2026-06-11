import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import type { CellData } from './types';
import Notebook from './components/Notebook';
import NavigatorPanel from './components/ui/NavigatorPanel';
import ProjectSelectorModal from './components/ui/ProjectSelectorModal';
import { Play, RefreshCw, Save, Plus, FileCode2, Loader2, FolderOpen, Edit2, BookOpen, Keyboard, GitFork, History, PanelLeft, Upload, Maximize2, Minimize2, Shield, Settings } from 'lucide-react';
import { apiClient } from './api/client';
import type { SavedConnection } from './api/client';
import { useNotebookHistory } from './hooks/useNotebookHistory';
import { useProjectManager } from './hooks/useProjectManager';
import { useSchemaManager } from './hooks/useSchemaManager';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import Modal from './components/ui/Modal';
import Wiki from './components/Wiki';
import Input from './components/ui/Input';
import HistoryModal from './components/ui/HistoryModal';
import type { HistoryEntry } from './components/ui/HistoryModal';
import { clearActiveFilter } from './components/outputs/table/table-state';
import { formatElapsed } from './components/ui-utils';
import { useToast } from './context/ToastContext';
import DdlModal from './components/outputs/DdlModal';
import SchemaView from './components/outputs/SchemaView';
import ConnectionPanel from './components/ConnectionPanel';
import type { ConnectionPanelHandle } from './components/ConnectionPanel';
import ErdModal from './components/outputs/ErdModal';
import FkPreviewModal from './components/outputs/FkPreviewModal';
import TablePreviewModal from './components/outputs/TablePreviewModal';
import ProjectDiffModal from './components/ui/ProjectDiffModal';
import FileUploadModal from './components/FileUploadModal';
import SearchBar from './components/ui/SearchBar';
import { SearchProvider, type SearchMatchInfo } from './context/SearchContext';
import IdeView from './components/IdeView';

const isMac = typeof window !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.userAgent || navigator.platform || '');

function App() {
  const toast = useToast();
  const { 
    cells, 
    setCells, 
    saveHistorySnapshot, 
    undo, 
    redo, 
    clearHistory 
  } = useNotebookHistory([
    { id: '1', type: 'connection', content: 'postgres||' },
    { id: '2', type: 'schema', content: '' },
    { id: '3', type: 'sql', content: '', name: 'table_1' }
  ]);

  const [isConnected, setIsConnected] = useState(false);
  const [dbName, setDbName] = useState('');
  const [isRunningAll, setIsRunningAll] = useState(false);
  const [isWikiOpen, setIsWikiOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyCellFilter, setHistoryCellFilter] = useState<string | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchMatch, setActiveSearchMatch] = useState<SearchMatchInfo | null>(null);
  const [savedConnections, setSavedConnections] = useState<SavedConnection[]>([]);
  const [ideMode, setIdeMode] = useState(false);
  const [ideActiveCellId, setIdeActiveCellId] = useState<string | null>(null);

  // Fetch saved connections on mount and when connection state changes
  useEffect(() => {
    apiClient.getSavedConnections().then(res => {
      if (res.success && Array.isArray(res.connections)) {
        setSavedConnections(res.connections);
      }
    }).catch(() => {});
  }, [isConnected]);

  // Foreign Key Preview State
  const [fkPreview, setFkPreview] = useState<{ schema: string; table: string; column: string; value: string } | null>(null);

  // Cell Navigation/Focus State
  const [activeCellId, setActiveCellId] = useState<string | null>(null);

  const connectionCell = useMemo(() => {
    return cells.find(c => c.type === 'connection');
  }, [cells]);

  useEffect(() => {
    const hasConnection = cells.some(c => c.type === 'connection');
    if (!hasConnection) {
      setCells(prev => [
        { id: crypto.randomUUID(), type: 'connection', content: 'postgres||' },
        ...prev
      ]);
    }
  }, [cells, setCells]);

  // Project Management custom hook
  const {
    projects,
    activeProjectId,
    activeProjectName,
    isSaving,
    isProjectSelectorOpen,
    isRenameModalOpen,
    tempProjectName,
    queryHistory,
    isDirty,
    isDiskChanged,
    loadProject,
    handleNewProject,
    handleCreateNewProject,
    handleRenameProject,
    handleDeleteProject,
    handleSaveProject,
    handleRefreshProject,
    handleConnectionSaved,
    handleClearHistory,
    openRenameModal,
    setTempProjectName,
    setIsProjectSelectorOpen,
    setIsRenameModalOpen,
    setQueryHistory,
    activeProjectIdRef,
    activeProjectNameRef,
    isDiffModalOpen,
    setIsDiffModalOpen,
    handleApplyDiskChanges,
    handleRejectDiskChanges
  } = useProjectManager({
    cells,
    setCells,
    clearHistory,
    setIsConnected,
    setDbName
  });

  // Schema Management custom hook
  const {
    schemaData,
    schemaLoading,
    showFullscreenErd,
    showDetails,
    previewTable,
    ddlInfo,
    ddlContent,
    ddlLoading,
    ddlError,
    fetchSchema,
    handleDropObject,
    handleRefreshMatView,
    handlePreviewTable,
    handleGlobalViewDdl,
    setShowFullscreenErd,
    setShowDetails,
    setPreviewTable,
    setDdlInfo
  } = useSchemaManager({ isConnected });

  const [showConnectionPanel, setShowConnectionPanel] = useState<boolean>(() => {
    const saved = localStorage.getItem('sql_notebook_show_connection_panel');
    return saved !== null ? saved === 'true' : true;
  });

  const [panelWidth, setPanelWidth] = useState<number>(() => {
    const saved = localStorage.getItem('sql_notebook_panel_width');
    return saved ? Math.max(220, Math.min(600, Number(saved))) : 360;
  });
  const panelResizing = useRef(false);
  const connectionPanelRef = useRef<ConnectionPanelHandle>(null);
  const [isPanelSettingsOpen, setIsPanelSettingsOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('sql_notebook_show_connection_panel', String(showConnectionPanel));
  }, [showConnectionPanel]);

  useEffect(() => {
    localStorage.setItem('sql_notebook_panel_width', String(panelWidth));
  }, [panelWidth]);

  // Keep API client updated with the active connection string for automatic reconnection
  useEffect(() => {
    if (isConnected && connectionCell) {
      const parts = connectionCell.content.split('||');
      const connStr = parts.length >= 3
        ? parts[2]
        : parts.length > 1
        ? parts.slice(1).join('||')
        : connectionCell.content;
      
      if (connStr && connStr.trim()) {
        apiClient.setActiveConnectionString(connStr.trim());
      }
    } else {
      apiClient.setActiveConnectionString(null);
    }
  }, [isConnected, connectionCell]);

  // Hook up window beforeunload prompt
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isDirty]);

  const cellsRef = useRef(cells);
  useEffect(() => { cellsRef.current = cells; }, [cells]);

  const updateCell = useCallback((id: string, updater: (cell: CellData) => CellData) => {
    setCells((prev) => prev.map((c) => (c.id === id ? updater(c) : c)));
  }, [setCells]);

  const executeCell = useCallback(async (cellId: string, queryOverride?: string) => {
    const cellIdx = cellsRef.current.findIndex(c => c.id === cellId);
    if (cellIdx === -1) return;
    const cell = cellsRef.current[cellIdx];
    
    if (cell.type !== 'sql') return;

    // Clear active table filters for this cell when running the main query
    const idx = (() => {
      const parsed = parseInt(cellId);
      if (!isNaN(parsed)) return parsed;
      let hash = 0;
      for (let i = 0; i < cellId.length; i++) {
        hash = (hash << 5) - hash + cellId.charCodeAt(i);
        hash |= 0;
      }
      return Math.abs(hash);
    })();
    clearActiveFilter(idx);

    updateCell(cellId, c => ({ ...c, _lastStatus: { type: 'running', text: 'Running...', startTime: Date.now() } }));
    
    const queryToRun = queryOverride !== undefined ? queryOverride : cell.content;
    let historyEntry: HistoryEntry | null = null;
    
    try {
      const cellName = cell.name || `table_${cellIdx}`;
      const overrideConnStr = cell.connectionOverride?.connectionString;
      const res = await apiClient.execute(queryToRun, cellName, undefined, undefined, undefined, undefined, 500, undefined, overrideConnStr);
      
      if (res.error) {
        const isCancelled = res.error.includes('canceling statement due to user request') || res.error.includes('Connection terminated unexpectedly');
        updateCell(cellId, c => ({ 
          ...c, 
          _outputData: isCancelled ? { ...res, error: 'Query cancelled by user' } : res,
          _lastStatus: { type: 'error', text: isCancelled ? `Cancelled (${formatElapsed(res.elapsedMs)})` : `Failed (${formatElapsed(res.elapsedMs)})` } 
        }));
        historyEntry = {
          id: crypto.randomUUID(),
          query: queryToRun,
          rowCount: 0,
          datetime: new Date().toISOString(),
          status: 'error',
          errorMessage: res.error
        };
      } else {
        let statusText = '';
        if (res.command === 'SELECT') {
          statusText = formatElapsed(res.elapsedMs);
        } else if (res.command) {
          if (res.rowCount > 0 && ['INSERT', 'UPDATE', 'DELETE'].includes(res.command)) {
            statusText = `${res.command} ${res.rowCount} in ${formatElapsed(res.elapsedMs)}`;
          } else {
            statusText = `${res.command} in ${formatElapsed(res.elapsedMs)}`;
          }
        } else {
          statusText = formatElapsed(res.elapsedMs);
        }

        updateCell(cellId, c => ({ 
          ...c, 
          _outputData: res,
          _lastStatus: { type: 'success', text: statusText } 
        }));

        historyEntry = {
          id: crypto.randomUUID(),
          cellId: cellId,
          query: queryToRun,
          rowCount: res.rowCount || 0,
          datetime: new Date().toISOString(),
          status: 'success'
        };

        // Refresh schema if query was schema-modifying
        const cmd = res.command ? res.command.toUpperCase() : '';
        const isSchemaModifying = 
          cmd.startsWith('CREATE') || 
          cmd.startsWith('DROP') || 
          cmd.startsWith('ALTER') ||
          /\b(CREATE|DROP|ALTER|REFRESH)\s+MATERIALIZED\s+VIEW\b/i.test(queryToRun);
        if (isSchemaModifying) {
          fetchSchema();
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      updateCell(cellId, c => ({ 
        ...c, 
        _outputData: { error: msg, rows: [], fields: [], rowCount: 0, command: '', elapsedMs: 0, hasMore: false, maxRows: 0 },
        _lastStatus: { type: 'error', text: 'Failed' } 
      }));
      historyEntry = {
        id: crypto.randomUUID(),
        cellId: cellId,
        query: queryToRun,
        rowCount: 0,
        datetime: new Date().toISOString(),
        status: 'error',
        errorMessage: msg
      };
    } finally {
      if (historyEntry) {
        setQueryHistory(prev => {
          const updated = [historyEntry!, ...prev];
          if (activeProjectIdRef.current) {
            apiClient.saveProject(
              activeProjectIdRef.current,
              activeProjectNameRef.current,
              cellsRef.current,
              updated
            ).catch(e => console.error("Auto-saving execution history failed:", e));
          }
          return updated;
        });
      }
    }
  }, [updateCell, fetchSchema, setQueryHistory, activeProjectIdRef, activeProjectNameRef]);

  const runAllSql = useCallback(async () => {
    if (isRunningAll) return;
    
    if (!isConnected) {
      const connCell = cellsRef.current.find(c => c.type === 'connection');
      if (!connCell) {
        toast.error("No connection block found.");
        return;
      }
      
      const parts = connCell.content.split('||');
      const connStr = parts.length >= 3
        ? parts[2]
        : parts.length > 1
        ? parts.slice(1).join('||')
        : connCell.content;
      
      if (!connStr.trim()) {
        toast.error("Connection string is empty.");
        return;
      }
      
      setIsRunningAll(true);
      try {
        const res = await apiClient.connect(connStr);
        if (res.success) {
          setIsConnected(true);
          setDbName(res.dbName || '');
          toast.success(`Connected to database "${res.dbName || 'postgres'}"`);
        } else {
          toast.error("Connection failed: " + (res.error || 'Unknown error'));
          setIsRunningAll(false);
          return;
        }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        toast.error("Connection failed: " + msg);
        setIsRunningAll(false);
        return;
      }
    } else {
      setIsRunningAll(true);
    }
    
    const sqlCells = cellsRef.current.filter(c => c.type === 'sql');
    if (sqlCells.length > 0) {
      for (const cell of sqlCells) {
        await executeCell(cell.id);
      }
    }
    
    setIsRunningAll(false);
  }, [isConnected, isRunningAll, executeCell, toast]);

  const handleInsertQueryAsCell = useCallback((query: string) => {
    saveHistorySnapshot();
    const existingNames = new Set(cells.map(c => c.name).filter(Boolean));
    let counter = Math.max(1, cells.length + 1);
    let candidate = `table_${counter}`;
    while (existingNames.has(candidate)) {
      counter++;
      candidate = `table_${counter}`;
    }

    const newCell: CellData = {
      id: crypto.randomUUID(),
      type: 'sql',
      content: query,
      name: candidate
    };
    setCells(prev => [...prev, newCell]);
    setIsHistoryOpen(false);
    toast.success('Query inserted as a new cell');
  }, [cells, setCells, saveHistorySnapshot, toast]);
  // Hook global keyboard shortcuts
  useKeyboardShortcuts({
    cells,
    activeCellId,
    setActiveCellId,
    handleNewProject,
    setIsProjectSelectorOpen,
    handleSaveProject,
    runAllSql,
    setIsWikiOpen,
    setIsShortcutsOpen,
    setIsSearchOpen,
    undo,
    redo
  });

  // Document-level click-outside handler to deselect active cell
  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // Don't deselect if clicking inside a cell, modal, sidebar, toolbar, or block navigator
      if (
        target.closest('.cell') ||
        target.closest('.sqlnb-modal-overlay') ||
        target.closest('.connection-panel') ||
        target.closest('.notebook-toolbar') ||
        target.closest('.navigator-panel') ||
        target.closest('.insert-cell-divider')
      ) {
        return;
      }
      setActiveCellId(null);
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, []);



  return (
    <SearchProvider query={searchQuery} activeMatch={activeSearchMatch}>
    <div id="app">

      <div className="notebook-toolbar">
        {/* Show Panel button (only when panel is hidden) */}
        {!showConnectionPanel && (
          <button 
            className="btn-action" 
            onClick={() => setShowConnectionPanel(true)}
            style={{ 
              display: 'flex', alignItems: 'center', justifyContent: 'center', 
              width: '28px', height: '28px', padding: 0, marginRight: '8px',
              color: 'var(--text-subtle)', borderColor: 'var(--border-color)'
            }}
            title="Show Connection Panel"
          >
            <PanelLeft size={16} />
          </button>
        )}

        {/* Project Management UI */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderRight: '1px solid var(--border-color)', paddingRight: '12px', marginRight: '4px' }}>
          <FileCode2 size={16} style={{ color: 'var(--text-muted)' }} />
          
          <div 
            onClick={openRenameModal} 
            className="project-name-display"
            title="Click to rename project"
          >
            <span style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: 'var(--text-base)' }}>
              {activeProjectName}
            </span>
            <Edit2 size={12} style={{ color: 'var(--text-muted)' }} />
          </div>

          <button className="btn-action" onClick={handleNewProject} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-sm)' }} title="New Project">
            <Plus size={14} />
            New
          </button>

          <button className="btn-action" onClick={() => setIsProjectSelectorOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-sm)' }} title="Open Project Selector Modal">
            <FolderOpen size={14} />
            Open
          </button>

          <button 
            className="btn-action" 
            onClick={handleSaveProject} 
            disabled={isSaving} 
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '4px', 
              fontSize: 'var(--text-sm)',
              position: 'relative'
            }} 
            title="Save Project to Workspace"
          >
            {isSaving ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
            Save
            {isDirty && (
              <span style={{
                position: 'absolute',
                top: '-4px',
                right: '-4px',
                width: '8px',
                height: '8px',
                backgroundColor: 'var(--warning)',
                borderRadius: '50%',
                boxShadow: '0 0 0 2px var(--bg-surface)'
              }} />
            )}
          </button>
        </div>

        <button 
          className="btn-action" 
          onClick={() => setIsWikiOpen(true)} 
          style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-sm)', marginLeft: '8px' }} 
          title="SQL Reference & Functions Wiki"
        >
          <BookOpen size={14} />
          Wiki
        </button>

        <button 
          className="btn-action" 
          onClick={() => setIsShortcutsOpen(true)} 
          style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-sm)', marginLeft: '8px' }} 
          title="Keyboard Shortcuts Help"
        >
          <Keyboard size={14} />
          Shortcuts
        </button>

        <button 
          className="btn-action" 
          onClick={() => setIsHistoryOpen(true)} 
          style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-sm)', marginLeft: '8px' }} 
          title="Execution History"
        >
          <History size={14} />
          History
        </button>

        <button 
          className="btn-action" 
          id="btn-refresh-file" 
          onClick={handleRefreshProject}
          title="Migrate this notebook to the latest format" 
          style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '4px', 
            fontSize: 'var(--text-sm)', 
            marginLeft: '8px',
            position: 'relative'
          }}
        >
          <RefreshCw size={14} />
          Refresh File
          {isDiskChanged && (
            <span style={{
              position: 'absolute',
              top: '-4px',
              right: '-4px',
              width: '8px',
              height: '8px',
              backgroundColor: 'var(--warning)',
              borderRadius: '50%',
              boxShadow: '0 0 0 2px var(--bg-surface)'
            }} />
          )}
        </button>

        <button 
          className={`btn-action ${ideMode ? 'btn-ide-active' : ''}`}
          onClick={() => {
            if (ideMode) {
              setIdeMode(false);
            } else {
              const firstSqlCell = cells.find(c => c.type === 'sql');
              if (firstSqlCell) {
                setIdeMode(true);
                setIdeActiveCellId(firstSqlCell.id);
              }
            }
          }}
          style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '4px', 
            fontSize: 'var(--text-sm)', 
            marginLeft: '12px',
            ...(ideMode ? {
              backgroundColor: 'color-mix(in srgb, var(--primary) 12%, var(--bg-surface))',
              borderColor: 'color-mix(in srgb, var(--primary) 40%, var(--border-color))',
              color: 'var(--primary)',
              fontWeight: 600
            } : {})
          }}
          title={ideMode ? 'Switch to Notebook View' : 'Switch to IDE View'}
        >
          {ideMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          {ideMode ? 'Notebook' : 'IDE'}
        </button>

        <button 
          className="btn-run-all" 
          id="btn-run-all" 
          onClick={() => runAllSql()} 
          disabled={isRunningAll}
          style={{ marginLeft: '12px' }}
        >
          {isRunningAll ? <Loader2 size={14} className="spin" /> : <Play size={14} fill="currentColor" />}
          {isRunningAll ? 'Running All...' : 'Run All'}
        </button>
        
        <div style={{ flex: 1 }} />
      </div>



      <div className="app-workspace">
        <aside className={`connection-panel ${!showConnectionPanel ? 'collapsed' : ''}`} style={showConnectionPanel ? { width: panelWidth } : undefined}>
          <div className="sidebar-header">
            <h3 className="sidebar-title">Connection Panel</h3>
          </div>
          <div className="sidebar-content" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <ConnectionPanel 
              ref={connectionPanelRef}
              connectionCell={connectionCell}
              updateCell={updateCell}
              isConnected={isConnected}
              setIsConnected={setIsConnected}
              dbName={dbName}
              setDbName={setDbName}
              onConnectionSaved={handleConnectionSaved}
            />
            {isConnected && (
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {schemaLoading && !schemaData ? (
                  <div className="sidebar-loading">
                    <Loader2 size={14} className="spin" />
                    <span>Loading schema...</span>
                  </div>
                ) : schemaData ? (
                  <SchemaView 
                    idx={0} 
                    data={schemaData} 
                    onPreviewTable={handlePreviewTable}
                    onViewDdl={handleGlobalViewDdl}
                    onDropObject={handleDropObject}
                    onRefreshMatView={handleRefreshMatView}
                    showDetails={showDetails}
                  />
                ) : (
                  <div className="sidebar-placeholder" style={{ padding: '16px', color: 'var(--text-muted)', fontSize: 'var(--text-md)', textAlign: 'center' }}>
                    No schema data available.
                  </div>
                )}
              </div>
            )}
            {!isConnected && (
              <div className="sidebar-placeholder" style={{ flex: 1, padding: '16px', color: 'var(--text-muted)', fontSize: 'var(--text-md)', textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                Connect to a database to explore tables, views, and schemas here.
              </div>
            )}
          </div>
          {/* Settings & Panel Toggle Bar */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '6px 12px',
            borderTop: '1px solid var(--border-color)',
            background: 'var(--bg-surface)',
            flexShrink: 0
          }}>
            <button 
              className="btn-action" 
              onClick={() => setIsPanelSettingsOpen(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-xs)', padding: '4px 8px' }}
              title="Panel Settings"
            >
              <Settings size={12} />
              <span>Settings</span>
            </button>
            <button 
              className="btn-action" 
              onClick={() => setShowConnectionPanel(false)}
              style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-xs)', padding: '4px 8px' }}
              title="Hide Connection Panel"
            >
              <PanelLeft size={12} />
              <span>Hide Panel</span>
            </button>
          </div>
          {isConnected && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '8px 12px',
              borderTop: '1px solid var(--border-color)',
              background: 'var(--bg-surface-hover)',
              flexShrink: 0
            }}>
              <button 
                className="btn-action" 
                onClick={() => setIsUploadModalOpen(true)}
                style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-xs)', padding: '5px 10px' }}
                title="Import CSV / Excel / Parquet File"
              >
                <Upload size={12} />
                <span>Import</span>
              </button>
              <button 
                className="btn-action" 
                onClick={() => setShowFullscreenErd(true)}
                style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-xs)', padding: '5px 10px' }}
                title="Show ERD Diagram"
              >
                <GitFork size={12} />
                <span>ERD</span>
              </button>
              <button 
                className="btn-action" 
                onClick={fetchSchema}
                disabled={schemaLoading}
                style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-xs)', padding: '5px 10px' }}
                title="Refresh Database Schema"
              >
                {schemaLoading ? <Loader2 size={12} className="spin" /> : <RefreshCw size={12} />}
                <span>Refresh</span>
              </button>
              <button 
                className="btn-action" 
                onClick={() => connectionPanelRef.current?.openPrivileges()}
                style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-xs)', padding: '5px 10px' }}
                title="View Credentials & Permissions"
              >
                <Shield size={12} />
                <span>Credentials</span>
              </button>
            </div>
          )}
        </aside>

        {/* Resize Handle */}
        {showConnectionPanel && (
          <div
            className="panel-resize-handle"
            onMouseDown={(e) => {
              e.preventDefault();
              panelResizing.current = true;
              const startX = e.clientX;
              const startW = panelWidth;
              const onMove = (ev: MouseEvent) => {
                if (!panelResizing.current) return;
                const newW = Math.max(220, Math.min(600, startW + (ev.clientX - startX)));
                setPanelWidth(newW);
              };
              const onUp = () => {
                panelResizing.current = false;
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
              };
              document.addEventListener('mousemove', onMove);
              document.addEventListener('mouseup', onUp);
              document.body.style.cursor = 'col-resize';
              document.body.style.userSelect = 'none';
            }}
          />
        )}

        <main 
          className={`notebook-main ${ideMode ? 'ide-active' : ''}`}
        >
          {/* Main Content Area */}
          <div className="main-content" style={{ display: ideMode ? 'none' : 'block' }}>
            <Notebook
              cells={cells}
              setCells={setCells}
              updateCell={updateCell}
              isConnected={isConnected}
              saveHistorySnapshot={saveHistorySnapshot}
              onPreviewTable={handlePreviewTable}
              executeCell={executeCell}
              activeCellId={activeCellId}
              setActiveCellId={setActiveCellId}
              savedConnections={savedConnections}
              onShowHistory={(cellId) => {
                setHistoryCellFilter(cellId);
                setIsHistoryOpen(true);
              }}
              onToggleIdeMode={(cellId) => {
                setIdeMode(true);
                setIdeActiveCellId(cellId);
              }}
            />
          </div>

          {/* IDE Mode Content Area */}
          {ideMode && (
            <div className="main-content ide-main-content">
              <IdeView
                cells={cells}
                setCells={setCells}
                updateCell={updateCell}
                isConnected={isConnected}
                saveHistorySnapshot={saveHistorySnapshot}
                executeCell={executeCell}
                ideActiveCellId={ideActiveCellId}
                setIdeActiveCellId={setIdeActiveCellId}
                onClose={() => setIdeMode(false)}
                savedConnections={savedConnections}
                onPreviewTable={handlePreviewTable}
              />
            </div>
          )}
        </main>
      </div>
      
      {!ideMode && (
        <NavigatorPanel 
          cells={cells} 
          activeCellId={activeCellId}
          setActiveCellId={setActiveCellId}
        />
      )}

      {previewTable && (
        <TablePreviewModal
          tableName={previewTable}
          onClose={() => setPreviewTable(null)}
          onFkClick={(schema, table, column, value) => setFkPreview({ schema, table, column, value })}
        />
      )}

      <ProjectSelectorModal
        isOpen={isProjectSelectorOpen}
        onClose={() => setIsProjectSelectorOpen(false)}
        projects={projects}
        onSelectProject={loadProject}
        onCreateNewProject={handleCreateNewProject}
        onDeleteProject={handleDeleteProject}
      />

      <ProjectDiffModal
        isOpen={isDiffModalOpen}
        onClose={() => setIsDiffModalOpen(false)}
        projectId={activeProjectId}
        localCells={cells}
        localName={activeProjectName}
        onApply={handleApplyDiskChanges}
        onReject={handleRejectDiskChanges}
      />

      {isRenameModalOpen && (
        <Modal
          id="rename-project"
          title="Rename Project"
          isOpen={isRenameModalOpen}
          onClose={() => setIsRenameModalOpen(false)}
          size="sm"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px' }}>
            <div className="conn-modal-field" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-muted)' }}>Project Name</label>
              <Input
                type="text"
                value={tempProjectName}
                onChange={(e) => setTempProjectName(e.target.value)}
                placeholder="Enter new project name"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleRenameProject();
                  }
                }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button className="conn-modal-cancel-btn" onClick={() => setIsRenameModalOpen(false)}>
                Cancel
              </button>
              <button className="btn-primary" onClick={handleRenameProject}>
                Rename
              </button>
            </div>
          </div>
        </Modal>
      )}

      {ddlInfo && (
        <DdlModal
          tableName={ddlInfo.tableName}
          tableType={ddlInfo.tableType}
          schemaName={ddlInfo.schemaName}
          ddl={ddlContent}
          error={ddlError}
          isLoading={ddlLoading}
          onClose={() => setDdlInfo(null)}
        />
      )}

      {isWikiOpen && (
        <Modal 
          id="wiki"
          title="PostgreSQL Reference & Functions Wiki"
          isOpen={isWikiOpen}
          onClose={() => setIsWikiOpen(false)}
          size="lg"
        >
          <Wiki onClose={() => setIsWikiOpen(false)} />
        </Modal>
      )}

      {isShortcutsOpen && (
        <Modal 
          id="shortcuts-help"
          title="Keyboard Shortcuts Help"
          isOpen={isShortcutsOpen}
          onClose={() => setIsShortcutsOpen(false)}
          size="md"
        >
          <div className="shortcuts-container">
            <div className="shortcuts-section">
              <div className="shortcuts-section-title">General Shortcuts</div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">New Project</span>
                <span className="shortcuts-keys">
                  {isMac ? (
                    <><kbd>Cmd</kbd> + <kbd>Option</kbd> + <kbd>N</kbd></>
                  ) : (
                    <><kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>N</kbd></>
                  )}
                </span>
              </div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">Open Project Selector</span>
                <span className="shortcuts-keys">
                  {isMac ? (
                    <><kbd>Cmd</kbd> + <kbd>Option</kbd> + <kbd>O</kbd></>
                  ) : (
                    <><kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>O</kbd></>
                  )}
                </span>
              </div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">Save Project</span>
                <span className="shortcuts-keys">
                  {isMac ? (
                    <><kbd>Cmd</kbd> + <kbd>S</kbd></>
                  ) : (
                    <><kbd>Ctrl</kbd> + <kbd>S</kbd></>
                  )}
                </span>
              </div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">Toggle Postgres Wiki</span>
                <span className="shortcuts-keys">
                  {isMac ? (
                    <><kbd>Cmd</kbd> + <kbd>Option</kbd> + <kbd>W</kbd></>
                  ) : (
                    <><kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>W</kbd></>
                  )}
                </span>
              </div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">Toggle Keyboard Shortcuts</span>
                <span className="shortcuts-keys">
                  {isMac ? (
                    <><kbd>?</kbd> or <kbd>Cmd</kbd> + <kbd>Option</kbd> + <kbd>K</kbd></>
                  ) : (
                    <><kbd>?</kbd> or <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>K</kbd></>
                  )}
                </span>
              </div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">Search Notebook</span>
                <span className="shortcuts-keys">
                  {isMac ? (
                    <><kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>F</kbd></>
                  ) : (
                    <><kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>F</kbd></>
                  )}
                </span>
              </div>
            </div>

            <div className="shortcuts-section">
              <div className="shortcuts-section-title">Notebook & Query Actions</div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">Run All Cells</span>
                <span className="shortcuts-keys">
                  {isMac ? (
                    <><kbd>Cmd</kbd> + <kbd>Option</kbd> + <kbd>R</kbd> or <kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>Enter</kbd></>
                  ) : (
                    <><kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Enter</kbd> or <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>R</kbd></>
                  )}
                </span>
              </div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">Run Active SQL Cell</span>
                <span className="shortcuts-keys">
                  {isMac ? (
                    <><kbd>Cmd</kbd> + <kbd>Enter</kbd></>
                  ) : (
                    <><kbd>Ctrl</kbd> + <kbd>Enter</kbd></>
                  )}
                </span>
              </div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">Navigate Between SQL Cells</span>
                <span className="shortcuts-keys">
                  {isMac ? (
                    <><kbd>Cmd</kbd> + <kbd>▲</kbd> / <kbd>▼</kbd></>
                  ) : (
                    <><kbd>Ctrl</kbd> + <kbd>▲</kbd> / <kbd>▼</kbd></>
                  )}
                  {" "}(when not focused)
                </span>
              </div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">Edit Selected SQL Cell</span>
                <span className="shortcuts-keys">
                  <kbd>Enter</kbd> (when cell is active)
                </span>
              </div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">Exit SQL Editor</span>
                <span className="shortcuts-keys">
                  <kbd>Esc</kbd>
                </span>
              </div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">Undo Last Action</span>
                <span className="shortcuts-keys">
                  {isMac ? (
                    <><kbd>Cmd</kbd> + <kbd>Z</kbd></>
                  ) : (
                    <><kbd>Ctrl</kbd> + <kbd>Z</kbd></>
                  )}
                </span>
              </div>
              <div className="shortcuts-row">
                <span className="shortcuts-action">Redo Last Action</span>
                <span className="shortcuts-keys">
                  {isMac ? (
                    <><kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd></>
                  ) : (
                    <><kbd>Ctrl</kbd> + <kbd>Y</kbd></>
                  )}
                </span>
              </div>
            </div>
          </div>
        </Modal>
      )}
      
      {showFullscreenErd && (
        <ErdModal
          tables={schemaData?.tables || []}
          foreignKeys={schemaData?.foreignKeys || []}
          loading={schemaLoading}
          onClose={() => setShowFullscreenErd(false)}
        />
      )}

      {isHistoryOpen && (
        <HistoryModal
          isOpen={isHistoryOpen}
          onClose={() => { setIsHistoryOpen(false); setHistoryCellFilter(null); }}
          history={historyCellFilter ? queryHistory.filter(h => h.cellId === historyCellFilter) : queryHistory}
          onInsertQueryAsCell={handleInsertQueryAsCell}
          onClearHistory={handleClearHistory}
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

      <FileUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onSuccess={(importedTable, importedSchema) => {
          setIsUploadModalOpen(false);
          fetchSchema();
          // Insert a new SQL cell with a SELECT query for the imported table
          saveHistorySnapshot();
          const existingNames = new Set(cellsRef.current.map(c => c.name).filter(Boolean));
          let counter = Math.max(1, cellsRef.current.length + 1);
          let candidate = `table_${counter}`;
          while (existingNames.has(candidate)) {
            counter++;
            candidate = `table_${counter}`;
          }
          const newCell: CellData = {
            id: crypto.randomUUID(),
            type: 'sql',
            content: `SELECT * FROM "${importedSchema}"."${importedTable}" LIMIT 100;`,
            name: candidate
          };
          setCells(prev => [...prev, newCell]);
          toast.success(`Cell created with query for "${importedSchema}"."${importedTable}"`);
        }}
      />

      {/* Panel Settings Modal */}
      <Modal
        id="panel-settings-modal"
        title="Panel Settings"
        isOpen={isPanelSettingsOpen}
        onClose={() => setIsPanelSettingsOpen(false)}
        size="sm"
      >
        <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted)' }}>Schema Display</div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: 'var(--text-sm)', color: 'var(--text-main)', cursor: 'pointer', userSelect: 'none' }}>
            <input 
              type="checkbox" 
              checked={showDetails} 
              onChange={(e) => setShowDetails(e.target.checked)} 
              style={{ cursor: 'pointer', accentColor: 'var(--primary)', width: '16px', height: '16px' }} 
            />
            <div>
              <div style={{ fontWeight: 500 }}>Show sizes &amp; counts</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: '2px' }}>Display table row counts and sizes in the schema tree</div>
            </div>
          </label>
        </div>
      </Modal>

      <SearchBar
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        cells={ideMode ? cells.filter(c => c.id === ideActiveCellId) : cells}
        setActiveCellId={setActiveCellId}
        onQueryChange={setSearchQuery}
        onActiveMatchChange={setActiveSearchMatch}
      />
    </div>
    </SearchProvider>
  );
}

export default App;
