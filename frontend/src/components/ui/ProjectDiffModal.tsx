import { useState, useEffect } from 'react';
import Modal from './Modal';
import { apiClient } from '../../api/client';
import type { Project } from '../../api/client';
import type { CellData } from '../../types';
import { GitPullRequest, ArrowRight, Check, X, FileCode, ChevronDown, ChevronRight, AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

interface ProjectDiffModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  localCells: CellData[];
  localName: string;
  onApply: (diskProject: Project) => void;
  onReject: (diskProject: Project) => void;
}

interface CellDiff {
  id: string;
  type: 'added' | 'deleted' | 'modified' | 'unchanged';
  cellType: string;
  name?: string;
  localContent?: string;
  diskContent?: string;
  localName?: string;
  diskName?: string;
}

export default function ProjectDiffModal({
  isOpen,
  onClose,
  projectId,
  localCells,
  localName,
  onApply,
  onReject
}: ProjectDiffModalProps) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [diskProject, setDiskProject] = useState<Project | null>(null);
  const [cellDiffs, setCellDiffs] = useState<CellDiff[]>([]);
  const [expandedCells, setExpandedCells] = useState<Record<string, boolean>>({});
  const [showUnchanged, setShowUnchanged] = useState(false);

  useEffect(() => {
    if (!isOpen || !projectId) return;

    const fetchDiskProject = async () => {
      setLoading(true);
      try {
        const res = await apiClient.getProject(projectId);
        if (res.success && res.project) {
          setDiskProject(res.project);
          computeDiff(res.project.cells);
        } else {
          toast.error(res.error || 'Failed to fetch project details from disk');
          onClose();
        }
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        toast.error('Error fetching project from disk: ' + error.message);
        onClose();
      } finally {
        setLoading(false);
      }
    };

    fetchDiskProject();
  }, [isOpen, projectId]);

  const computeDiff = (diskCells: CellData[]) => {
    const diffs: CellDiff[] = [];
    const localMap = new Map(localCells.map(c => [c.id, c]));
    const diskMap = new Map(diskCells.map(c => [c.id, c]));

    // 1. Process cells in order of appearance on disk
    diskCells.forEach(diskCell => {
      const localCell = localMap.get(diskCell.id);
      if (!localCell) {
        diffs.push({
          id: diskCell.id,
          type: 'added',
          cellType: diskCell.type,
          name: diskCell.name,
          diskContent: diskCell.content,
          diskName: diskCell.name
        });
      } else {
        const contentChanged = localCell.content !== diskCell.content;
        const nameChanged = (localCell.name || '') !== (diskCell.name || '');
        const typeChanged = localCell.type !== diskCell.type;

        if (contentChanged || nameChanged || typeChanged) {
          diffs.push({
            id: diskCell.id,
            type: 'modified',
            cellType: diskCell.type,
            name: diskCell.name || localCell.name,
            localContent: localCell.content,
            diskContent: diskCell.content,
            localName: localCell.name,
            diskName: diskCell.name
          });
        } else {
          diffs.push({
            id: diskCell.id,
            type: 'unchanged',
            cellType: diskCell.type,
            name: diskCell.name,
            localContent: localCell.content,
            diskContent: diskCell.content
          });
        }
      }
    });

    // 2. Identify deleted cells (exist locally but not on disk)
    localCells.forEach(localCell => {
      if (!diskMap.has(localCell.id)) {
        diffs.push({
          id: localCell.id,
          type: 'deleted',
          cellType: localCell.type,
          name: localCell.name,
          localContent: localCell.content,
          localName: localCell.name
        });
      }
    });

    setCellDiffs(diffs);

    // Initialize modified, added, and deleted cells as expanded by default
    const initialExpanded: Record<string, boolean> = {};
    diffs.forEach(d => {
      if (d.type !== 'unchanged') {
        initialExpanded[d.id] = true;
      }
    });
    setExpandedCells(initialExpanded);
  };

  const toggleExpand = (id: string) => {
    setExpandedCells(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const hasChanges = cellDiffs.some(d => d.type !== 'unchanged') || (diskProject && diskProject.name !== localName);

  if (loading) {
    return (
      <Modal id="project-diff-loading" title="Comparing Workspace with Disk" isOpen={isOpen} onClose={onClose} size="lg">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '250px', gap: '12px', color: 'var(--text-muted)' }}>
          <div className="spin" style={{ width: '28px', height: '28px', border: '3px solid var(--border-color)', borderTopColor: 'var(--primary)', borderRadius: '50%' }} />
          <span>Fetching file changes from disk...</span>
        </div>
      </Modal>
    );
  }

  const nameChanged = diskProject && diskProject.name !== localName;

  const visibleDiffs = showUnchanged ? cellDiffs : cellDiffs.filter(d => d.type !== 'unchanged');

  return (
    <Modal
      id="project-diff"
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <GitPullRequest size={18} style={{ color: 'var(--warning)' }} />
          <span>Sync Workspace with File on Disk</span>
        </div>
      }
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      footer={
        <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
          <button 
            className="btn-action" 
            onClick={() => showUnchanged ? setShowUnchanged(false) : setShowUnchanged(true)}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}
          >
            {showUnchanged ? <EyeOff size={14} /> : <Eye size={14} />}
            {showUnchanged ? 'Hide Unchanged Cells' : 'Show Unchanged Cells'}
          </button>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button className="conn-modal-cancel-btn" onClick={onClose}>
              Cancel
            </button>
            <button 
              className="btn-action" 
              onClick={() => diskProject && onReject(diskProject)}
              style={{ borderColor: 'var(--danger)', color: 'var(--danger)', background: 'transparent' }}
              title="Ignore disk file version and keep editing current workspace cells"
            >
              <X size={14} style={{ marginRight: '4px' }} />
              Reject Disk Changes (Keep Local)
            </button>
            <button 
              className="btn-primary" 
              onClick={() => diskProject && onApply(diskProject)}
              title="Reload current workspace cells using details stored on disk"
            >
              <Check size={14} style={{ marginRight: '4px' }} />
              Apply Disk Changes (Reload File)
            </button>
          </div>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxHeight: '65vh', overflowY: 'auto', paddingRight: '4px' }}>
        
        {/* Warning Header Banner */}
        <div style={{
          display: 'flex',
          gap: '12px',
          padding: '12px 16px',
          background: 'rgba(245, 158, 11, 0.08)',
          border: '1px solid rgba(245, 158, 11, 0.25)',
          borderRadius: 'var(--border-radius-sm)',
          alignItems: 'flex-start'
        }}>
          <AlertTriangle size={18} style={{ color: 'var(--warning)', marginTop: '2px', flexShrink: 0 }} />
          <div style={{ fontSize: '13px', lineHeight: 1.5, color: 'var(--text-main)' }}>
            <strong>Workspace Sync Alert:</strong> The project file was modified externally on disk. Compare the differences below. You can overwrite your current screen with the disk file, or reject the disk changes to keep your current view.
          </div>
        </div>

        {/* Name Change Section */}
        {nameChanged && (
          <div style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            gap: '8px', 
            padding: '12px', 
            background: 'var(--bg-surface-inset)', 
            borderRadius: 'var(--border-radius-sm)', 
            border: '1px solid var(--border-color)' 
          }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Project Name Changed
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <FileCode size={15} style={{ color: 'var(--text-subtle)' }} />
              <span style={{ 
                textDecoration: 'line-through', 
                color: 'var(--text-muted)', 
                background: 'rgba(239, 68, 68, 0.1)', 
                padding: '2px 6px', 
                borderRadius: '3px',
                fontSize: '13px'
              }}>
                {localName}
              </span>
              <ArrowRight size={14} style={{ color: 'var(--text-muted)' }} />
              <span style={{ 
                color: 'var(--success)', 
                background: 'rgba(16, 185, 129, 0.1)', 
                padding: '2px 8px', 
                borderRadius: '3px',
                fontWeight: 600,
                fontSize: '13px'
              }}>
                {diskProject?.name}
              </span>
            </div>
          </div>
        )}

        {/* Cell Diffs Section */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Cell Differences ({cellDiffs.filter(d => d.type !== 'unchanged').length} changes)
          </span>

          {!hasChanges && (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-surface-inset)', borderRadius: 'var(--border-radius-sm)', border: '1px solid var(--border-color)', fontStyle: 'italic', fontSize: '13px' }}>
              No visual differences detected between local workspace and file on disk.
            </div>
          )}

          {hasChanges && visibleDiffs.length === 0 && (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-surface-inset)', borderRadius: 'var(--border-radius-sm)', border: '1px dashed var(--border-color)', fontStyle: 'italic', fontSize: '13px' }}>
              All differences are in unchanged cells. Use the "Show Unchanged Cells" button to inspect.
            </div>
          )}

          {visibleDiffs.map((diff, index) => {
            const isExpanded = !!expandedCells[diff.id];
            
            // Determine border color, badge text, and colors based on diff type
            let borderColor = 'var(--border-color)';
            let badgeBg = 'var(--bg-surface-hover)';
            let badgeColor = 'var(--text-muted)';
            let badgeText = 'Unchanged';

            if (diff.type === 'added') {
              borderColor = 'rgba(16, 185, 129, 0.3)';
              badgeBg = 'rgba(16, 185, 129, 0.1)';
              badgeColor = '#34d399';
              badgeText = '+ Added on Disk';
            } else if (diff.type === 'deleted') {
              borderColor = 'rgba(239, 68, 68, 0.3)';
              badgeBg = 'rgba(239, 68, 68, 0.1)';
              badgeColor = '#f87171';
              badgeText = '- Deleted on Disk';
            } else if (diff.type === 'modified') {
              borderColor = 'rgba(245, 158, 11, 0.3)';
              badgeBg = 'rgba(245, 158, 11, 0.1)';
              badgeColor = '#fbbf24';
              badgeText = 'Modified';
            }

            return (
              <div 
                key={diff.id} 
                style={{ 
                  border: `1px solid ${borderColor}`,
                  borderRadius: 'var(--border-radius-sm)',
                  background: 'var(--bg-surface)',
                  overflow: 'hidden',
                  transition: 'border-color 0.15s ease'
                }}
              >
                {/* Diff Item Header */}
                <div 
                  onClick={() => toggleExpand(diff.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    background: 'var(--bg-surface-inset)',
                    cursor: 'pointer',
                    userSelect: 'none',
                    borderBottom: isExpanded ? `1px solid ${borderColor}` : 'none'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {isExpanded ? <ChevronDown size={14} style={{ color: 'var(--text-muted)' }} /> : <ChevronRight size={14} style={{ color: 'var(--text-muted)' }} />}
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                      Cell #{index + 1} ({diff.cellType.toUpperCase()})
                    </span>
                    {diff.name && (
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', background: 'var(--bg-surface-hover)', padding: '1px 6px', borderRadius: '3px' }}>
                        {diff.name}
                      </span>
                    )}
                  </div>
                  <span style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: '4px',
                    background: badgeBg,
                    color: badgeColor
                  }}>
                    {badgeText}
                  </span>
                </div>

                {/* Diff Item Body */}
                {isExpanded && (
                  <div style={{ padding: '12px', background: 'var(--bg-surface)' }}>
                    
                    {/* Added Cell Content */}
                    {diff.type === 'added' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>Content on Disk</span>
                        <pre style={{
                          margin: 0,
                          padding: '10px',
                          background: 'rgba(16, 185, 129, 0.05)',
                          border: '1px solid rgba(16, 185, 129, 0.15)',
                          borderRadius: '4px',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '12px',
                          color: '#a7f3d0',
                          overflowX: 'auto',
                          whiteSpace: 'pre-wrap'
                        }}>
                          {diff.diskContent || <em style={{ color: 'var(--text-muted)' }}>[Empty Cell]</em>}
                        </pre>
                      </div>
                    )}

                    {/* Deleted Cell Content */}
                    {diff.type === 'deleted' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>Content in Workspace (Will be removed)</span>
                        <pre style={{
                          margin: 0,
                          padding: '10px',
                          background: 'rgba(239, 68, 68, 0.05)',
                          border: '1px solid rgba(239, 68, 68, 0.15)',
                          borderRadius: '4px',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '12px',
                          color: '#fca5a5',
                          overflowX: 'auto',
                          whiteSpace: 'pre-wrap',
                          textDecoration: 'line-through'
                        }}>
                          {diff.localContent || <em style={{ color: 'var(--text-muted)' }}>[Empty Cell]</em>}
                        </pre>
                      </div>
                    )}

                    {/* Modified Cell Side-by-Side Content */}
                    {diff.type === 'modified' && (
                      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                        
                        {/* Local (Current) Column */}
                        <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <span style={{ fontSize: '11px', color: '#f87171', fontWeight: 600 }}>Local (Current Screen)</span>
                          <pre style={{
                            margin: 0,
                            padding: '10px',
                            background: 'rgba(239, 68, 68, 0.04)',
                            border: '1px solid rgba(239, 68, 68, 0.15)',
                            borderRadius: '4px',
                            fontFamily: 'var(--font-mono)',
                            fontSize: '12px',
                            color: '#fca5a5',
                            overflowX: 'auto',
                            whiteSpace: 'pre-wrap',
                            minHeight: '80px'
                          }}>
                            {diff.localContent || <em style={{ color: 'var(--text-muted)' }}>[Empty Cell]</em>}
                          </pre>
                          {diff.localName !== diff.diskName && (
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              Cell Name: <span style={{ textDecoration: 'line-through', color: '#f87171' }}>"{diff.localName || ''}"</span>
                            </span>
                          )}
                        </div>

                        {/* Disk (Incoming) Column */}
                        <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <span style={{ fontSize: '11px', color: '#34d399', fontWeight: 600 }}>Disk (Incoming File)</span>
                          <pre style={{
                            margin: 0,
                            padding: '10px',
                            background: 'rgba(16, 185, 129, 0.04)',
                            border: '1px solid rgba(16, 185, 129, 0.15)',
                            borderRadius: '4px',
                            fontFamily: 'var(--font-mono)',
                            fontSize: '12px',
                            color: '#a7f3d0',
                            overflowX: 'auto',
                            whiteSpace: 'pre-wrap',
                            minHeight: '80px'
                          }}>
                            {diff.diskContent || <em style={{ color: 'var(--text-muted)' }}>[Empty Cell]</em>}
                          </pre>
                          {diff.localName !== diff.diskName && (
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              Cell Name: <span style={{ color: '#34d399', fontWeight: 600 }}>"{diff.diskName || ''}"</span>
                            </span>
                          )}
                        </div>

                      </div>
                    )}

                    {/* Unchanged Cell Content */}
                    {diff.type === 'unchanged' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>Identical Content</span>
                        <pre style={{
                          margin: 0,
                          padding: '10px',
                          background: 'var(--bg-surface-inset)',
                          border: '1px solid var(--border-color)',
                          borderRadius: '4px',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '12px',
                          color: 'var(--text-subtle)',
                          overflowX: 'auto',
                          whiteSpace: 'pre-wrap'
                        }}>
                          {diff.diskContent || <em style={{ color: 'var(--text-muted)' }}>[Empty Cell]</em>}
                        </pre>
                      </div>
                    )}

                  </div>
                )}
              </div>
            );
          })}
        </div>

      </div>
    </Modal>
  );
}
