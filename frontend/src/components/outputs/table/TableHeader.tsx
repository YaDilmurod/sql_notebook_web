import React from 'react';


const PIN_ICON = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign: 'text-bottom' }}>
    <path d="M12 17v5" />
    <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.68V6a3 3 0 0 0-6 0v4.76Z" />
  </svg>
);

const PINNED_ICON = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign: 'text-bottom' }}>
    <path d="M12 17v5" />
    <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.68V6a3 3 0 0 0-6 0v4.76Z" />
  </svg>
);

const SORT_ICON_COLOR = (sorted: boolean) => (sorted ? 'var(--primary)' : 'currentColor');

interface TableHeaderProps {
  colName: string;
  dataType: string;
  isPinned: boolean;
  leftOffset?: number;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  fkInfo: { targetTable: string; targetColumn: string; targetSchema: string } | null;
  sortDirection: 'ASC' | 'DESC' | null;
  onPinClick: (col: string) => void;
  onSortToggleClick: (e: React.MouseEvent, col: string) => void;
  onProfileClick: (e: React.MouseEvent, col: string) => void;
}

const TableHeader: React.FC<TableHeaderProps> = ({
  colName,
  dataType,
  isPinned,
  leftOffset,
  isPrimaryKey,
  isForeignKey,
  fkInfo,
  sortDirection,
  onPinClick,
  onSortToggleClick,
  onProfileClick
}) => {
  const pinTitle = isPinned ? 'Unpin column' : 'Pin column';
  
  const stickyStyle: React.CSSProperties = isPinned
    ? {
        position: 'sticky',
        zIndex: 3,
        background: 'var(--bg-surface)',
        boxShadow: '2px 0 4px color-mix(in srgb, var(--bg-app) 6%, transparent)',
        left: leftOffset !== undefined ? `${leftOffset}px` : undefined,
      }
    : {};

  let sortIndicator = null;
  if (sortDirection === 'ASC') {
    sortIndicator = <span style={{ fontSize: 'var(--text-xs)', marginLeft: '2px' }}>▲</span>;
  } else if (sortDirection === 'DESC') {
    sortIndicator = <span style={{ fontSize: 'var(--text-xs)', marginLeft: '2px' }}>▼</span>;
  }

  const isSorted = sortDirection !== null;

  return (
    <th
      data-col={colName}
      draggable={true}
      onDragStart={(e) => {
        const escapedCol = colName.includes(' ') || /[^a-zA-Z0-9_]/.test(colName) ? `"${colName}"` : colName;
        e.dataTransfer.setData('text/plain', escapedCol);
      }}
      style={{
        padding: '6px 12px',
        textAlign: 'left',
        fontWeight: 600,
        borderBottom: '2px solid var(--border-color)',
        borderRight: '1px solid var(--border-color)',
        position: 'relative',
        cursor: 'grab',
        ...stickyStyle
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        {/* Pin toggle */}
        <span
          className="sqlnb-pin"
          title={pinTitle}
          style={{ cursor: 'pointer', fontSize: 'var(--text-xs)', opacity: 0.4, transition: 'opacity .15s' }}
          onClick={() => onPinClick(colName)}
        >
          {isPinned ? PINNED_ICON : PIN_ICON}
        </span>

        {/* Column name & sort indicator */}
        <span>
          {colName}
          {sortIndicator}
        </span>

        {/* Primary Key badge */}
        {isPrimaryKey && (
          <span className="sqlnb-badge-pk" title="Primary Key">
            PK
          </span>
        )}

        {/* Foreign Key badge */}
        {isForeignKey && fkInfo && (
          <span className="sqlnb-badge-fk" title={`FK → ${fkInfo.targetTable}.${fkInfo.targetColumn}`}>
            FK
          </span>
        )}

        {/* Sort button */}
        <span
          className="sqlnb-sort-btn"
          title="Sort options"
          style={{ cursor: 'pointer', opacity: 0.3, transition: 'opacity .15s', marginLeft: 'auto', flexShrink: 0 }}
          onClick={(e) => onSortToggleClick(e, colName)}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={SORT_ICON_COLOR(isSorted)} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m7 15 5 5 5-5" />
            <path d="m7 9 5-5 5 5" />
          </svg>
        </span>

        {/* Column Profiling button wrapper */}
        <span
          className="sqlnb-profile-wrapper"
          style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', marginLeft: '4px', flexShrink: 0 }}
        >
          <span
            className="sqlnb-profile-btn"
            title="Profile Column"
            style={{ cursor: 'pointer', opacity: 0.3, transition: 'opacity .15s' }}
            onClick={(e) => onProfileClick(e, colName)}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 16v-4" />
              <path d="M12 8h.01" />
            </svg>
          </span>

        </span>
      </div>
      <div style={{ color: 'var(--text-subtle)', fontSize: 'var(--text-xs)', fontWeight: 400, marginTop: '2px' }}>
        {dataType}
      </div>
    </th>
  );
};

export default React.memo(TableHeader);
