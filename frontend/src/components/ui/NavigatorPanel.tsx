import React, { useState, useEffect, useMemo } from 'react';
import type { CellData } from '../../types';

interface NavigatorPanelProps {
  cells: CellData[];
  activeCellId: string | null;
  setActiveCellId: (id: string | null) => void;
}

const NavigatorPanel: React.FC<NavigatorPanelProps> = ({ cells, activeCellId, setActiveCellId }) => {
  const sqlCells = useMemo(() => cells.filter(c => c.type === 'sql'), [cells]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [viewportCenterIdx, setViewportCenterIdx] = useState<number>(-1);

  const sqlCellsRef = React.useRef(sqlCells);
  useEffect(() => {
    sqlCellsRef.current = sqlCells;
  }, [sqlCells]);

  // Monitor scroll to identify which cell is closest to the viewport center
  useEffect(() => {
    const mainEl = document.querySelector('.notebook-main');

    const handleScroll = () => {
      const currentSqlCells = sqlCellsRef.current;
      if (currentSqlCells.length === 0) return;

      const viewportMiddle = window.innerHeight / 2;
      let minDistance = Infinity;
      let closestIdx = -1;

      currentSqlCells.forEach((cell, idx) => {
        const el = document.getElementById(cell.id);
        if (el) {
          const rect = el.getBoundingClientRect();
          const center = rect.top + rect.height / 2;
          const dist = Math.abs(viewportMiddle - center);
          if (dist < minDistance) {
            minDistance = dist;
            closestIdx = idx;
          }
        }
      });
      setViewportCenterIdx(closestIdx);
    };

    handleScroll();
    
    if (mainEl) {
      mainEl.addEventListener('scroll', handleScroll, { passive: true });
    } else {
      window.addEventListener('scroll', handleScroll, { passive: true });
    }
    window.addEventListener('resize', handleScroll, { passive: true });

    return () => {
      if (mainEl) {
        mainEl.removeEventListener('scroll', handleScroll);
      }
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, []);

  if (sqlCells.length === 0) return null;

  const scrollToCell = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveCellId(id);
    }
  };

  const activeIdx = viewportCenterIdx !== -1 
    ? viewportCenterIdx 
    : (activeCellId ? sqlCells.findIndex(c => c.id === activeCellId) : -1);

  return (
    <div className="navigator-panel" style={{
      position: 'absolute',
      right: '24px',
      top: '50%',
      transform: 'translateY(-50%)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '12px',
      padding: '16px 8px',
      background: 'color-mix(in srgb, var(--bg-surface) 90%, transparent)',
      backdropFilter: 'blur(8px)',
      WebkitBackdropFilter: 'blur(8px)',
      border: '1px solid color-mix(in srgb, var(--text-main) 8%, transparent)',
      borderRadius: 'var(--border-radius-lg)',
      boxShadow: '0 8px 32px 0 color-mix(in srgb, var(--bg-app) 50%, transparent)',
      zIndex: 100
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '6px 0' }}>
        {sqlCells.map((cell, idx) => {
          const isHighlighted = idx === activeIdx;
          const isHovered = hoveredId === cell.id;

          return (
            <div 
              key={cell.id}
              style={{ position: 'relative', display: 'flex', alignItems: 'center' }}
              onMouseEnter={() => setHoveredId(cell.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              {/* Tooltip */}
              {hoveredId === cell.id && (
                <div style={{
                  position: 'absolute',
                  right: '28px',
                  background: 'var(--bg-surface-hover)',
                  color: 'var(--text-main)',
                  padding: '4px 8px',
                  borderRadius: 'var(--border-radius-sm)',
                  fontSize: 'var(--text-sm)',
                  fontWeight: 500,
                  whiteSpace: 'nowrap',
                  pointerEvents: 'none',
                  fontFamily: 'var(--font-mono)',
                  border: '1px solid var(--border-color)',
                  boxShadow: 'var(--shadow-sm)'
                }}>
                  {cell.name || `table_${idx}`}
                  {/* Arrow */}
                  <div style={{
                    position: 'absolute',
                    right: '-4px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    borderTop: '4px solid transparent',
                    borderBottom: '4px solid transparent',
                    borderLeft: '4px solid var(--bg-surface-hover)',
                  }}></div>
                </div>
              )}
              
              {/* Indicator Dot/Dash */}
              <button
                onClick={() => scrollToCell(cell.id)}
                style={{
                  width: '24px',
                  height: '16px',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  outline: 'none'
                }}
              >
                <div style={{
                  width: isHighlighted ? '16px' : (isHovered ? '16px' : '12px'),
                  height: isHighlighted ? '4px' : (isHovered ? '4px' : '3px'),
                  background: isHighlighted 
                    ? 'var(--text-main)' 
                    : (isHovered ? 'color-mix(in srgb, var(--text-main) 60%, transparent)' : 'color-mix(in srgb, var(--text-main) 25%, transparent)'),
                  borderRadius: 'var(--border-radius-sm)',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                }} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const areEqual = (prevProps: NavigatorPanelProps, nextProps: NavigatorPanelProps) => {
  if (prevProps.activeCellId !== nextProps.activeCellId) return false;

  const prevSql = prevProps.cells.filter(c => c.type === 'sql');
  const nextSql = nextProps.cells.filter(c => c.type === 'sql');

  if (prevSql.length !== nextSql.length) return false;
  for (let i = 0; i < prevSql.length; i++) {
    if (prevSql[i].id !== nextSql[i].id) return false;
    if (prevSql[i].name !== nextSql[i].name) return false;
  }

  return true;
};

export default React.memo(NavigatorPanel, areEqual);
