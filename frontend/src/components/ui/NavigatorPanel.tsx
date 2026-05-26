import React, { useState, useEffect, useMemo } from 'react';
import type { CellData } from '../../types';
import { ChevronUp, ChevronDown } from 'lucide-react';

interface NavigatorPanelProps {
  cells: CellData[];
  activeCellId: string | null;
  setActiveCellId: (id: string | null) => void;
}

const NavigatorPanel: React.FC<NavigatorPanelProps> = ({ cells, activeCellId, setActiveCellId }) => {
  const sqlCells = useMemo(() => cells.filter(c => c.type === 'sql'), [cells]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoveredUp, setHoveredUp] = useState(false);
  const [hoveredDown, setHoveredDown] = useState(false);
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

  const isUpDisabled = activeIdx <= 0;
  const isDownDisabled = activeIdx === -1 || activeIdx >= sqlCells.length - 1;

  const scrollRelative = (direction: -1 | 1) => {
    const targetIdx = activeIdx + direction;
    if (targetIdx >= 0 && targetIdx < sqlCells.length) {
      scrollToCell(sqlCells[targetIdx].id);
    }
  };

  const getButtonStyle = (isDisabled: boolean, isHovered: boolean) => ({
    width: '32px',
    height: '32px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '8px',
    background: isDisabled 
      ? 'transparent' 
      : (isHovered ? 'rgba(255, 255, 255, 0.08)' : 'transparent'),
    border: isDisabled 
      ? '1px solid rgba(255, 255, 255, 0.06)' 
      : (isHovered ? '1px solid rgba(255, 255, 255, 0.35)' : '1px solid rgba(255, 255, 255, 0.15)'),
    color: isDisabled 
      ? 'rgba(255, 255, 255, 0.25)' 
      : (isHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.85)'),
    cursor: isDisabled ? 'default' : 'pointer',
    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
    outline: 'none',
    padding: 0,
    margin: 0
  });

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
      background: 'rgba(26, 26, 26, 0.9)',
      backdropFilter: 'blur(8px)',
      WebkitBackdropFilter: 'blur(8px)',
      border: '1px solid rgba(255, 255, 255, 0.08)',
      borderRadius: '28px',
      boxShadow: '0 8px 32px 0 rgba(0, 0, 0, 0.5)',
      zIndex: 100
    }}>
      <button 
        style={getButtonStyle(isUpDisabled, hoveredUp)}
        onClick={() => !isUpDisabled && scrollRelative(-1)} 
        onMouseEnter={() => setHoveredUp(true)}
        onMouseLeave={() => setHoveredUp(false)}
        title="Previous SQL Block"
        disabled={isUpDisabled}
      >
        <ChevronUp size={16} />
      </button>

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
                  borderRadius: '4px',
                  fontSize: '12px',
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
                    ? '#ffffff' 
                    : (isHovered ? 'rgba(255, 255, 255, 0.6)' : 'rgba(255, 255, 255, 0.25)'),
                  borderRadius: '2px',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                }} />
              </button>
            </div>
          );
        })}
      </div>

      <button 
        style={getButtonStyle(isDownDisabled, hoveredDown)}
        onClick={() => !isDownDisabled && scrollRelative(1)} 
        onMouseEnter={() => setHoveredDown(true)}
        onMouseLeave={() => setHoveredDown(false)}
        title="Next SQL Block"
        disabled={isDownDisabled}
      >
        <ChevronDown size={16} />
      </button>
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
