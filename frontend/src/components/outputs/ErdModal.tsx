import React, { useEffect, useRef, useState, useMemo } from 'react';
import Modal from '../ui/Modal';
import { renderErd, destroyErd } from './erd-renderer';
import type { FkRelation } from './erd-renderer';
import Dropdown, { type DropdownOption } from '../ui/Dropdown';
import type { SchemaTable } from '../../api/client';
import { SPINNER_SVG } from '../ui-utils';

interface ErdModalProps {
  tables: SchemaTable[];
  foreignKeys: FkRelation[];
  loading?: boolean;
  onClose: () => void;
}

const ErdModal: React.FC<ErdModalProps> = ({ tables, foreignKeys, loading, onClose }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const erdControllerRef = useRef<{ updateSchema: (schema: string) => void } | null>(null);

  // Get base tables and all unique schemas
  const schemas = useMemo(() => {
    const baseTables = tables.filter(t => t.tableType === 'table');
    return Array.from(new Set(baseTables.map(t => t.schema))).sort();
  }, [tables]);

  const showSchemaSelector = schemas.length > 1;

  const defaultSchema = useMemo(() => {
    return schemas.includes('public') ? 'public' : (schemas.length > 0 ? schemas[0] : 'all');
  }, [schemas]);

  const [prevDefaultSchema, setPrevDefaultSchema] = useState<string>(defaultSchema);
  const [selectedSchema, setSelectedSchema] = useState<string>(defaultSchema);

  if (defaultSchema !== prevDefaultSchema) {
    setPrevDefaultSchema(defaultSchema);
    setSelectedSchema(defaultSchema);
  }

  // Create refs to read from during effect to avoid re-rendering the ERD on dropdown changes
  const defaultSchemaRef = useRef(defaultSchema);
  const schemasRef = useRef(schemas);
  const selectedSchemaRef = useRef(selectedSchema);

  useEffect(() => {
    defaultSchemaRef.current = defaultSchema;
  }, [defaultSchema]);

  useEffect(() => {
    schemasRef.current = schemas;
  }, [schemas]);

  useEffect(() => {
    selectedSchemaRef.current = selectedSchema;
  }, [selectedSchema]);

  const dropdownOptions = useMemo<DropdownOption<string>[]>(() => {
    const opts: DropdownOption<string>[] = [
      { value: 'all', label: 'All Schemas' }
    ];
    schemas.forEach(s => {
      opts.push({ value: s, label: s });
    });
    return opts;
  }, [schemas]);

  const handleSchemaChange = (value: string) => {
    setSelectedSchema(value);
    if (erdControllerRef.current) {
      erdControllerRef.current.updateSchema(value);
    }
  };

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    
    if (loading) {
      container.innerHTML = `<div style="color:var(--text-muted);padding:16px;display:flex;align-items:center;gap:8px;justify-content:center;height:100%;">${SPINNER_SVG} Loading Schema & Generating ERD...</div>`;
      if (toolbarRef.current) {
        toolbarRef.current.innerHTML = '';
      }
      return;
    }
    
    // Format tables for erd-renderer
    const erdTables = tables.map(t => ({
      schema: t.schema,
      name: t.name,
      tableType: t.tableType,
      columns: t.columns.map(c => ({
        name: c.name,
        dataType: c.dataType,
        isPrimaryKey: c.isPrimaryKey,
        isNullable: c.isNullable,
      })),
    }));

    container.innerHTML = `<div style="color:var(--text-muted);padding:16px;display:flex;align-items:center;gap:8px;justify-content:center;height:100%;">${SPINNER_SVG} Generating Fullscreen ERD...</div>`;

    let activeSchema = selectedSchemaRef.current;
    if (activeSchema !== 'all' && !schemasRef.current.includes(activeSchema)) {
      activeSchema = defaultSchemaRef.current;
    }

    requestAnimationFrame(() => {
      try {
        const controller = renderErd(erdTables, foreignKeys, container, toolbarRef.current || undefined);
        erdControllerRef.current = controller;
        controller.updateSchema(activeSchema);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        container.innerHTML = `<div style="color:var(--danger);padding:16px;">Failed to render ERD: ${msg}</div>`;
      }
    });

    return () => {
      destroyErd();
      erdControllerRef.current = null;
    };
  }, [tables, foreignKeys, loading]);

  return (
    <Modal
      id="erd-fullscreen"
      title="Entity Relationship Diagram"
      icon={
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
          <path d="M3 9h18"/>
          <path d="M9 21V9"/>
        </svg>
      }
      headerRight={
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div ref={toolbarRef} className="erd-modal-toolbar-mount" />
          {showSchemaSelector && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)', userSelect: 'none' }}>Schema:</span>
              <Dropdown
                options={dropdownOptions}
                value={selectedSchema}
                onChange={handleSchemaChange}
                width={140}
              />
            </div>
          )}
        </div>
      }
      size="full"
      isOpen={true}
      onClose={onClose}
    >
      <div 
        ref={containerRef} 
        style={{ 
          width: '100%', 
          height: '100%', 
          overflow: 'auto', 
          background: 'var(--bg-surface)', 
          position: 'relative' 
        }} 
      />
    </Modal>
  );
};

export default ErdModal;
