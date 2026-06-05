import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import type { CellData } from '../types';
import { apiClient } from '../api/client';
import type { Project } from '../api/client';
import type { ProjectMetadata } from '../components/ui/ProjectSelectorModal';
import type { HistoryEntry } from '../components/ui/HistoryModal';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';

interface UseProjectManagerProps {
  cells: CellData[];
  setCells: React.Dispatch<React.SetStateAction<CellData[]>>;
  clearHistory: () => void;
  setIsConnected: React.Dispatch<React.SetStateAction<boolean>>;
  setDbName: React.Dispatch<React.SetStateAction<string>>;
}

export function useProjectManager({
  cells,
  setCells,
  clearHistory,
  setIsConnected,
  setDbName
}: UseProjectManagerProps) {
  const toast = useToast();
  const { confirm } = useConfirm();

  const [projects, setProjects] = useState<ProjectMetadata[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [activeProjectName, setActiveProjectName] = useState<string>('Untitled Project');
  const [isSaving, setIsSaving] = useState(false);
  const [isProjectSelectorOpen, setIsProjectSelectorOpen] = useState(true);
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [tempProjectName, setTempProjectName] = useState(activeProjectName);
  const [queryHistory, setQueryHistory] = useState<HistoryEntry[]>([]);
  const [lastLoadedUpdatedAt, setLastLoadedUpdatedAt] = useState<number | null>(null);
  const [isDiskChanged, setIsDiskChanged] = useState<boolean>(false);
  const [isDiffModalOpen, setIsDiffModalOpen] = useState<boolean>(false);

  // Keep a ref of cells for handlers
  const cellsRef = useRef(cells);
  useEffect(() => {
    cellsRef.current = cells;
  }, [cells]);

  // Keep a ref of activeProjectId and name
  const activeProjectIdRef = useRef(activeProjectId);
  useEffect(() => {
    activeProjectIdRef.current = activeProjectId;
  }, [activeProjectId]);

  const activeProjectNameRef = useRef(activeProjectName);
  useEffect(() => {
    activeProjectNameRef.current = activeProjectName;
  }, [activeProjectName]);

  const [savedState, setSavedState] = useState<{ cells: CellData[]; name: string }>(() => ({
    cells: [
      { id: '1', type: 'connection', content: 'postgres||' },
      { id: '2', type: 'schema', content: '' },
      { id: '3', type: 'sql', content: '', name: 'table_1' }
    ],
    name: 'Untitled Project'
  }));

  const isDirty = useMemo(() => {
    if (activeProjectName !== savedState.name) return true;
    if (cells.length !== savedState.cells.length) return true;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const s = savedState.cells[i];
      if (!s) return true;
      if (c.id !== s.id) return true;
      if (c.type !== s.type) return true;
      if (c.content !== s.content) return true;
      if (c.name !== s.name) return true;
    }
    return false;
  }, [cells, activeProjectName, savedState]);

  const loadProjectList = useCallback(async () => {
    try {
      const res = await apiClient.getProjects();
      if (res.success && res.projects) {
        setProjects(res.projects);
      }
    } catch (err) {
      console.error('Failed to load projects list', err);
    }
  }, []);

  const performLoadProject = async (id: string) => {
    try {
      const res = await apiClient.getProject(id);
      if (res.success && res.project) {
        setCells(res.project.cells);
        setQueryHistory(res.project.history || []);
        setActiveProjectId(res.project.id);
        setActiveProjectName(res.project.name);
        clearHistory();
        setIsProjectSelectorOpen(false);
        setSavedState({
          cells: res.project.cells.map((c: CellData) => ({ id: c.id, type: c.type, content: c.content, name: c.name })),
          name: res.project.name
        });
        if (res.project.updatedAt) {
          setLastLoadedUpdatedAt(res.project.updatedAt);
          apiClient.setLastProjectSaveTimestamp(res.project.updatedAt);
        }
        setIsDiskChanged(false);
        toast.success(`Project "${res.project.name}" loaded successfully`);

        // Auto-connect or disconnect based on project cell content
        const connCell = res.project.cells.find((c: CellData) => c.type === 'connection');
        let connected = false;
        if (connCell) {
          const parts = connCell.content.split('||');
          let connStr = '';
          if (parts.length >= 3) {
            connStr = parts[2];
          } else if (parts.length > 1) {
            connStr = parts.slice(1).join('||');
          }

          if (connStr && connStr.trim()) {
            try {
              const connRes = await apiClient.connect(connStr);
              if (connRes.success) {
                setIsConnected(true);
                setDbName(connRes.dbName || '');
                toast.success(`Connected to database "${connRes.dbName || 'postgres'}"`);
                connected = true;
              } else {
                toast.error(`Auto-connection failed: ${connRes.error || 'Unknown error'}`);
              }
            } catch (connErr) {
              console.error('Auto-connection failed', connErr);
            }
          }
        }

        if (!connected) {
          try {
            await apiClient.disconnect();
          } catch (err) {
            console.error(err);
          }
          setIsConnected(false);
          setDbName('');
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error('Failed to load project: ' + msg);
    }
  };

  const loadProject = async (id: string) => {
    if (isDirty) {
      const confirmed = await confirm({ // ignore-reusable
        title: 'Unsaved Changes',
        message: (
          <>
            You have unsaved changes in your project{' '}
            <strong style={{ color: 'var(--text-main)' }}>{activeProjectName}</strong>. If you leave now, these
            changes will be lost.
          </>
        ),
        confirmLabel: 'Leave',
        cancelLabel: 'Return Back',
        isDanger: true
      });
      if (!confirmed) return;
    }
    await performLoadProject(id);
  };

  const performNewProject = () => {
    const newCells: CellData[] = [
      { id: crypto.randomUUID(), type: 'connection', content: 'postgres||' },
      { id: crypto.randomUUID(), type: 'schema', content: '' },
      { id: crypto.randomUUID(), type: 'sql', content: '', name: 'table_1' }
    ];
    setCells(newCells);
    setActiveProjectId('');
    setActiveProjectName('New Project');
    setQueryHistory([]);
    clearHistory();
    setSavedState({
      cells: newCells.map((c: CellData) => ({ id: c.id, type: c.type, content: c.content, name: c.name })),
      name: 'New Project'
    });
    setLastLoadedUpdatedAt(null);
    setIsDiskChanged(false);
    apiClient.disconnect().catch(err => console.error('Failed to disconnect on new project:', err));
    setIsConnected(false);
    setDbName('');
    toast.info('New project initialized');
  };

  const handleNewProject = async () => {
    if (isDirty) {
      const confirmed = await confirm({ // ignore-reusable
        title: 'Unsaved Changes',
        message: (
          <>
            You have unsaved changes in your project{' '}
            <strong style={{ color: 'var(--text-main)' }}>{activeProjectName}</strong>. If you leave now, these
            changes will be lost.
          </>
        ),
        confirmLabel: 'Leave',
        cancelLabel: 'Return Back',
        isDanger: true
      });
      if (!confirmed) return;
    }
    performNewProject();
  };

  const performCreateNewProject = () => {
    const newCells: CellData[] = [
      { id: crypto.randomUUID(), type: 'connection', content: 'postgres||' },
      { id: crypto.randomUUID(), type: 'schema', content: '' },
      { id: crypto.randomUUID(), type: 'sql', content: '', name: 'table_1' }
    ];
    setCells(newCells);
    setActiveProjectId('');
    setActiveProjectName('New Project');
    setQueryHistory([]);
    clearHistory();
    setIsProjectSelectorOpen(false);
    setSavedState({
      cells: newCells.map((c: CellData) => ({ id: c.id, type: c.type, content: c.content, name: c.name })),
      name: 'New Project'
    });
    setLastLoadedUpdatedAt(null);
    setIsDiskChanged(false);
    apiClient.disconnect().catch(err => console.error('Failed to disconnect on create project:', err));
    setIsConnected(false);
    setDbName('');
    toast.success('New project created');
  };

  const handleCreateNewProject = async () => {
    if (isDirty) {
      const confirmed = await confirm({ // ignore-reusable
        title: 'Unsaved Changes',
        message: (
          <>
            You have unsaved changes in your project{' '}
            <strong style={{ color: 'var(--text-main)' }}>{activeProjectName}</strong>. If you leave now, these
            changes will be lost.
          </>
        ),
        confirmLabel: 'Leave',
        cancelLabel: 'Return Back',
        isDanger: true
      });
      if (!confirmed) return;
    }
    performCreateNewProject();
  };

  const openRenameModal = () => {
    setTempProjectName(activeProjectName);
    setIsRenameModalOpen(true);
  };

  const handleRenameProject = () => {
    const trimmed = tempProjectName.trim();
    if (trimmed) {
      setActiveProjectName(trimmed);
      setIsRenameModalOpen(false);
    }
  };

  const handleDeleteProject = async (id: string, name: string) => {
    const confirmed = await confirm({ // ignore-reusable
      title: 'Delete Project',
      message: (
        <>
          Are you sure you want to delete project{' '}
          <strong style={{ color: 'var(--text-main)' }}>{name}</strong>? This action cannot be undone.
        </>
      ),
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      isDanger: true
    });
    if (!confirmed) return;

    try {
      const res = await apiClient.deleteProject(id);
      if (res.success) {
        toast.success(`Project "${name}" deleted successfully`);
        await loadProjectList();
        if (id === activeProjectId) {
          performNewProject();
        }
      } else {
        toast.error(`Failed to delete project: ${res.error || 'Unknown error'}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Error deleting project: ${msg}`);
    }
  };

  const handleSaveProject = async () => {
    setIsSaving(true);
    try {
      const idToSave = activeProjectId || crypto.randomUUID();
      const res = await apiClient.saveProject(idToSave, activeProjectName, cells, queryHistory);
      if (res.success && res.project) {
        setActiveProjectId(res.project.id);
        await loadProjectList();
        setSavedState({
          cells: cells.map(c => ({ id: c.id, type: c.type, content: c.content, name: c.name })),
          name: activeProjectName
        });
        if (res.project.updatedAt) {
          setLastLoadedUpdatedAt(res.project.updatedAt);
        }
        setIsDiskChanged(false);
        toast.success(`Project "${activeProjectName}" saved successfully`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error('Failed to save project: ' + msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRefreshProject = async () => {
    const id = activeProjectIdRef.current;
    if (!id) {
      toast.error('No active project to refresh');
      return;
    }
    setIsDiffModalOpen(true);
  };

  const handleApplyDiskChanges = useCallback((diskProj: Project) => {
    setCells(diskProj.cells);
    setQueryHistory(diskProj.history || []);
    setActiveProjectId(diskProj.id);
    setActiveProjectName(diskProj.name);
    clearHistory();
    setSavedState({
      cells: diskProj.cells.map((c: CellData) => ({ id: c.id, type: c.type, content: c.content, name: c.name })),
      name: diskProj.name
    });
    if (diskProj.updatedAt) {
      setLastLoadedUpdatedAt(diskProj.updatedAt);
      apiClient.setLastProjectSaveTimestamp(diskProj.updatedAt);
    }
    setIsDiskChanged(false);
    setIsDiffModalOpen(false);
    toast.success(`Project "${diskProj.name}" reloaded from disk successfully`);
  }, [clearHistory, setCells, toast]);

  const handleRejectDiskChanges = useCallback((diskProj: Project) => {
    if (diskProj.updatedAt) {
      setLastLoadedUpdatedAt(diskProj.updatedAt);
      apiClient.setLastProjectSaveTimestamp(diskProj.updatedAt);
    }
    setIsDiskChanged(false);
    setIsDiffModalOpen(false);
    toast.info('Ignored disk changes. Keeping current workspace cells.');
  }, [toast]);

  const handleConnectionSaved = useCallback(async (newDriver: string, newConnId: number | 'new', newConnStr: string, activeProfileId?: string) => {
    const cellContent = activeProfileId 
      ? `${newDriver}||${newConnId}||${newConnStr}||${activeProfileId}`
      : `${newDriver}||${newConnId}||${newConnStr}`;
    const updatedCells = cellsRef.current.map(c => c.type === 'connection' ? { ...c, content: cellContent } : c);
    setCells(updatedCells);
    try {
      const idToSave = activeProjectIdRef.current || crypto.randomUUID();
      const res = await apiClient.saveProject(idToSave, activeProjectNameRef.current, updatedCells, queryHistory);
      if (res.success && res.project) {
        setActiveProjectId(res.project.id);
        await loadProjectList();
        setSavedState({
          cells: updatedCells.map(c => ({ id: c.id, type: c.type, content: c.content, name: c.name })),
          name: activeProjectNameRef.current
        });
        if (res.project.updatedAt) {
          setLastLoadedUpdatedAt(res.project.updatedAt);
        }
        setIsDiskChanged(false);
        toast.success('Connection saved to project successfully');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error('Failed to save connection to project: ' + msg);
    }
  }, [queryHistory, setCells, loadProjectList, toast]);

  const handleClearHistory = async () => {
    const confirmed = await confirm({ // ignore-reusable
      title: 'Clear History',
      message: 'Are you sure you want to clear the execution history for this project? This action cannot be undone.',
      confirmLabel: 'Clear',
      cancelLabel: 'Cancel',
      isDanger: true
    });

    if (confirmed) {
      setQueryHistory([]);
      if (activeProjectId) {
        try {
          await apiClient.saveProject(activeProjectId, activeProjectName, cells, []);
          toast.success('History cleared successfully');
        } catch (err) {
          console.error('Failed to clear history on backend:', err);
          toast.error('Failed to clear history on server');
        }
      } else {
        toast.success('History cleared');
      }
    }
  };

  // Auto-connect database check when application boots or activeProjectId changes
  useEffect(() => {
    const timer = setTimeout(() => {
      loadProjectList();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadProjectList]);

  // Polling for disk changes
  useEffect(() => {
    if (!activeProjectId) {
      setIsDiskChanged(false);
      return;
    }

    const interval = setInterval(async () => {
      try {
        const res = await apiClient.getProjects();
        if (res.success && res.projects) {
          setProjects(res.projects);
          const currentProj = res.projects.find(p => p.id === activeProjectId);
          if (currentProj) {
            const lastLocalSave = apiClient.getLastProjectSaveTimestamp();
            const referenceTime = lastLocalSave || lastLoadedUpdatedAt;
            if (referenceTime && currentProj.updatedAt > referenceTime) {
              setIsDiskChanged(true);
            } else {
              setIsDiskChanged(false);
            }
          }
        }
      } catch (err) {
        console.error('Failed to poll projects for changes', err);
      }
    }, 5000); // Poll every 5 seconds

    return () => clearInterval(interval);
  }, [activeProjectId, lastLoadedUpdatedAt]);

  return {
    projects,
    isDiskChanged,
    setIsDiskChanged,
    activeProjectId,
    activeProjectName,
    isSaving,
    isProjectSelectorOpen,
    isRenameModalOpen,
    tempProjectName,
    queryHistory,
    savedState,
    isDirty,
    loadProjectList,
    loadProject,
    handleNewProject,
    handleCreateNewProject,
    handleRenameProject,
    handleDeleteProject,
    handleSaveProject,
    handleRefreshProject,
    handleConnectionSaved,
    handleClearHistory,
    openRenameModal,
    setTempProjectName,
    setIsProjectSelectorOpen,
    setIsRenameModalOpen,
    setQueryHistory,
    activeProjectIdRef,
    activeProjectNameRef,
    isDiffModalOpen,
    setIsDiffModalOpen,
    handleApplyDiskChanges,
    handleRejectDiskChanges
  };
}
