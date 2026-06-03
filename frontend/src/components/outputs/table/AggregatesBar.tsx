import React, { useState, useEffect, useRef } from 'react';
import { formatElapsed, formatNumber } from '../../ui-utils';
import type { CellStatus } from '../../../types';
import { Download, ChevronDown, FileText, FileSpreadsheet } from 'lucide-react';

interface AggregatesBarProps {
  idx: number;
  rows: Record<string, unknown>[];
  columns: string[];
  elapsedMs: number;
  hasMore: boolean;
  totalRowCount?: number;
  selectedCells: Set<string>;
  onExport: (format: 'excel' | 'csv') => void;
  lastStatus?: CellStatus;
}

const AggregatesBar: React.FC<AggregatesBarProps> = ({
  idx,
  rows,
  columns,
  elapsedMs,
  hasMore,
  totalRowCount,
  selectedCells,
  onExport,
  lastStatus
}) => {
  const rowCount = rows.length;
  const elapsed = formatElapsed(elapsedMs);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const menuRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (menuRef.current && !menuRef.current.contains(target)) {
        setShowExportMenu(false);
      }
    };
    if (showExportMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [showExportMenu]);

  const statusToRender: CellStatus = lastStatus || {
    type: 'success',
    text: elapsed
  };

  let summaryMsg: string;
  if (hasMore && totalRowCount != null) {
    summaryMsg = `${rowCount.toLocaleString()} / ${totalRowCount.toLocaleString()}`;
  } else if (hasMore) {
    summaryMsg = `${rowCount.toLocaleString()}+ (truncated)`;
  } else {
    summaryMsg = `${rowCount.toLocaleString()}`;
  }

  // Calculate aggregates if there is a selection
  const hasSelection = selectedCells.size > 0;
  let aggregatesContent = null;

  if (hasSelection) {
    const numericValues: number[] = [];
    selectedCells.forEach((key) => {
      const sepIdx = key.indexOf(':');
      const rowStr = key.substring(0, sepIdx);
      const col = key.substring(sepIdx + 1);
      const rowIdx = parseInt(rowStr);
      
      if (!isNaN(rowIdx) && rows[rowIdx]) {
        const val = rows[rowIdx][col];
        if (val !== null && val !== undefined && val !== '') {
          const trimmed = String(val).trim();
          if (trimmed !== '' && !isNaN(Number(trimmed)) && isFinite(Number(trimmed))) {
            numericValues.push(Number(trimmed));
          }
        }
      }
    });

    if (numericValues.length === 0) {
      aggregatesContent = (
        <span style={{ color: 'var(--text-subtle)' }}>
          Selected {selectedCells.size} cell{selectedCells.size > 1 ? 's' : ''} — no numeric values
        </span>
      );
    } else {
      const count = numericValues.length;
      const sum = numericValues.reduce((a, b) => a + b, 0);
      const avg = sum / count;
      const min = Math.min(...numericValues);
      const max = Math.max(...numericValues);
      const fmt = (v: number) => formatNumber(Number.isInteger(v) ? v.toString() : v.toFixed(2));

      aggregatesContent = (
        <>
          <span className="sqlnb-agg-item">
            <span className="sqlnb-agg-label">Count:</span> <span className="sqlnb-agg-value">{count}</span>
          </span>
          <span className="sqlnb-agg-item">
            <span className="sqlnb-agg-label">Sum:</span> <span className="sqlnb-agg-value">{fmt(sum)}</span>
          </span>
          <span className="sqlnb-agg-item">
            <span className="sqlnb-agg-label">Avg:</span> <span className="sqlnb-agg-value">{fmt(avg)}</span>
          </span>
          <span className="sqlnb-agg-item">
            <span className="sqlnb-agg-label">Min:</span> <span className="sqlnb-agg-value">{fmt(min)}</span>
          </span>
          <span className="sqlnb-agg-item">
            <span className="sqlnb-agg-label">Max:</span> <span className="sqlnb-agg-value">{fmt(max)}</span>
          </span>
        </>
      );
    }
  }

  return (
    <div className="sqlnb-agg-bar" style={{ display: 'flex', overflow: 'visible' }}>
      {!hasSelection ? (
        <>
          <span className="sqlnb-agg-item">
            <span className="sqlnb-agg-label">Rows:</span> <span className="sqlnb-agg-value">{summaryMsg}</span>
          </span>
          <span className="sqlnb-agg-item">
            <span className="sqlnb-agg-label">Columns:</span> <span className="sqlnb-agg-value">{columns.length}</span>
          </span>
          {statusToRender && (
            <span className="sql-status-indicator" style={{ margin: 0 }}>
              <span className={`sql-status-dot dot-${statusToRender.type}`}></span>
              <span className="sql-status-text">{statusToRender.text}</span>
            </span>
          )}
          <span ref={menuRef} style={{ display: 'flex', marginLeft: 'auto', position: 'relative', overflow: 'visible' }}>
            <button
              id={`sqlnb-export-btn-${idx}`}
              className="sqlnb-export-btn"
              onClick={() => setShowExportMenu(prev => !prev)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 10px', height: '24px', cursor: 'pointer' }}
            >
              <Download size={12} />
              <span>Export</span>
              <ChevronDown size={10} />
            </button>
            {showExportMenu && (
              <div
                className="sqlnb-export-dropdown"
                style={{
                  position: 'absolute',
                  bottom: '100%',
                  right: 0,
                  marginBottom: '6px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  boxShadow: 'var(--shadow-md)',
                  zIndex: 9999,
                  display: 'flex',
                  flexDirection: 'column',
                  padding: '4px 0',
                  minWidth: '145px'
                }}
              >
                <button
                  onClick={() => {
                    onExport('csv');
                    setShowExportMenu(false);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: '6px 12px',
                    textAlign: 'left',
                    fontSize: '11px',
                    color: 'var(--text-main)',
                    cursor: 'pointer',
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    transition: 'background 0.1s'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-surface-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
                >
                  <FileText size={12} style={{ color: 'var(--text-muted)' }} />
                  <span>Export to CSV</span>
                </button>
                <button
                  onClick={() => {
                    onExport('excel');
                    setShowExportMenu(false);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: '6px 12px',
                    textAlign: 'left',
                    fontSize: '11px',
                    color: 'var(--text-main)',
                    cursor: 'pointer',
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    transition: 'background 0.1s'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-surface-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
                >
                  <FileSpreadsheet size={12} style={{ color: 'var(--text-muted)' }} />
                  <span>Export to Excel</span>
                </button>
              </div>
            )}
          </span>
        </>
      ) : (
        aggregatesContent
      )}
    </div>
  );
};

export default AggregatesBar;
