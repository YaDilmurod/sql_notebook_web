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

interface DiffLine {
  type: 'added' | 'removed' | 'unchanged';
  content: string;
}

function diffLines(oldStr: string, newStr: string): DiffLine[] {
  const oldLines = oldStr.split(/\r?\n/);
  const newLines = newStr.split(/\r?\n/);
  const m = oldLines.length;
  const n = newLines.length;
  
  const dp: number[][] = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));
  
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (oldLines[i - 1] === newLines[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }
  
  let i = m;
  let j = n;
  const result: DiffLine[] = [];
  
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldLines[i - 1] === newLines[j - 1]) {
      result.unshift({ type: 'unchanged', content: oldLines[i - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      result.unshift({ type: 'added', content: newLines[j - 1] });
      j--;
    } else {
      result.unshift({ type: 'removed', content: oldLines[i - 1] });
      i--;
    }
  }
  
  return result;
}

function UnifiedDiffViewer({ localContent, diskContent }: { localContent: string; diskContent: string }) {
  const diff = diffLines(localContent, diskContent);
  
  let localLineNum = 1;
  let diskLineNum = 1;

  return (
    <div className="sqlnb-unified-diff" style={{
      fontFamily: 'var(--font-mono)',
      fontSize: 'var(--text-sm)',
      border: '1px solid var(--border-color)',
      borderRadius: 'var(--border-radius-sm)',
      overflow: 'hidden',
      background: 'var(--bg-surface-inset)',
      color: 'var(--text-main)',
      width: '100%',
      boxSizing: 'border-box'
    }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
        <tbody>
          {diff.map((line, idx) => {
            const bgColor = line.type === 'added' 
              ? 'color-mix(in srgb, var(--success) 12%, transparent)' 
              : line.type === 'removed' 
                ? 'color-mix(in srgb, var(--danger) 12%, transparent)' 
                : 'transparent';
            const numColor = 'var(--text-muted)';
            const sign = line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ';
            const textColor = line.type === 'added' 
              ? 'var(--success)' 
              : line.type === 'removed' 
                ? 'var(--danger)' 
                : 'var(--text-main)';
                
            let displayLocalNum = '';
            let displayDiskNum = '';

            if (line.type === 'added') {
              displayDiskNum = String(diskLineNum++);
            } else if (line.type === 'removed') {
              displayLocalNum = String(localLineNum++);
            } else {
              displayLocalNum = String(localLineNum++);
              displayDiskNum = String(diskLineNum++);
            }

            return (
              <tr key={idx} style={{ backgroundColor: bgColor }} className={`diff-line-${line.type}`}>
                <td style={{
                  width: '45px',
                  userSelect: 'none',
                  textAlign: 'right',
                  paddingRight: '12px',
                  color: numColor,
                  borderRight: '1px solid var(--border-color)',
                  opacity: 0.45,
                  fontSize: 'var(--text-xs)',
                  verticalAlign: 'top',
                  paddingTop: '3px',
                  paddingBottom: '3px',
                  background: 'color-mix(in srgb, var(--bg-app) 3%, transparent)'
                }}>
                  {displayLocalNum}
                </td>
                <td style={{
                  width: '45px',
                  userSelect: 'none',
                  textAlign: 'right',
                  paddingRight: '12px',
                  color: numColor,
                  borderRight: '1px solid var(--border-color)',
                  opacity: 0.45,
                  fontSize: 'var(--text-xs)',
                  verticalAlign: 'top',
                  paddingTop: '3px',
                  paddingBottom: '3px',
                  background: 'color-mix(in srgb, var(--bg-app) 3%, transparent)'
                }}>
                  {displayDiskNum}
                </td>
                <td style={{
                  width: '24px',
                  userSelect: 'none',
                  textAlign: 'center',
                  color: textColor,
                  fontWeight: 600,
                  verticalAlign: 'top',
                  paddingTop: '3px',
                  paddingBottom: '3px',
                  fontSize: 'var(--text-md)'
                }}>
                  {sign}
                </td>
                <td style={{
                  paddingLeft: '10px',
                  color: textColor,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all',
                  verticalAlign: 'top',
                  paddingTop: '3px',
                  paddingBottom: '3px'
                }}>
                  {line.content || ' '}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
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
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: 'var(--text-sm)' }}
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
          background: 'color-mix(in srgb, var(--warning) 8%, transparent)',
          border: '1px solid color-mix(in srgb, var(--warning) 25%, transparent)',
          borderRadius: 'var(--border-radius-sm)',
          alignItems: 'flex-start'
        }}>
          <AlertTriangle size={18} style={{ color: 'var(--warning)', marginTop: '2px', flexShrink: 0 }} />
          <div style={{ fontSize: 'var(--text-md)', lineHeight: 1.5, color: 'var(--text-main)' }}>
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
            <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Project Name Changed
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <FileCode size={15} style={{ color: 'var(--text-subtle)' }} />
              <span style={{ 
                textDecoration: 'line-through', 
                color: 'var(--text-muted)', 
                background: 'color-mix(in srgb, var(--danger) 10%, transparent)', 
                padding: '2px 6px', 
                borderRadius: 'var(--border-radius-sm)',
                fontSize: 'var(--text-md)'
              }}>
                {localName}
              </span>
              <ArrowRight size={14} style={{ color: 'var(--text-muted)' }} />
              <span style={{ 
                color: 'var(--success)', 
                background: 'color-mix(in srgb, var(--success) 10%, transparent)', 
                padding: '2px 8px', 
                borderRadius: 'var(--border-radius-sm)',
                fontWeight: 600,
                fontSize: 'var(--text-md)'
              }}>
                {diskProject?.name}
              </span>
            </div>
          </div>
        )}

        {/* Cell Diffs Section */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Cell Differences ({cellDiffs.filter(d => d.type !== 'unchanged').length} changes)
          </span>

          {!hasChanges && (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-surface-inset)', borderRadius: 'var(--border-radius-sm)', border: '1px solid var(--border-color)', fontStyle: 'italic', fontSize: 'var(--text-md)' }}>
              No visual differences detected between local workspace and file on disk.
            </div>
          )}

          {hasChanges && visibleDiffs.length === 0 && (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-surface-inset)', borderRadius: 'var(--border-radius-sm)', border: '1px dashed var(--border-color)', fontStyle: 'italic', fontSize: 'var(--text-md)' }}>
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
              borderColor = 'color-mix(in srgb, var(--success) 30%, transparent)';
              badgeBg = 'color-mix(in srgb, var(--success) 10%, transparent)';
              badgeColor = 'var(--success)';
              badgeText = '+ Added on Disk';
            } else if (diff.type === 'deleted') {
              borderColor = 'color-mix(in srgb, var(--danger) 30%, transparent)';
              badgeBg = 'color-mix(in srgb, var(--danger) 10%, transparent)';
              badgeColor = 'var(--danger)';
              badgeText = '- Deleted on Disk';
            } else if (diff.type === 'modified') {
              borderColor = 'color-mix(in srgb, var(--warning) 30%, transparent)';
              badgeBg = 'color-mix(in srgb, var(--warning) 10%, transparent)';
              badgeColor = 'var(--warning)';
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
                    <span style={{ fontSize: 'var(--text-md)', fontWeight: 600, color: 'var(--text-main)' }}>
                      Cell #{index + 1} ({diff.cellType.toUpperCase()})
                    </span>
                    {diff.name && (
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', background: 'var(--bg-surface-hover)', padding: '1px 6px', borderRadius: 'var(--border-radius-sm)' }}>
                        {diff.name}
                      </span>
                    )}
                  </div>
                  <span style={{
                    fontSize: 'var(--text-xs)',
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: 'var(--border-radius-sm)',
                    background: badgeBg,
                    color: badgeColor
                  }}>
                    {badgeText}
                  </span>
                </div>

                {/* Diff Item Body */}
                {isExpanded && (
                  <div style={{ padding: '12px', background: 'var(--bg-surface)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <UnifiedDiffViewer 
                      localContent={diff.type === 'added' ? '' : (diff.localContent || '')} 
                      diskContent={diff.type === 'deleted' ? '' : (diff.diskContent || '')} 
                    />
                    {diff.type === 'modified' && diff.localName !== diff.diskName && (
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: '4px' }}>
                        Cell Name: <span style={{ textDecoration: 'line-through', color: 'var(--danger)' }}>"{diff.localName || ''}"</span>
                        <ArrowRight size={12} style={{ display: 'inline', margin: '0 6px', verticalAlign: 'middle' }} />
                        <span style={{ color: 'var(--success)', fontWeight: 600 }}>"{diff.diskName || ''}"</span>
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
