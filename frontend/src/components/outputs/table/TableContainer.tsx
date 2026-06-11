import React, { useState, useEffect, useRef, useLayoutEffect, useMemo, useCallback } from 'react';
import type { ExecuteResult } from '../../../api/client';
import { apiClient } from '../../../api/client';
import { oidToType } from '../../ui-utils';
import type { CellStatus } from '../../../types';
import TableHeader from './TableHeader';
import TableCell from './TableCell';
import SortMenu from './SortMenu';
import ProfilePopup from './ProfilePopup';
import FilterBar from './FilterBar';
import AggregatesBar from './AggregatesBar';
import AutocompleteDropdown from '../../cells/AutocompleteDropdown';
import type { Suggestion } from '../../cells/AutocompleteDropdown';

// Import maps from table-state to maintain selection/filtering across re-renders
import { pinnedColumnsMap, activeFilters } from './table-state';
import { Maximize2 } from 'lucide-react';
import Modal from '../../ui/Modal';
import ExportModal from './ExportModal';

interface TableContainerProps {
  idx: number;
  data: ExecuteResult;
  onSort?: (column: string, direction: string) => void;
  onFilter?: (expr: string) => void;
  onProfile?: (columnName: string, filterExpr?: string) => Promise<Record<string, unknown>>;
  onFkClick?: (schema: string, table: string, column: string, value: string) => void;
  lastStatus?: CellStatus;
  tableName?: string;
  isModal?: boolean;
}

function extractTableFromName(queryText?: string): { schema: string; table: string } | null {
  if (!queryText) return null;
  const clean = queryText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, '').trim();
  const regex = /\bFROM\s+(?:(?:"([^"]+)"|([a-zA-Z0-9_-]+))\.)?(?:"([^"]+)"|([a-zA-Z0-9_-]+))/i;
  const match = clean.match(regex);
  if (!match) return null;
  
  const schema = match[1] || match[2] || 'public';
  const table = match[3] || match[4];
  if (!table) return null;
  
  return { schema, table };
}

