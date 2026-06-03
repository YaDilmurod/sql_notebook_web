import React, { useState } from 'react';
import { formatNumber } from '../../ui-utils';

const FK_LINK_ICON = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </svg>
);

const COPY_ICON = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const CHECK_ICON = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

interface TableCellProps {
  rowIdx: number;
  colName: string;
  value: unknown;
  isPinned: boolean;
  leftOffset?: number;
  isSelected: boolean;
  bg: string;
  fkInfo: { targetSchema: string; targetTable: string; targetColumn: string } | null;
  onMouseDown: (e: React.MouseEvent, row: number, col: string) => void;
  onMouseEnter: (e: React.MouseEvent, row: number, col: string) => void;
  onFkClick?: (schema: string, table: string, column: string, value: string) => void;
}

const TableCell: React.FC<TableCellProps> = ({
  rowIdx,
  colName,
  value,
  isPinned,
  leftOffset,
  isSelected,
  bg,
  fkInfo,
  onMouseDown,
  onMouseEnter,
  onFkClick
}) => {
  const [copied, setCopied] = useState(false);

  const rawVal = value === null || value === undefined 
    ? '' 
    : (typeof value === 'object' ? JSON.stringify(value) : String(value));

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    navigator.clipboard.writeText(rawVal).then(() => {
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 800);
    });
  };

  const handleFkClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (fkInfo && onFkClick) {
      onFkClick(fkInfo.targetSchema, fkInfo.targetTable, fkInfo.targetColumn, rawVal);
    }
  };

  // Sticky pinned column styles
  const stickyStyle: React.CSSProperties = isPinned
    ? {
        position: 'sticky',
        zIndex: 1,
        boxShadow: '2px 0 4px color-mix(in srgb, var(--bg-app) 6%, transparent)',
        left: leftOffset !== undefined ? `${leftOffset}px` : undefined,
      }
    : {};

  if (value === null || value === undefined) {
    return (
      <td
        className={`sqlnb-cell ${isSelected ? 'sqlnb-cell-selected' : ''}`}
        data-row={rowIdx}
        data-col={colName}
        data-val=""
        style={{
          padding: '4px 12px',
          borderBottom: '1px solid var(--border-color)',
          borderRight: '1px solid var(--border-color)',
          color: 'var(--text-subtle)',
          fontStyle: 'italic',
          background: bg,
          ...stickyStyle
        }}
        onMouseDown={(e) => onMouseDown(e, rowIdx, colName)}
        onMouseEnter={(e) => onMouseEnter(e, rowIdx, colName)}
      >
        NULL
      </td>
    );
  }

  const formatted = formatNumber(rawVal);
  const display = formatted.length > 120 ? formatted.slice(0, 120) + '…' : formatted;

  return (
    <td
      className={`sqlnb-cell ${fkInfo ? 'sqlnb-fk-cell' : ''} ${isSelected ? 'sqlnb-cell-selected' : ''}`}
      data-row={rowIdx}
      data-col={colName}
      data-val={rawVal}
      style={{
        padding: '4px 12px',
        borderBottom: '1px solid var(--border-color)',
        borderRight: '1px solid var(--border-color)',
        fontFamily: 'var(--font-mono)',
        fontSize: 'var(--text-md)',
        background: bg,
        color: 'var(--text-main)',
        position: 'relative',
        ...stickyStyle
      }}
      title={rawVal}
      onMouseDown={(e) => onMouseDown(e, rowIdx, colName)}
      onMouseEnter={(e) => onMouseEnter(e, rowIdx, colName)}
    >
      {display}
      
      {/* Copy to clipboard link */}
      <span
        className={`sqlnb-copy-cell-link ${copied ? 'sqlnb-copy-done' : ''}`}
        title="Copy to clipboard"
        onClick={handleCopy}
      >
        {copied ? CHECK_ICON : COPY_ICON}
      </span>

      {/* FK traversal link */}
      {fkInfo && (
        <span
          className="sqlnb-fk-cell-link"
          title={`Open ${fkInfo.targetTable} → ${fkInfo.targetColumn}`}
          onClick={handleFkClick}
        >
          {FK_LINK_ICON}
        </span>
      )}
    </td>
  );
};

export default React.memo(TableCell);
