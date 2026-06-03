import React, { useEffect, useRef } from 'react';

interface SortMenuProps {
  colName: string;
  sortDirection: 'ASC' | 'DESC' | null;
  top: number;
  left: number;
  onSortSelect: (col: string, dir: string) => void;
  onClose: () => void;
}

const SortMenu: React.FC<SortMenuProps> = ({
  colName,
  sortDirection,
  top,
  left,
  onSortSelect,
  onClose
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  const isAsc = sortDirection === 'ASC';
  const isDesc = sortDirection === 'DESC';
  const isSorted = isAsc || isDesc;

  useEffect(() => {
    // Click outside listener to close the menu
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className="sqlnb-sort-menu"
      style={{
        position: 'fixed',
        zIndex: 99999,
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-color)',
        boxShadow: 'var(--shadow-md)',
        borderRadius: 'var(--border-radius-sm)',
        minWidth: '160px',
        padding: '6px 0',
        top: `${top}px`,
        left: `${left}px`,
        display: 'block'
      }}
    >
      <div
        className={`sqlnb-sort-item ${isAsc ? 'sqlnb-sort-item-active' : ''}`}
        onClick={() => {
          onSortSelect(colName, 'ASC');
          onClose();
        }}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m18 15-6-6-6 6" />
        </svg>{' '}
        Sort Ascending
      </div>

      <div
        className={`sqlnb-sort-item ${isDesc ? 'sqlnb-sort-item-active' : ''}`}
        onClick={() => {
          onSortSelect(colName, 'DESC');
          onClose();
        }}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>{' '}
        Sort Descending
      </div>

      {isSorted && (
        <>
          <div className="sqlnb-sort-divider" />
          <div
            className="sqlnb-sort-item sqlnb-sort-item-reset"
            onClick={() => {
              onSortSelect(colName, 'RESET');
              onClose();
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>{' '}
            Reset Sort
          </div>
        </>
      )}
    </div>
  );
};

export default SortMenu;
