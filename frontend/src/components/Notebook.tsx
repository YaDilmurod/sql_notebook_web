import React from 'react';
import { CELL_TYPES } from '../types';
import type { CellData, CellType } from '../types';
import type { SavedConnection } from '../api/client';
import CellWrapper from './cells/CellWrapper';

interface NotebookProps {
  cells: CellData[];
  setCells: React.Dispatch<React.SetStateAction<CellData[]>>;
  updateCell: (id: string, updater: (cell: CellData) => CellData) => void;
  isConnected: boolean;
  saveHistorySnapshot: () => void;
  onPreviewTable: (tableName: string) => void;
  executeCell: (cellId: string) => Promise<void>;
  activeCellId: string | null;
  setActiveCellId: (id: string | null) => void;
  savedConnections: SavedConnection[];
  onShowHistory?: (cellId: string) => void;
  onToggleIdeMode?: (cellId: string) => void;
}

const INSERTABLE_TYPES: CellType[] = ['sql', 'information', 'chart', 'summary'];

const Notebook: React.FC<NotebookProps> = ({ 
  cells, setCells, updateCell, isConnected, saveHistorySnapshot, onPreviewTable, executeCell,
  activeCellId, setActiveCellId, savedConnections, onShowHistory, onToggleIdeMode
}) => {
  const insertCell = (pos: number, type: CellType) => {
    saveHistorySnapshot();
    const newCell: CellData = {
      id: crypto.randomUUID(),
      type,
      content: ''
    };
    if (type === 'sql') {
      const existingNames = new Set(cells.map(c => c.name).filter(Boolean));
      let counter = Math.max(1, pos);
      let candidate = `table_${counter}`;
      while (existingNames.has(candidate)) {
        counter++;
        candidate = `table_${counter}`;
      }
      newCell.name = candidate;
    }
    
    setCells(prev => {
      const copy = [...prev];
      copy.splice(pos, 0, newCell);
      return copy;
    });
  };

  const addCell = (type: CellType) => {
    insertCell(cells.length, type);
  };

  return (
    <>
      <div className="cells-container" id="cells">
        {cells.map((cell, idx) => {
          if (cell.type === 'schema' || cell.type === 'connection') return null;
          return (
            <React.Fragment key={cell.id}>
              <div className="insert-cell-divider">
                <div className="insert-cell-line"></div>
                <div className="insert-cell-buttons">
                  {INSERTABLE_TYPES.map(t => (
                    <button 
                      key={t} 
                      className="btn-insert" 
                      onClick={() => insertCell(idx, t)}
                    >
                      + {CELL_TYPES[t].label}
                    </button>
                  ))}
                </div>
              </div>
              
              <CellWrapper 
                cell={cell}
                idx={idx}
                cells={cells}
                setCells={setCells}
                updateCell={updateCell}
                isConnected={isConnected}
                saveHistorySnapshot={saveHistorySnapshot}
                onPreviewTable={onPreviewTable}
                executeCell={executeCell}
                activeCellId={activeCellId}
                setActiveCellId={setActiveCellId}
                savedConnections={savedConnections}
                onShowHistory={onShowHistory}
                onToggleIdeMode={onToggleIdeMode}
              />
            </React.Fragment>
          );
        })}
        
        <div className="insert-cell-divider">
          <div className="insert-cell-line"></div>
          <div className="insert-cell-buttons">
            {INSERTABLE_TYPES.map(t => (
              <button 
                key={t} 
                className="btn-insert" 
                onClick={() => addCell(t)}
              >
                + {CELL_TYPES[t].label}
              </button>
            ))}
          </div>
        </div>
      </div>
      
      <div className="add-cell-bar">
        {INSERTABLE_TYPES.map(t => (
          <button 
            key={t} 
            className="btn-add" 
            onClick={() => addCell(t)}
          >
            + {CELL_TYPES[t].label}
          </button>
        ))}
      </div>
    </>
  );
};

export default Notebook;
