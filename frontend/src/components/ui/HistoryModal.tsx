import React, { useState, useEffect, useRef, useMemo } from 'react';
import Modal from './Modal';
import { Search, Copy, Check, Plus, Trash2, AlertCircle, CheckCircle2, X } from 'lucide-react';

export interface HistoryEntry {
  id: string;
  cellId?: string;
  query: string;
  rowCount: number;
  datetime: string; // ISO string
  status: 'success' | 'error';
  errorMessage?: string;
}

// Memoized History Item to prevent list re-render lag during search input keystrokes
const HistoryItem = React.memo(({
  item,
  onCopy,
  isCopied,
  onInsert,
  formatDatetime
}: {
  item: HistoryEntry;
  onCopy: (id: string, query: string) => void;
  isCopied: boolean;
  onInsert: (query: string) => void;
  formatDatetime: (iso: string) => string;
}) => {
  return (
    <div
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--border-radius-md)',
        padding: '12px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        transition: 'border-color 0.2s ease',
      }}
      className="history-item-card"
    >
      {/* Header info */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {item.status === 'success' ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: 'var(--text-xs)',
                fontWeight: 600,
                color: 'var(--success)',
                background: 'var(--success-light)',
                padding: '2px 8px',
                borderRadius: 'var(--border-radius-lg)'
              }}
            >
              <CheckCircle2 size={12} />
              SUCCESS
            </span>
          ) : (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: 'var(--text-xs)',
                fontWeight: 600,
                color: 'var(--danger)',
                background: 'var(--danger-light)',
                padding: '2px 8px',
                borderRadius: 'var(--border-radius-lg)'
              }}
            >
              <AlertCircle size={12} />
              ERROR
            </span>
          )}

          {item.status === 'success' && (
            <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', fontWeight: 500 }}>
              {item.rowCount} row{item.rowCount !== 1 ? 's' : ''}
            </span>
          )}
        </div>

        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-subtle)' }}>
          {formatDatetime(item.datetime)}
        </span>
      </div>

      {/* SQL display */}
      <div style={{ position: 'relative' }}>
        <pre
          style={{
            margin: 0,
            padding: '10px 12px',
            background: 'var(--bg-surface-inset)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--border-radius-sm)',
            overflowX: 'auto',
            fontFamily: 'var(--font-mono)',
            fontSize: 'var(--text-sm)',
            color: 'var(--text-main)',
            whiteSpace: 'pre-wrap',
            maxHeight: '150px',
          }}
        >
          <code>{item.query}</code>
        </pre>
      </div>

      {/* Error message detail */}
      {item.status === 'error' && item.errorMessage && (
        <div
          style={{
            color: 'var(--danger)',
            fontSize: 'var(--text-sm)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '6px',
            background: 'var(--danger-light)',
            opacity: 0.9,
            padding: '8px 12px',
            borderRadius: 'var(--border-radius-sm)',
            marginTop: '2px'
          }}
        >
          <AlertCircle size={14} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span style={{ wordBreak: 'break-all' }}>{item.errorMessage}</span>
        </div>
      )}

      {/* Actions row */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
        <button
          className="btn-action"
          onClick={() => onCopy(item.id, item.query)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: 'var(--text-sm)',
            padding: '4px 8px',
            borderRadius: 'var(--border-radius-sm)',
            width: '80px', // Fixed width to prevent layout shift when changing from Copy -> Copied
            justifyContent: 'center'
          }}
          title="Copy query text to clipboard"
        >
          {isCopied ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
          {isCopied ? 'Copied' : 'Copy'}
        </button>

        <button
          className="btn-action"
          onClick={() => onInsert(item.query)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: 'var(--text-sm)',
            padding: '4px 8px',
            borderRadius: 'var(--border-radius-sm)'
          }}
          title="Insert query as a new Cell in the notebook"
        >
          <Plus size={13} />
          Insert Cell
        </button>
      </div>
    </div>
  );
});

HistoryItem.displayName = 'HistoryItem';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  history: HistoryEntry[];
  onInsertQueryAsCell: (query: string) => void;
  onClearHistory: () => void;
}

