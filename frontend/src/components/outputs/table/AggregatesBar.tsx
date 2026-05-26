import React from 'react';
import { formatElapsed, formatNumber } from '../../ui-utils';
import type { CellStatus } from '../../../types';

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

const EXCEL_ICON = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
  </svg>
);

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
    <div className="sqlnb-agg-bar" style={{ display: 'flex' }}>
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
          <span style={{ display: 'flex', gap: '6px', marginLeft: 'auto' }}>
            <button
              className="sqlnb-export-btn"
              data-export-type="excel"
              data-export-idx={idx}
              title="Export"
              style={{ padding: '4px 6px' }}
              onClick={() => onExport('excel')}
            >
              {EXCEL_ICON}
            </button>
          </span>
        </>
      ) : (
        aggregatesContent
      )}
    </div>
  );
};

export default AggregatesBar;