function parseQualifiedTableName(fullName: string): { schema: string; table: string } {
  const parts = fullName.split('.');
  if (parts.length === 2) {
    return {
      schema: parts[0].replace(/^["']|["']$/g, '').trim(),
      table: parts[1].replace(/^["']|["']$/g, '').trim()
    };
  }
  return {
    schema: 'public',
    table: fullName.replace(/^["']|["']$/g, '').trim()
  };
}

const TableContainer: React.FC<TableContainerProps> = ({
  idx,
  data,
  onSort,
  onFilter,
  onProfile,
  onFkClick,
  lastStatus,
  tableName,
  isModal = false
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const { rows = [], fields = [], elapsedMs = 0, hasMore = false, currentSort, query } = data;

  const resolvedTableInfo = useMemo(() => {
    if (tableName) {
      return parseQualifiedTableName(tableName);
    }
    return extractTableFromName(query);
  }, [tableName, query]);

  const isPrimaryKey = useCallback((tableID: number, columnID: number, colName: string) => {
    const pks = apiClient.getPrimaryKeys();
    
    // 1. Try matching by OID
    if (tableID && columnID) {
      const found = pks.some((pk) => pk.tableOid === tableID && pk.columnId === columnID);
      if (found) return true;
    }
    
    // 2. Try matching by name
    if (resolvedTableInfo) {
      const { schema, table } = resolvedTableInfo;
      // Exact schema + table match
      let found = pks.some((pk) => 
        pk.tableName === table && 
        pk.tableSchema === schema && 
        pk.columnName === colName
      );
      if (found) return true;
      
      // Fallback matching table name across any schema if schema was public/omitted
      if (schema === 'public') {
        found = pks.some((pk) => 
          pk.tableName === table && 
          pk.columnName === colName
        );
        if (found) return true;
      }
    }
    return false;
  }, [resolvedTableInfo]);

  const getForeignKeyInfo = useCallback((tableID: number, columnID: number, colName: string) => {
    const fks = apiClient.getForeignKeys();
    
    // 1. Try matching by OID
    if (tableID && columnID) {
      const fk = fks.find((fk) => fk.sourceTableOid === tableID && fk.sourceColumnId === columnID);
      if (fk) return fk;
    }
    
    // 2. Try matching by name
    if (resolvedTableInfo) {
      const { schema, table } = resolvedTableInfo;
      // Exact schema + table match
      let fk = fks.find((fk) => 
        fk.sourceTable === table && 
        fk.sourceSchema === schema && 
        fk.sourceColumn === colName
      );
      if (fk) return fk;
      
      // Fallback matching table name across any schema if schema was public/omitted
      if (schema === 'public') {
        fk = fks.find((fk) => 
          fk.sourceTable === table && 
          fk.sourceColumn === colName
        );
        if (fk) return fk;
      }
    }
    return null;
  }, [resolvedTableInfo]);

  const containerRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  // --- 1. Selection & Drag-Select States ---
  const [selectedCells, setSelectedCells] = useState<Set<string>>(new Set());
  const [isDragging, setIsDragging] = useState(false);
  const dragStartCell = useRef<{ row: number; col: string } | null>(null);
  const lastClickedCell = useRef<{ row: number; col: string } | null>(null);
  const baseSelection = useRef<Set<string>>(new Set());
  const currentMousePos = useRef<{ x: number; y: number; metaKey: boolean } | null>(null);

  // --- 1.1. Pagination States ---
  const [currentPage, setCurrentPage] = useState(0);
  const pageSize = 50;

  const [prevRows, setPrevRows] = useState(rows);
  if (rows !== prevRows) {
    setPrevRows(rows);
    setCurrentPage(0);
  }

  const paginatedRows = useMemo(() => {
    return rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  }, [rows, currentPage]);


  // --- 2. Pinning & Sticky Layout States ---
  const [pinnedColumns, setPinnedColumns] = useState<string[]>(
    () => pinnedColumnsMap.get(idx) || []
  );
  const [pinnedOffsets, setPinnedOffsets] = useState<Record<string, number>>({});

  // Sync state & global map for pinning
  const updatePinnedColumns = useCallback((cols: string[]) => {
    setPinnedColumns(cols);
    pinnedColumnsMap.set(idx, cols);
  }, [idx]);

  // --- 3. Sort & Profile Menus States ---
  const [sortMenu, setSortMenu] = useState<{
    colName: string;
    top: number;
    left: number;
  } | null>(null);

  const [profilePopup, setProfilePopup] = useState<{
    colName: string;
    loading: boolean;
    error: string | null;
    data: Record<string, unknown> | null;
    top?: number;
    left?: number;
  } | null>(null);


  // --- 4. Autocomplete Dropdown State ---
  const [acState, setAcState] = useState<{
    show: boolean;
    suggestions: Suggestion[];
    selectedIndex: number;
    coords: { top: number; left: number };
    width: number;
    onSelect: (s: Suggestion) => void;
  }>({
    show: false,
    suggestions: [],
    selectedIndex: 0,
    coords: { top: 0, left: 0 },
    width: 0,
    onSelect: () => {}
  });


  // --- 5. Data & Field Processing ---
  const originalHeaders = useMemo(() => {
    return fields && fields.length > 0
      ? fields.map((f) => f.name)
      : (rows && rows[0] ? Object.keys(rows[0]) : []);
  }, [fields, rows]);

  const dataTypeMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (fields) {
      for (const f of fields) {
        map[f.name] = oidToType(f.dataTypeID || 0);
      }
    }
    return map;
  }, [fields]);

  const fieldInfoMap = useMemo(() => {
    const map: Record<string, { tableID: number; columnID: number }> = {};
    if (fields) {
      for (const f of fields) {
        map[f.name] = { tableID: f.tableID || 0, columnID: f.columnID || 0 };
      }
    }
    return map;
  }, [fields]);

  const pinnedHeaders = useMemo(() => {
    return pinnedColumns.filter((h: string) => originalHeaders.includes(h));
  }, [pinnedColumns, originalHeaders]);

  const unpinnedHeaders = useMemo(() => {
    return originalHeaders.filter((h: string) => !pinnedColumns.includes(h));
  }, [pinnedColumns, originalHeaders]);

  const headers = useMemo(() => {
    return [...pinnedHeaders, ...unpinnedHeaders];
  }, [pinnedHeaders, unpinnedHeaders]);

  // --- 6. Sticky Position Calculator ---
  useLayoutEffect(() => {
    const measureOffsets = () => {
      if (pinnedHeaders.length === 0 || !gridRef.current) {
        setPinnedOffsets({});
        return;
      }
      // Note: thEls[0] is the Select All checkbox header column.
      // Pinning styles apply to the actual data columns starting at thEls[1]
      const thEls = gridRef.current.querySelectorAll('thead th');
      const offsets: Record<string, number> = {};
      let cumulativeLeft = 0;
      for (let i = 0; i < pinnedHeaders.length; i++) {
        const colName = pinnedHeaders[i];
        const thEl = thEls[i + 1] as HTMLElement | undefined;
        if (thEl) {
          offsets[colName] = cumulativeLeft;
          cumulativeLeft += thEl.offsetWidth || 150;
        }
      }
      setPinnedOffsets(offsets);
    };

    measureOffsets();
    window.addEventListener('resize', measureOffsets);
    return () => {
      window.removeEventListener('resize', measureOffsets);
    };
  }, [pinnedHeaders, rows]);

  // --- 7. Selection Helpers & Handlers ---
  const getCellKey = (r: number, c: string) => `${r}:${c}`;

  const clearSelection = useCallback(() => {
    setSelectedCells(new Set());
  }, []);

  const handleCellMouseDown = useCallback(
    (e: React.MouseEvent, row: number, col: string) => {
      if (e.button !== 0) return; // Only trigger selection on left-click
      
      e.preventDefault();
      containerRef.current?.focus({ preventScroll: true });
      currentMousePos.current = { x: e.clientX, y: e.clientY, metaKey: e.metaKey || e.ctrlKey };
      setIsDragging(true);
      const key = getCellKey(row, col);
      const isMetaKey = e.metaKey || e.ctrlKey;
      
      if (e.shiftKey && lastClickedCell.current) {
        dragStartCell.current = lastClickedCell.current;
        const startRow = Math.min(dragStartCell.current.row, row);
        const endRow = Math.max(dragStartCell.current.row, row);
        const startColIdx = Math.min(headers.indexOf(dragStartCell.current.col), headers.indexOf(col));
        const endColIdx = Math.max(headers.indexOf(dragStartCell.current.col), headers.indexOf(col));

        const nextSelection = isMetaKey ? new Set(selectedCells) : new Set<string>();
        for (let r = startRow; r <= endRow; r++) {
          for (let cIdx = startColIdx; cIdx <= endColIdx; cIdx++) {
            const c = headers[cIdx];
            if (c) nextSelection.add(getCellKey(r, c));
          }
        }
        setSelectedCells(nextSelection);
      } else if (isMetaKey) {
        dragStartCell.current = { row, col };
        lastClickedCell.current = { row, col };
        baseSelection.current = new Set(selectedCells);
        
        const nextSelection = new Set(selectedCells);
        if (nextSelection.has(key)) {
          nextSelection.delete(key);
        } else {
          nextSelection.add(key);
        }
        setSelectedCells(nextSelection);
      } else {
        dragStartCell.current = { row, col };
        lastClickedCell.current = { row, col };
        baseSelection.current = new Set();
        
        const nextSelection = new Set<string>();
        nextSelection.add(key);
        setSelectedCells(nextSelection);
      }
    },
    [headers, selectedCells]
  );

  const handleCellMouseEnter = useCallback(
    (e: React.MouseEvent, row: number, col: string) => {
      if (!isDragging || !dragStartCell.current) return;

      const startRow = Math.min(dragStartCell.current.row, row);
      const endRow = Math.max(dragStartCell.current.row, row);
      const startColIdx = Math.min(headers.indexOf(dragStartCell.current.col), headers.indexOf(col));
      const endColIdx = Math.max(headers.indexOf(dragStartCell.current.col), headers.indexOf(col));

      const isMetaKey = e.metaKey || e.ctrlKey;
      const nextSelection = isMetaKey ? new Set(baseSelection.current) : new Set<string>();

      for (let r = startRow; r <= endRow; r++) {
        for (let cIdx = startColIdx; cIdx <= endColIdx; cIdx++) {
          const c = headers[cIdx];
          if (c) nextSelection.add(getCellKey(r, c));
        }
      }
      setSelectedCells(nextSelection);
    },
    [isDragging, headers]
  );

  useEffect(() => {
    const handleMouseUp = () => {
      setIsDragging(false);
      currentMousePos.current = null;
    };
    window.addEventListener('mouseup', handleMouseUp);

    let animationFrameId: number;
    let lastScrollTime = 0;

    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      currentMousePos.current = { x: e.clientX, y: e.clientY, metaKey: e.metaKey || e.ctrlKey };
    };

    const checkAutoScroll = (time: number) => {
      if (!isDragging || !gridRef.current || !currentMousePos.current) return;
      
      if (!lastScrollTime) lastScrollTime = time;
      const dt = time - lastScrollTime;
      lastScrollTime = time;

      const { x: clientX, y: clientY, metaKey } = currentMousePos.current;
      const rect = gridRef.current.getBoundingClientRect();
      const scrollSpeed = 0.8; // px per ms
      const scrollAmount = scrollSpeed * dt;
      const threshold = 50;

      let dx = 0;
      let dy = 0;

      if (clientY < rect.top + threshold) {
        dy = -scrollAmount * Math.max(1, (rect.top + threshold - clientY) / threshold);
      } else if (clientY > rect.bottom - threshold) {
        dy = scrollAmount * Math.max(1, (clientY - (rect.bottom - threshold)) / threshold);
      }

      if (clientX < rect.left + threshold) {
        dx = -scrollAmount * Math.max(1, (rect.left + threshold - clientX) / threshold);
      } else if (clientX > rect.right - threshold) {
        dx = scrollAmount * Math.max(1, (clientX - (rect.right - threshold)) / threshold);
      }

      if (dx !== 0 || dy !== 0) {
        gridRef.current.scrollBy(dx, dy);
        
        // Auto-select cell under cursor when scrolling
        const el = document.elementFromPoint(clientX, clientY);
        const td = el?.closest('td[data-row][data-col]');
        if (td && dragStartCell.current) {
          const rowStr = td.getAttribute('data-row');
          const col = td.getAttribute('data-col');
          if (rowStr && col) {
            const row = parseInt(rowStr, 10);
            
            const startRow = Math.min(dragStartCell.current.row, row);
            const endRow = Math.max(dragStartCell.current.row, row);
            const startColIdx = Math.min(headers.indexOf(dragStartCell.current.col), headers.indexOf(col));
            const endColIdx = Math.max(headers.indexOf(dragStartCell.current.col), headers.indexOf(col));

            const nextSelection = new Set<string>();
            if (metaKey && baseSelection.current && baseSelection.current.size > 0) {
              baseSelection.current.forEach(k => nextSelection.add(k));
            }

            for (let r = startRow; r <= endRow; r++) {
              for (let cIdx = startColIdx; cIdx <= endColIdx; cIdx++) {
                const c = headers[cIdx];
                if (c) nextSelection.add(`${r}:${c}`);
              }
            }
            setSelectedCells(nextSelection);
          }
        }
      }
      
      animationFrameId = requestAnimationFrame(checkAutoScroll);
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      lastScrollTime = performance.now();
      animationFrameId = requestAnimationFrame(checkAutoScroll);
    }

    return () => {
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(animationFrameId);
    };
  }, [isDragging, headers]);

  const handleSelectAll = useCallback(() => {
    const totalCells = rows.length * headers.length;
    if (selectedCells.size === totalCells) {
      clearSelection();
    } else {
      const nextSelection = new Set<string>();
      for (let r = 0; r < rows.length; r++) {
        for (const h of headers) {
          nextSelection.add(getCellKey(r, h));
        }
      }
      setSelectedCells(nextSelection);
    }
  }, [rows.length, headers, selectedCells.size, clearSelection]);

  // Click outside to clear selections and close popups
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        !target.closest('.sqlnb-filter-autocomplete')
      ) {
        clearSelection();
      }
    };
    document.addEventListener('click', handleDocumentClick);
    return () => {
      document.removeEventListener('click', handleDocumentClick);
    };
  }, [clearSelection]);

  const handleKeyDown = useCallback(
    async (e: React.KeyboardEvent<HTMLDivElement>) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'c') {
        if (selectedCells.size === 0) return;
        e.preventDefault();
        e.stopPropagation();

        // 1. Determine bounding box of selection
        let minRow = Infinity;
        let maxRow = -Infinity;
        const selectedColIndices = new Set<number>();

        selectedCells.forEach((key) => {
          const colonIdx = key.indexOf(':');
          const r = parseInt(key.slice(0, colonIdx), 10);
          const c = key.slice(colonIdx + 1);
          const cIdx = headers.indexOf(c);

          if (r < minRow) minRow = r;
          if (r > maxRow) maxRow = r;
          if (cIdx !== -1) selectedColIndices.add(cIdx);
        });

        if (minRow === Infinity || selectedColIndices.size === 0) return;

        const minCol = Math.min(...Array.from(selectedColIndices));
        const maxCol = Math.max(...Array.from(selectedColIndices));

        // 2. Build TSV text
        const lines: string[] = [];
        for (let r = minRow; r <= maxRow; r++) {
          const rowData = rows[r];
          if (!rowData) continue;

          const rowVals: string[] = [];
          let hasSelectionInRow = false;
          
          for (let c = minCol; c <= maxCol; c++) {
            const colName = headers[c];
            const cellKey = `${r}:${colName}`;
            if (selectedCells.has(cellKey)) {
              hasSelectionInRow = true;
              let val = rowData[colName];
              if (val === null || val === undefined) val = '';
              
              let strVal = String(val);
              // Basic TSV escaping: quote if contains tab, newline or quotes
              if (/[\\t\\n\\r"]/.test(strVal)) {
                strVal = '"' + strVal.replace(/"/g, '""') + '"';
              }
              rowVals.push(strVal);
            } else {
              rowVals.push('');
            }
          }
          if (hasSelectionInRow) {
             lines.push(rowVals.join('\t'));
          }
        }

        const tsv = lines.join('\n');
        
        try {
          await navigator.clipboard.writeText(tsv);
        } catch (err) {
          console.error('Failed to copy to clipboard', err);
        }
      }
    },
    [selectedCells, headers, rows]
  );

  // --- 8. Pinning Toggle Action ---
  const handlePinClick = useCallback((col: string) => {
    const currentPinned = [...pinnedColumns];
    const pinIdx = currentPinned.indexOf(col);
    if (pinIdx >= 0) {
      currentPinned.splice(pinIdx, 1);
    } else {
      currentPinned.push(col);
    }
    updatePinnedColumns(currentPinned);
  }, [pinnedColumns, updatePinnedColumns]);

  // --- 9. Popups Position Calculators ---
  const handleSortToggleClick = useCallback((e: React.MouseEvent, col: string) => {
    e.stopPropagation();
    if (sortMenu && sortMenu.colName === col) {
      setSortMenu(null);
      return;
    }
    
    setProfilePopup(null);
    const rect = e.currentTarget.getBoundingClientRect();
    const top = rect.bottom + 4;
    const menuWidth = 160;
    const left = rect.left + menuWidth > window.innerWidth
      ? rect.right - menuWidth
      : rect.left;

    setSortMenu({ colName: col, top, left });
  }, [sortMenu]);

  const handleProfileClick = useCallback(async (e: React.MouseEvent, col: string) => {
    e.stopPropagation();
    if (profilePopup && profilePopup.colName === col) {
      setProfilePopup(null);
      return;
    }

    setSortMenu(null);

    const rect = e.currentTarget.getBoundingClientRect();
    const top = rect.bottom + 6;
    const popupWidth = 280;
    const left = rect.left + popupWidth > window.innerWidth
      ? rect.right - popupWidth
      : rect.left;

    // Open immediately in loading state
    setProfilePopup({
      colName: col,
      loading: true,
      error: null,
      data: null,
      top,
      left
    });

    if (onProfile) {
      try {
        const stats = await onProfile(col, activeFilters.get(idx) || undefined);
        setProfilePopup({
          colName: col,
          loading: false,
          error: null,
          data: stats,
          top,
          left
        });
      } catch (err: unknown) {
        setProfilePopup({
          colName: col,
          loading: false,
          error: err instanceof Error ? err.message : String(err),
          data: null,
          top,
          left
        });
      }
    } else {
      setProfilePopup({
        colName: col,
        loading: false,
        error: null,
        data: null,
        top,
        left
      });
    }
  }, [profilePopup, onProfile, idx]);

  // --- 10. Data Exports Action ---
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const handleExport = useCallback(() => {
    setIsExportModalOpen(true);
  }, []);

  return (
    <div
      ref={containerRef}
      id={`sqlnb-advanced-table-${idx}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      style={{
        fontFamily: 'var(--font-sans)',
        color: 'var(--text-main)',
        outline: 'none',
        position: 'relative',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0
      }}
    >
      <div className="sqlnb-data-wrapper sqlnb-border-all" style={{ border: '1px solid var(--border-color)', borderRadius: '0 0 var(--border-radius-md) var(--border-radius-md)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        {/* Table Toolbar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          padding: '6px 12px',
          background: 'var(--bg-surface-hover)',
          borderBottom: '1px solid var(--border-color)',
        }}>
          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-main)', textTransform: 'uppercase', letterSpacing: '0.5px', marginRight: 'auto', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--text-muted)' }}>
              <path d="M3 3h18v18H3z"/>
              <path d="M21 9H3M21 15H3M12 3v18"/>
            </svg>
            Data Grid
          </span>
          {!isModal && (
            <button
              className="btn-action"
              onClick={() => setIsExpanded(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 8px',
                fontSize: 'var(--text-xs)',
                fontWeight: 500,
                color: 'var(--text-muted)',
                cursor: 'pointer'
              }}
              title="Expand Output to Fullscreen Modal"
            >
              <Maximize2 size={12} />
              <span>Expand</span>
            </button>
          )}
        </div>
        <div ref={gridRef} className="sqlnb-table-container" style={{ flex: 1, minHeight: 0, overflow: 'auto', background: 'var(--bg-surface)', overscrollBehavior: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', whiteSpace: 'nowrap' }}>
            <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-surface)', boxShadow: '0 1px 0 var(--border-color)', zIndex: 4 }}>
              <tr>
                <th
                  className="sqlnb-select-all-th"
                  style={{
                    padding: '6px 8px',
                    borderBottom: '2px solid var(--border-color)',
                    borderRight: '1px solid var(--border-color)',
                    textAlign: 'center',
                    width: '48px',
                    minWidth: '48px',
                    maxWidth: '48px',
                    boxSizing: 'border-box',
                    overflow: 'hidden'
                  }}
                  title="Select All"
                >
                  <span
                    className={`sqlnb-select-all ${selectedCells.size === rows.length * headers.length ? 'sqlnb-all-selected' : ''}`}
                    onClick={handleSelectAll}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                      <path d="M9 12l2 2 4-4" />
                    </svg>
                  </span>
                </th>
                
                {headers.map((h) => {
                  const fi = fieldInfoMap[h];
                  const hasFi = !!fi;
                  const isPk = hasFi && isPrimaryKey(fi.tableID, fi.columnID, h);
                  const fk = hasFi ? getForeignKeyInfo(fi.tableID, fi.columnID, h) : null;

                  return (
                    <TableHeader
                      key={h}
                      colName={h}
                      dataType={dataTypeMap[h] || ''}
                      isPinned={pinnedHeaders.includes(h)}
                      leftOffset={pinnedOffsets[h]}
                      isPrimaryKey={isPk}
                      isForeignKey={!!fk}
                      fkInfo={fk}
                      sortDirection={currentSort && currentSort.column === h ? currentSort.direction : null}
                      onPinClick={handlePinClick}
                      onSortToggleClick={handleSortToggleClick}
                      onProfileClick={handleProfileClick}
                    />
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {paginatedRows.map((row, relativeIdx) => {
                const i = currentPage * pageSize + relativeIdx;
                const bg = i % 2 === 0 ? 'var(--bg-surface)' : 'var(--bg-surface-hover)';
                return (
                  <tr key={i}>
                    <td
                      className="sqlnb-rownum"
                      style={{
                        padding: '4px 8px',
                        borderBottom: '1px solid var(--border-color)',
                        borderRight: '1px solid var(--border-color)',
                        background: bg,
                        color: 'var(--text-subtle)',
                        fontSize: 'var(--text-xs)',
                        textAlign: 'right',
                        userSelect: 'none',
                        width: '48px',
                        minWidth: '48px',
                        maxWidth: '48px',
                        boxSizing: 'border-box',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {i + 1}
                    </td>
                    
                    {headers.map((h) => {
                      const fi = fieldInfoMap[h];
                      const fk = fi ? getForeignKeyInfo(fi.tableID, fi.columnID, h) : null;
                      const cellKey = getCellKey(i, h);

                      return (
                        <TableCell
                          key={h}
                          rowIdx={i}
                          colName={h}
                          value={row[h]}
                          isPinned={pinnedHeaders.includes(h)}
                          leftOffset={pinnedOffsets[h]}
                          isSelected={selectedCells.has(cellKey)}
                          bg={bg}
                          fkInfo={fk}
                          onMouseDown={handleCellMouseDown}
                          onMouseEnter={handleCellMouseEnter}
                          onFkClick={onFkClick}
                        />
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {rows.length > pageSize && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '6px 12px',
            background: 'var(--bg-surface)',
            borderBottom: '1px solid var(--border-color)',
            fontSize: 'var(--text-sm)',
            color: 'var(--text-muted)',
            userSelect: 'none'
          }}>
            <button
              onClick={() => setCurrentPage(0)}
              disabled={currentPage === 0}
              className="btn-action"
              style={{ padding: '3px 8px', fontSize: 'var(--text-xs)' }}
              title="First Page"
            >
              « First
            </button>
            <button
              onClick={() => setCurrentPage(prev => Math.max(0, prev - 1))}
              disabled={currentPage === 0}
              className="btn-action"
              style={{ padding: '3px 8px', fontSize: 'var(--text-xs)' }}
              title="Previous Page"
            >
              ‹ Prev
            </button>
            <span style={{ margin: '0 8px' }}>
              Page <strong>{currentPage + 1}</strong> of <strong>{Math.ceil(rows.length / pageSize)}</strong>
            </span>
            <button
              onClick={() => setCurrentPage(prev => Math.min(Math.ceil(rows.length / pageSize) - 1, prev + 1))}
              disabled={currentPage >= Math.ceil(rows.length / pageSize) - 1}
              className="btn-action"
              style={{ padding: '3px 8px', fontSize: 'var(--text-xs)' }}
              title="Next Page"
            >
              Next ›
            </button>
            <button
              onClick={() => setCurrentPage(Math.ceil(rows.length / pageSize) - 1)}
              disabled={currentPage >= Math.ceil(rows.length / pageSize) - 1}
              className="btn-action"
              style={{ padding: '3px 8px', fontSize: 'var(--text-xs)' }}
              title="Last Page"
            >
              Last »
            </button>
          </div>
        )}

        
        {/* Filtering input bar */}
        <FilterBar
          idx={idx}
          columns={originalHeaders}
          activeFilter={activeFilters.get(idx) || ''}
          onFilter={(expr) => {
            if (expr) {
              activeFilters.set(idx, expr);
            } else {
              activeFilters.delete(idx);
            }
            if (onFilter) onFilter(expr);
          }}
          setAcState={setAcState}
        />

        {/* Aggregates bar */}
        <AggregatesBar
          idx={idx}
          rows={rows}
          columns={headers}
          elapsedMs={elapsedMs}
          hasMore={hasMore}
          totalRowCount={data.totalRowCount}
          selectedCells={selectedCells}
          onExport={handleExport}
          lastStatus={lastStatus}
        />
      </div>

      {/* Popovers & Dropdowns */}
      {sortMenu && (
        <SortMenu
          colName={sortMenu.colName}
          sortDirection={currentSort && currentSort.column === sortMenu.colName ? currentSort.direction : null}
          top={sortMenu.top}
          left={sortMenu.left}
          onSortSelect={(col, dir) => {
            activeFilters.delete(idx);
            if (onSort) onSort(col, dir);
          }}
          onClose={() => setSortMenu(null)}
        />
      )}



      {acState.show && (
        <AutocompleteDropdown
          suggestions={acState.suggestions}
          selectedIndex={acState.selectedIndex}
          top={acState.coords.top}
          left={acState.coords.left}
          width={acState.width}
          position="fixed"
          onSelect={acState.onSelect}
        />
      )}

      {profilePopup && (
        <ProfilePopup
          colName={profilePopup.colName}
          profileData={profilePopup.data}
          loading={profilePopup.loading}
          error={profilePopup.error}
          onClose={() => setProfilePopup(null)}
          top={profilePopup.top}
          left={profilePopup.left}
          position="fixed"
        />
      )}

      {isExpanded && (
        <Modal
          id={`expanded-table-${idx}`}
          title={
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>Expanded SQL Output</span>
              {resolvedTableInfo && (
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 500, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', background: 'var(--bg-surface-inset)', padding: '2px 8px', borderRadius: 'var(--border-radius-sm)', border: '1px solid var(--border-color)' }}>
                  {resolvedTableInfo.schema}.{resolvedTableInfo.table}
                </span>
              )}
            </div>
          }
          isOpen={isExpanded}
          onClose={() => setIsExpanded(false)}
          size="xl"
        >
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column', width: '100%' }}>
            <TableContainer
              idx={idx}
              data={data}
              onSort={onSort}
              onFilter={onFilter}
              onProfile={onProfile}
              onFkClick={onFkClick}
              lastStatus={lastStatus}
              tableName={tableName}
              isModal={true}
            />
          </div>
        </Modal>
      )}

      {isExportModalOpen && (
        <ExportModal
          id={`export-modal-${idx}`}
          isOpen={isExportModalOpen}
          onClose={() => setIsExportModalOpen(false)}
          query={query || ''}
          currentSort={currentSort}
          activeFilter={activeFilters.get(idx) || undefined}
          defaultFilename={tableName ? tableName.replace(/^["']|["']$/g, '').trim() : `export_${idx}`}
        />
      )}
    </div>
  );
};

export default React.memo(TableContainer);
