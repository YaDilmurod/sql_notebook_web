import React from 'react';
import type { CellData } from '../types';
import type { SavedConnection } from '../api/client';
import CellWrapper from './cells/CellWrapper';
import { Plus, X, Minimize2 } from 'lucide-react';

interface IdeViewProps {
  cells: CellData[];
  setCells: React.Dispatch<React.SetStateAction<CellData[]>>;
  updateCell: (id: string, updater: (cell: CellData) => CellData) => void;
  isConnected: boolean;
  saveHistorySnapshot: () => void;
  onPreviewTable: (tableName: string) => void;
  executeCell: (cellId: string) => Promise<void>;
  ideActiveCellId: string | null;
  setIdeActiveCellId: (id: string | null) => void;
  savedConnections: SavedConnection[];
  onClose: () => void;
}

const IdeView: React.FC<IdeViewProps> = ({
  cells, setCells, updateCell, isConnected, saveHistorySnapshot, onPreviewTable, executeCell,
  ideActiveCellId, setIdeActiveCellId, savedConnections, onClose
}) => {
  const sqlCells = cells.filter(c => c.type === 'sql');

  const handleAddTab = () => {
    saveHistorySnapshot();
    const newCell: CellData = {
      id: crypto.randomUUID(),
      type: 'sql',
      content: ''
    };
    const existingNames = new Set(cells.map(c => c.name).filter(Boolean));
    let counter = cells.length + 1;
    let candidate = `table_${counter}`;
    while (existingNames.has(candidate)) {
      counter++;
      candidate = `table_${counter}`;
    }
    newCell.name = candidate;
    
    setCells(prev => [...prev, newCell]);
    setIdeActiveCellId(newCell.id);
  };

  return (
    <div className="ide-view-container">
      {/* Tab Bar */}
      <div className="ide-tabs-header">
        <div className="ide-tabs-list">
          {sqlCells.map(cell => (
            <div 
              key={cell.id} 
              className={`ide-tab ${cell.id === ideActiveCellId ? 'active' : ''}`}
              onClick={() => setIdeActiveCellId(cell.id)}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingRight: '8px' }}
            >
              <span className="ide-tab-icon">
                {cell._lastStatus?.type === 'running' ? (
                  <span className="ide-tab-spinner" />
                ) : 'SQL'}
              </span>
              <span className="ide-tab-title">{cell.name || 'Unnamed'}</span>
              {cell._lastStatus?.type === 'error' && <span className="ide-tab-error-dot" />}
              <button
                className="ide-tab-close-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  if (window.confirm(`Are you sure you want to delete SQL cell "${cell.name || 'Unnamed'}"?`)) {
                    saveHistorySnapshot();
                    setCells(prev => {
                      const updated = prev.filter(c => c.id !== cell.id);
                      if (cell.id === ideActiveCellId) {
                        const remainingSql = updated.filter(c => c.type === 'sql');
                        if (remainingSql.length > 0) {
                          setIdeActiveCellId(remainingSql[remainingSql.length - 1].id);
                        } else {
                          setIdeActiveCellId(null);
                        }
                      }
                      return updated;
                    });
                  }
                }}
                title="Delete SQL cell"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '2px',
                  opacity: 0.5,
                  transition: 'all 0.15s',
                  marginLeft: '4px'
                }}
                onMouseOver={(e) => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.backgroundColor = 'var(--bg-surface-hover)'; }}
                onMouseOut={(e) => { e.currentTarget.style.opacity = '0.5'; e.currentTarget.style.backgroundColor = 'transparent'; }}
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
        <div className="ide-tabs-actions">
          <button className="ide-btn-icon" onClick={handleAddTab} title="New SQL Tab">
            <Plus size={16} />
          </button>
          <div className="ide-divider" />
          <button 
            className="ide-btn-icon" 
            onClick={onClose} 
            title="Minimize to Notebook View"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', width: 'auto', padding: '0 8px', borderRadius: '4px' }}
          >
            <Minimize2 size={15} />
            <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Minimize</span>
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="ide-content-area">
        {sqlCells.length === 0 ? (
          <div className="ide-empty-state">
            <p>No SQL cells available.</p>
            <button onClick={handleAddTab}>+ Create SQL Tab</button>
          </div>
        ) : (
          sqlCells.map(cell => (
            <div 
              key={cell.id} 
              className="ide-tab-panel"
              style={{ display: cell.id === ideActiveCellId ? 'flex' : 'none' }}
            >
              <CellWrapper 
                cell={cell}
                idx={cells.findIndex(c => c.id === cell.id)}
                cells={cells}
                setCells={setCells}
                updateCell={updateCell}
                isConnected={isConnected}
                saveHistorySnapshot={saveHistorySnapshot}
                onPreviewTable={onPreviewTable}
                executeCell={executeCell}
                activeCellId={ideActiveCellId}
                setActiveCellId={setIdeActiveCellId}
                savedConnections={savedConnections}
                isIdeMode={true}
                onToggleIdeMode={onClose}
              />
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default IdeView;