const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen,
  onClose,
  history,
  onInsertQueryAsCell,
  onClearHistory,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'error'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [displayLimit, setDisplayLimit] = useState(30);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Auto-focus search input when modal opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    }
  }, [isOpen]);

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [prevSearch, setPrevSearch] = useState('');
  const [prevStatusFilter, setPrevStatusFilter] = useState<'all' | 'success' | 'error'>('all');

  // Reset inputs when modal is opened/closed
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setInputValue('');
      setSearch('');
      setDisplayLimit(30);
    }
  }

  // Reset display limit when query/filter changes
  if (search !== prevSearch || statusFilter !== prevStatusFilter) {
    setPrevSearch(search);
    setPrevStatusFilter(statusFilter);
    setDisplayLimit(30);
  }

  // Debounce search input value updates
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearch(inputValue);
    }, 150);
    return () => clearTimeout(handler);
  }, [inputValue]);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId(null);
    }, 2000);
  };

  const formatDatetime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      const now = new Date();

      const dDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const dNow = new Date(now.getFullYear(), now.getMonth(), now.getDate());

      const diffTime = dNow.getTime() - dDate.getTime();
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

      const timeStr = date.toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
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
          second: '2-digit',
        });
      }
    } catch {
      return 'Unknown date';
    }
  };

  // Filter history entries
  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      const matchesSearch = item.query.toLowerCase().includes(search.toLowerCase().trim());
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'success' && item.status === 'success') ||
        (statusFilter === 'error' && item.status === 'error');
      return matchesSearch && matchesStatus;
    });
  }, [history, search, statusFilter]);

  // Paginated/visible history entries to avoid massive DOM rendering lag
  const visibleHistory = useMemo(() => {
    return filteredHistory.slice(0, displayLimit);
  }, [filteredHistory, displayLimit]);

  if (!isOpen) return null;

  return (
    <Modal
      id="history-selector"
      isOpen={isOpen}
      onClose={onClose}
      title="Execution History"
      size="lg"
      headerRight={
        history.length > 0 && (
          <button
            className="btn-action"
            onClick={onClearHistory}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              color: 'var(--danger)',
              border: '1px solid var(--danger-light)',
              padding: '4px 8px',
              fontSize: 'var(--text-sm)',
              borderRadius: 'var(--border-radius-sm)',
            }}
            title="Clear run history"
          >
            <Trash2 size={12} />
            Clear History
          </button>
        )
      }
    >
      <div className="history-modal-container" style={{ display: 'flex', flexDirection: 'column', gap: '16px', height: '60vh', minHeight: '400px' }}>
        {/* Filters bar */}
        <div
          className="history-filters"
          style={{
            display: 'flex',
            gap: '12px',
            alignItems: 'center',
            borderBottom: '1px solid var(--border-color)',
            paddingBottom: '16px',
            flexWrap: 'wrap'
          }}
        >
          {/* Search Box */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'var(--bg-surface-inset)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--border-radius-sm)',
              padding: '6px 10px',
              width: '320px', // Fixed width to prevent layout shift of other elements in filters bar
              flexShrink: 0
            }}
          >
            <Search size={14} color="var(--text-muted)" />
            <input // ignore-reusable
              ref={searchInputRef}
              type="text"
              placeholder="Search history by query..."
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-main)',
                fontSize: 'var(--text-md)',
                outline: 'none',
                width: '100%',
              }}
            />
            {inputValue && (
              <button
                onClick={() => {
                  setInputValue('');
                  setSearch('');
                }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: 0 }}
              >
                <X size={14} color="var(--text-muted)" />
              </button>
            )}
          </div>

          {/* Status filter tabs */}
          <div style={{ display: 'flex', background: 'var(--bg-surface-inset)', borderRadius: 'var(--border-radius-sm)', padding: '2px', border: '1px solid var(--border-color)' }}>
            {(['all', 'success', 'error'] as const).map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                style={{
                  background: statusFilter === status ? 'var(--bg-surface)' : 'transparent',
                  border: 'none',
                  color: statusFilter === status ? 'var(--text-main)' : 'var(--text-muted)',
                  padding: '4px 12px',
                  borderRadius: 'calc(var(--border-radius-sm) - 2px)',
                  fontSize: 'var(--text-sm)',
                  cursor: 'pointer',
                  fontWeight: 500, // Keep constant font weight to avoid button layout shift when active
                  textTransform: 'capitalize',
                  transition: 'all 0.15s ease',
                }}
              >
                {status}
              </button>
            ))}
          </div>

          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginLeft: 'auto' }}>
            {filteredHistory.length} of {history.length} runs
          </div>
        </div>

        {/* History List */}
        {history.length === 0 ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              flex: 1,
              color: 'var(--text-muted)',
              gap: '8px'
            }}
          >
            <AlertCircle size={48} style={{ opacity: 0.2 }} />
            <span style={{ fontSize: 'var(--text-base)', fontWeight: 500 }}>No execution history yet</span>
            <span style={{ fontSize: 'var(--text-sm)', opacity: 0.7 }}>Run SQL script cells inside the project to build history.</span>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              flex: 1,
              color: 'var(--text-muted)',
              gap: '8px'
            }}
          >
            <Search size={48} style={{ opacity: 0.2 }} />
            <span style={{ fontSize: 'var(--text-base)', fontWeight: 500 }}>No matching history records</span>
            <span style={{ fontSize: 'var(--text-sm)', opacity: 0.7 }}>Try adjusting your search query or filters.</span>
          </div>
        ) : (
          <div
            className="history-list"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              flex: 1,
              overflowY: 'auto',
              paddingRight: '4px',
              scrollbarGutter: 'stable' // Keeps scrollbar space reserved to prevent layout shifting
            }}
          >
            {visibleHistory.map((item) => (
              <HistoryItem
                key={item.id}
                item={item}
                onCopy={handleCopy}
                isCopied={copiedId === item.id}
                onInsert={onInsertQueryAsCell}
                formatDatetime={formatDatetime}
              />
            ))}

            {filteredHistory.length > displayLimit && (
              <button
                onClick={() => setDisplayLimit(prev => prev + 30)}
                className="btn-action"
                style={{
                  margin: '12px auto 4px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  fontSize: 'var(--text-sm)',
                  borderRadius: 'var(--border-radius-sm)',
                  fontWeight: 500,
                  alignSelf: 'center'
                }}
              >
                Load More ({filteredHistory.length - displayLimit} remaining)
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default HistoryModal;
