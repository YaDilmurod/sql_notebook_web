import { useState, useCallback, useRef, useEffect } from 'react';
import type { CellData } from '../types';

export function useNotebookHistory(initialState: CellData[]) {
  const [cells, setCells] = useState<CellData[]>(initialState);
  const [, setPast] = useState<CellData[][]>([]);
  const [, setFuture] = useState<CellData[][]>([]);
  const cellsRef = useRef(cells);
  
  useEffect(() => {
    cellsRef.current = cells;
  }, [cells]);

  const saveHistorySnapshot = useCallback(() => {
    setPast(p => [...p, cellsRef.current].slice(-50)); // Keep last 50 states
    setFuture([]);
  }, []);

  const undo = useCallback(() => {
    setPast(p => {
      if (p.length === 0) return p;
      const prev = p[p.length - 1];
      setFuture(f => [cellsRef.current, ...f]);
      setCells(prev);
      return p.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture(f => {
      if (f.length === 0) return f;
      const next = f[0];
      setPast(p => [...p, cellsRef.current]);
      setCells(next);
      return f.slice(1);
    });
  }, []);

  const clearHistory = useCallback(() => {
    setPast([]);
    setFuture([]);
  }, []);

  return {
    cells,
    setCells,
    saveHistorySnapshot,
    undo,
    redo,
    clearHistory
  };
}
