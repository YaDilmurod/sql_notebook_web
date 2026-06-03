import React, { useState, useEffect, useRef, useMemo } from 'react';
import Modal from './Modal';
import { Search, FileCode2, Calendar, Plus, X, Trash2 } from 'lucide-react';

export interface ProjectMetadata {
  id: string;
  name: string;
  updatedAt: number;
}

interface ProjectSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: ProjectMetadata[];
  onSelectProject: (id: string) => void;
  onCreateNewProject: () => void;
  onDeleteProject: (id: string, name: string) => void;
}

const ProjectSelectorModal: React.FC<ProjectSelectorModalProps> = ({
  isOpen,
  onClose,
  projects,
  onSelectProject,
  onCreateNewProject,
  onDeleteProject,
}) => {
  const [search, setSearch] = useState('');

  const searchInputRef = useRef<HTMLInputElement>(null);

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setSearch('');
    }
  }

  // Auto-focus search input when modal opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    }
  }, [isOpen]);

  // Filter and sort projects by name
  const filteredProjects = useMemo(() => {
    const sorted = [...projects].sort((a, b) => 
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })
    );
    const q = search.toLowerCase().trim();
    if (!q) return sorted;
    return sorted.filter((p) => p.name.toLowerCase().includes(q));
  }, [search, projects]);

  // Keyboard Enter handler to open the first filtered project
  useEffect(() => {
    if (!isOpen || filteredProjects.length === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onSelectProject(filteredProjects[0].id);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, filteredProjects, onSelectProject]);

  const formatDatetime = (timestamp: number) => {
    try {
      const date = new Date(timestamp);
      const now = new Date();
      
      const dDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const dNow = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      
      const diffTime = dNow.getTime() - dDate.getTime();
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
      
      const timeStr = date.toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
      });

      if (diffDays === 0) {
        return `Today at ${timeStr}`;
      } else if (diffDays === 1) {
        return `Yesterday at ${timeStr}`;
      } else {
        return date.toLocaleString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    } catch {
      return 'Unknown date';
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      id="project-selector"
      isOpen={isOpen}
      onClose={onClose}
      title="Open Project"
      size="md"
    >
      <div className="project-selector-container">
        {/* Search Bar */}
        <div className="project-search-container">
          <Search size={16} color="var(--text-muted)" />
          <input // ignore-reusable
            ref={searchInputRef}
            type="text"
            className="project-search-input"
            placeholder="Search projects (Use Arrow keys to navigate, Enter to open)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex' }}
            >
              <X size={16} color="var(--text-muted)" />
            </button>
          )}
        </div>

        {/* Projects List */}
        {filteredProjects.length === 0 ? (
          <div className="project-empty-state">
            <FileCode2 size={48} style={{ opacity: 0.2 }} />
            <span>No projects found matching "{search}"</span>
          </div>
        ) : (
          <div className="project-list">
            {filteredProjects.map((p) => {
              return (
                 <div
                  key={p.id}
                  className="project-item"
                >
                  <div className="project-info-left">
                    <span className="project-icon">
                      <FileCode2 size={16} />
                    </span>
                    <span className="project-name" title={p.name}>
                      {p.name}
                    </span>
                  </div>
                  <div className="project-info-right">
                    <Calendar size={12} />
                    <span>Saved: {formatDatetime(p.updatedAt)}</span>
                    <button
                      className="btn-primary"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectProject(p.id);
                      }}
                      style={{
                        padding: '4px 10px',
                        fontSize: 'var(--text-sm)',
                        borderRadius: 'var(--border-radius-sm)',
                        cursor: 'pointer',
                        marginLeft: '8px'
                      }}
                      title="Open Project"
                    >
                      Open
                    </button>
                    <button
                      className="project-delete-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteProject(p.id, p.name);
                      }}
                      title="Delete Project"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer actions */}
        <div className="project-selector-footer">
          <button
            className="btn-action"
            onClick={onCreateNewProject}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={14} />
            Create New Project
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default React.memo(ProjectSelectorModal);
