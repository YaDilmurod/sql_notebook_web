import { useEffect, useRef } from 'react';
import type { CellData } from '../types';

interface UseKeyboardShortcutsProps {
  cells: CellData[];
  activeCellId: string | null;
  setActiveCellId: (id: string | null) => void;
  handleNewProject: () => Promise<void> | void;
  setIsProjectSelectorOpen: (open: boolean) => void;
  handleSaveProject: () => Promise<void> | void;
  runAllSql: () => Promise<void> | void;
  setIsWikiOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsShortcutsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  undo: () => void;
  redo: () => void;
}

export function useKeyboardShortcuts({
  cells,
  activeCellId,
  setActiveCellId,
  handleNewProject,
  setIsProjectSelectorOpen,
  handleSaveProject,
  runAllSql,
  setIsWikiOpen,
  setIsShortcutsOpen,
  setIsSearchOpen,
  undo,
  redo
}: UseKeyboardShortcutsProps) {
  // Store the latest callbacks/states in a ref to avoid tearing down event listeners on every state change
  const shortcutsRef = useRef({
    handleNewProject,
    setIsProjectSelectorOpen,
    handleSaveProject,
    runAllSql,
    setIsWikiOpen,
    setIsShortcutsOpen,
    setIsSearchOpen,
    undo,
    redo,
    cells,
    activeCellId,
    setActiveCellId
  });

  useEffect(() => {
    shortcutsRef.current = {
      handleNewProject,
      setIsProjectSelectorOpen,
      handleSaveProject,
      runAllSql,
      setIsWikiOpen,
      setIsShortcutsOpen,
      setIsSearchOpen,
      undo,
      redo,
      cells,
      activeCellId,
      setActiveCellId
    };
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInput = activeEl && (
        activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.tagName === 'SELECT' ||
        activeEl.getAttribute('contenteditable') === 'true'
      );

      const key = e.key.toLowerCase();
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;

      // Escape to unfocus cells and editors (runs even when focused in an input/textarea)
      if (e.key === 'Escape') {
        const hasOpenModal = document.querySelector('.sqlnb-modal-overlay') !== null;
        if (!hasOpenModal) {
          e.preventDefault();
          shortcutsRef.current.setActiveCellId(null);
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          return;
        }
      }

      // Save shortcut is allowed even inside input/textarea fields
      if (isCmdOrCtrl && !e.shiftKey && !e.altKey && key === 's') {
        e.preventDefault();
        shortcutsRef.current.handleSaveProject();
        return;
      }

      // Search Notebook: Cmd+Shift+F (works even in inputs)
      if (isCmdOrCtrl && e.shiftKey && key === 'f') {
        e.preventDefault();
        shortcutsRef.current.setIsSearchOpen(prev => !prev);
        return;
      }

      // Ignore other shortcuts when user is typing in form/editor inputs
      if (isInput) {
        return;
      }

      // Arrow navigation between SQL cells with Cmd/Ctrl (aligned with NavigatorPanel logic)
      if (isCmdOrCtrl && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        const currentCells = shortcutsRef.current.cells;
        const currentActiveCellId = shortcutsRef.current.activeCellId;
        const sqlCells = currentCells.filter(c => c.type === 'sql');
        if (sqlCells.length > 0) {
          e.preventDefault();
          let currentIndex = -1;
          if (currentActiveCellId) {
            currentIndex = sqlCells.findIndex(c => c.id === currentActiveCellId);
          }
          
          // If no active cell or not found, find the closest cell to the viewport center (NavigatorPanel's logic)
          if (currentIndex === -1) {
            const viewportMiddle = window.innerHeight / 2;
            let minDistance = Infinity;
            sqlCells.forEach((cell, idx) => {
              const el = document.getElementById(cell.id);
              if (el) {
                const rect = el.getBoundingClientRect();
                const center = rect.top + rect.height / 2;
                const dist = Math.abs(viewportMiddle - center);
                if (dist < minDistance) {
                  minDistance = dist;
                  currentIndex = idx;
                }
              }
            });
          }

          if (currentIndex !== -1) {
            const direction = e.key === 'ArrowDown' ? 1 : -1;
            const targetIdx = currentIndex + direction;
            if (targetIdx >= 0 && targetIdx < sqlCells.length) {
              const nextCell = sqlCells[targetIdx];
              shortcutsRef.current.setActiveCellId(nextCell.id);
              const el = document.getElementById(nextCell.id);
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            }
          }
        }
        return;
      }

      // Enter key to edit active SQL cell
      if (e.key === 'Enter') {
        const currentActiveCellId = shortcutsRef.current.activeCellId;
        if (currentActiveCellId) {
          const ta = document.getElementById(`sqlnb-textarea-${currentActiveCellId}`);
          if (ta) {
            e.preventDefault();
            ta.focus();
          }
        }
        return;
      }

      // Keyboard Help Modal: Ctrl+Alt+K or Cmd+Alt+K or '?' (if not in input)
      if ((isCmdOrCtrl && e.altKey && key === 'k') || e.key === '?') {
        e.preventDefault();
        shortcutsRef.current.setIsShortcutsOpen(prev => !prev);
        return;
      }

      // New Project: Ctrl+Alt+N or Cmd+Alt+N
      if (isCmdOrCtrl && e.altKey && key === 'n') {
        e.preventDefault();
        shortcutsRef.current.handleNewProject();
        return;
      }

      // Open Project: Ctrl+Alt+O or Cmd+Alt+O
      if (isCmdOrCtrl && e.altKey && key === 'o') {
        e.preventDefault();
        shortcutsRef.current.setIsProjectSelectorOpen(true);
        return;
      }

      // Run All: Cmd+Option+R or Ctrl+Alt+R, or Ctrl+Shift+Enter or Cmd+Shift+Enter
      if (
        (isCmdOrCtrl && e.altKey && (key === 'r' || e.code === 'KeyR')) ||
        (isCmdOrCtrl && e.shiftKey && e.key === 'Enter')
      ) {
        e.preventDefault();
        shortcutsRef.current.runAllSql();
        return;
      }

      // Wiki Help: Ctrl+Alt+W or Cmd+Alt+W
      if (isCmdOrCtrl && e.altKey && key === 'w') {
        e.preventDefault();
        shortcutsRef.current.setIsWikiOpen(prev => !prev);
        return;
      }

      // Undo: Ctrl+Z or Cmd+Z
      if (isCmdOrCtrl && !e.altKey && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          shortcutsRef.current.redo();
        } else {
          shortcutsRef.current.undo();
        }
        return;
      }

      // Redo: Ctrl+Y or Cmd+Y
      if (isCmdOrCtrl && !e.altKey && !e.shiftKey && key === 'y') {
        e.preventDefault();
        shortcutsRef.current.redo();
        return;
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
