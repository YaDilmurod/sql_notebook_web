import React, { useState } from 'react';
import Modal from '../ui/Modal';
import { highlightSql } from '../cells/sqlHighlighter';
import { SPINNER_SVG } from '../ui-utils';

interface DdlModalProps {
  tableName: string;
  tableType: string;
  schemaName: string;
  ddl?: string;
  error?: string;
  isLoading: boolean;
  onClose: () => void;
}

const COPY_SVG = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 6 }}>
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
  </svg>
);

const CHECK_SVG = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 6 }}>
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);

const DDL_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="16 18 22 12 16 6"/>
    <polyline points="8 6 2 12 8 18"/>
  </svg>
);

const DdlModal: React.FC<DdlModalProps> = ({
  tableName,
  tableType,
  schemaName,
  ddl,
  error,
  isLoading,
  onClose
}) => {
  const [copied, setCopied] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const handleCopy = () => {
    if (!ddl) return;
    navigator.clipboard.writeText(ddl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const typeLabel = tableType === 'materialized_view' 
    ? 'Materialized View' 
    : tableType === 'table' 
      ? 'Table' 
      : 'View';

  const copyButton = ddl && !error && !isLoading ? (
    <button 
      onClick={handleCopy}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ 
        display: 'flex', 
        alignItems: 'center', 
        gap: '6px',
        padding: '0 12px', 
        height: '28px',
        border: '1px solid',
        borderColor: copied 
          ? 'var(--success)' 
          : isHovered 
            ? 'var(--primary)' 
            : 'var(--border-color)',
        borderRadius: 'var(--border-radius-sm)',
        background: copied 
          ? 'transparent' 
          : isHovered 
            ? 'var(--primary-light)' 
            : 'transparent',
        color: copied 
          ? 'var(--success)' 
          : isHovered
            ? 'var(--text-main)'
            : 'var(--text-muted)',
        cursor: 'pointer',
        fontSize: 'var(--text-sm)',
        fontWeight: 500,
        fontFamily: 'var(--font-sans)',
        transition: 'all 0.15s ease',
        outline: 'none',
      }}
    >
      {copied ? CHECK_SVG : COPY_SVG}
      {copied ? 'Copied!' : 'Copy DDL'}
    </button>
  ) : null;


  return (
    <Modal
      id="ddl-view"
      title={tableName}
      subtitle={`${typeLabel} • ${schemaName}`}
      icon={DDL_ICON}
      isOpen={true}
      size="lg"
      onClose={onClose}
      headerRight={copyButton}
    >
      {isLoading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '200px', gap: '8px', color: 'var(--text-muted)' }}>
          {SPINNER_SVG} Loading DDL...
        </div>
      ) : error ? (
        <div style={{ color: 'var(--danger)', fontFamily: 'var(--font-mono)', fontSize: 'var(--text-md)', padding: '12px' }}>
          {error}
        </div>
      ) : ddl ? (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <pre 
            style={{ 
              margin: 0,
              padding: '16px',
              background: 'var(--bg-surface-inset)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--border-radius-md)',
              fontFamily: 'var(--font-mono)',
              fontSize: 'var(--text-md)',
              lineHeight: '1.6',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              overflow: 'auto',
              maxHeight: '50vh'
            }}
          >
            {highlightSql(ddl)}
          </pre>
        </div>
      ) : (
        <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', padding: '12px' }}>
          No DDL definition found.
        </div>
      )}
    </Modal>
  );
};

export default DdlModal;
