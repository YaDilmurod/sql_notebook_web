import React, { useState } from 'react';
import type { SchemaLoadResult, SchemaTable } from '../../api/client';
import { formatBytes } from '../ui-utils';

// ── SVG Icons ──
const ChevronRightIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9 18 15 12 9 6"/>
  </svg>
);

const TableIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
    <line x1="3" y1="9" x2="21" y2="9"/>
    <line x1="3" y1="15" x2="21" y2="15"/>
    <line x1="9" y1="3" x2="9" y2="21"/>
  </svg>
);

const ViewIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
    <circle cx="12" cy="12" r="3"/>
  </svg>
);

const MatViewIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2"/>
  </svg>
);

const SchemaIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="12" cy="5" rx="9" ry="3"/>
    <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/>
    <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>
  </svg>
);

const KeyIcon = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--warning)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign: '-1px', marginRight: '1px' }}>
    <path d="m21 2-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4"></path>
  </svg>
);

const PreviewIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2"/>
    <polyline points="8 12 12 16 16 12"/>
    <line x1="12" y1="8" x2="12" y2="16"/>
  </svg>
);

const DdlIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="16 18 22 12 16 6"/>
    <polyline points="8 6 2 12 8 18"/>
  </svg>
);

const TrashIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/>
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
    <line x1="10" y1="11" x2="10" y2="17"/>
    <line x1="14" y1="11" x2="14" y2="17"/>
  </svg>
);

const RefreshCwIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2"/>
  </svg>
);

function isTimezoneAware(dataType: string): boolean {
  const dt = dataType.toLowerCase();
  return dt.includes('timestamptz') || dt.includes('timestamp with time zone')
      || dt.includes('timetz') || dt.includes('time with time zone');
}

function sumSize(tables: SchemaTable[]): number {
  return tables.reduce((acc, t) => acc + (t.sizeBytes || 0), 0);
}

interface SchemaViewProps {
  idx: number;
  data: SchemaLoadResult;
  onPreviewTable?: (tableName: string) => void;
  onViewDdl?: (tableName: string, tableType: string, schemaName: string) => void;
  onDropObject?: (tableName: string, tableType: string, schemaName: string) => void;
  onRefreshMatView?: (tableName: string, schemaName: string) => void;
  showDetails?: boolean;
}

const SchemaView: React.FC<SchemaViewProps> = ({
  idx,
  data,
  onPreviewTable,
  onViewDdl,
  onDropObject,
  onRefreshMatView,
  showDetails = false
}) => {
  const [openSchemas, setOpenSchemas] = useState<Record<string, boolean>>({});
  const [openTypes, setOpenTypes] = useState<Record<string, boolean>>({});
  const [openTables, setOpenTables] = useState<Record<string, boolean>>({});

  const toggleSchema = (schemaName: string) => {
    setOpenSchemas(prev => ({
      ...prev,
      [schemaName]: !prev[schemaName]
    }));
  };

  const toggleType = (schemaName: string, typeTitle: string) => {
    const key = `${schemaName}:${typeTitle}`;
    setOpenTypes(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const toggleTable = (schemaName: string, tableName: string) => {
    const key = `${schemaName}.${tableName}`;
    setOpenTables(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const handleDragStart = (e: React.DragEvent, schemaName: string, tableName: string) => {
    const escapedSchema = /^[a-z_][a-z0-9_]*$/.test(schemaName) ? schemaName : `"${schemaName}"`;
    const escapedTable = /^[a-z_][a-z0-9_]*$/.test(tableName) ? tableName : `"${tableName}"`;
    const dragText = `${escapedSchema}.${escapedTable}`;
    e.dataTransfer.setData('text/plain', dragText);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const renderContent = () => {
    if (!data || !data.tables) {
      return <div className="block-body-empty">Click Refresh to load schema...</div>;
    }

    if (data.error) {
      return <div style={{ color: 'var(--danger)', padding: 8 }}>{data.error}</div>;
    }

    const tables = data.tables || [];
    if (tables.length === 0) {
      return <div className="block-body-empty">No tables, views, or materialized views found.</div>;
    }

    const schemaMap = new Map<string, SchemaTable[]>();
    tables.forEach(t => {
      const key = t.schema || 'public';
      if (!schemaMap.has(key)) schemaMap.set(key, []);
      schemaMap.get(key)!.push(t);
    });

    const schemaNames = Array.from(schemaMap.keys()).sort();

    return schemaNames.map((schemaName, schemaIdx) => {
      const allTables = schemaMap.get(schemaName)!;
      const baseTables = allTables.filter(t => t.tableType === 'table');
      const views = allTables.filter(t => t.tableType === 'view');
      const matViews = allTables.filter(t => t.tableType === 'materialized_view');
      
      const totalSize = sumSize(allTables);
      const sizeStr = formatBytes(totalSize);
      
      const isSchemaOpen = !!openSchemas[schemaName];

      const renderTypeSection = (typeTitle: string, icon: React.ReactNode, tbls: SchemaTable[]) => {
        if (tbls.length === 0) return null;
        
        const szStr = formatBytes(sumSize(tbls));
        const typeKey = `${schemaName}:${typeTitle}`;
        const isTypeOpen = !!openTypes[typeKey];

        return (
          <div className="sch-type-section" data-type-title={typeTitle}>
            <div className="sch-type-header" onClick={() => toggleType(schemaName, typeTitle)}>
              <span className={`sch-type-chevron ${isTypeOpen ? 'sch-chevron-open' : ''}`}>
                <ChevronRightIcon />
              </span>
              {icon}
              <span className="sch-type-title">{typeTitle}</span>
              {showDetails ? (
                <span className="sch-table-meta">
                  {tbls.length}{szStr ? ' · ' + szStr : ''}
                </span>
              ) : null}
            </div>
            {isTypeOpen && (
              <div className="sch-type-body" style={{ display: 'block' }}>
                {tbls.map((t, tableIdx) => {
                  const fullName = t.schema !== 'public' ? `${t.schema}.${t.name}` : t.name;
                  const tSizeStr = formatBytes(t.sizeBytes);
                  const colCount = t.columns.length;
                  const tableKey = `${t.schema}.${t.name}`;
                  const isTableOpen = !!openTables[tableKey];

                  return (
                    <div 
                      key={tableIdx} 
                      className={`sch-table-item ${isTableOpen ? 'sch-table-expanded' : ''}`}
                    >
                      <div 
                        className="sch-table-header" 
                        onClick={() => toggleTable(t.schema, t.name)}
                      >
                        <span className={`sch-table-chevron ${isTableOpen ? 'sch-chevron-open' : ''}`}>
                          <ChevronRightIcon />
                        </span>
                        <span 
                          className="sch-table-name"
                          draggable={true}
                          onDragStart={(e) => handleDragStart(e, t.schema, t.name)}
                          style={{ cursor: 'grab' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onPreviewTable) {
                              onPreviewTable(fullName);
                            }
                          }}
                        >
                          {t.name}
                        </span>
                        <span className="sch-table-meta">
                          {colCount} col{colCount !== 1 ? 's' : ''}
                          {showDetails && (
                            <>
                              {t.rowCount !== null && ` · ${t.rowCount.toLocaleString()} row${t.rowCount !== 1 ? 's' : ''}`}
                              {tSizeStr && ` · ${tSizeStr}`}
                            </>
                          )}
                        </span>
                        <button 
                          className="sch-ddl-btn" 
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onViewDdl) onViewDdl(t.name, t.tableType, t.schema);
                          }}
                          title="View DDL definition"
                        >
                          <DdlIcon />
                        </button>
                        {t.tableType === 'materialized_view' && onRefreshMatView && (
                          <button 
                            className="sch-refresh-btn" 
                            onClick={(e) => {
                              e.stopPropagation();
                              onRefreshMatView(t.name, t.schema);
                            }}
                            title="Refresh materialized view"
                          >
                            <RefreshCwIcon />
                          </button>
                        )}
                        <button 
                            className="sch-delete-btn" 
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onDropObject) onDropObject(t.name, t.tableType, t.schema);
                            }}
                            title={`Drop ${t.tableType === 'view' ? 'view' : t.tableType === 'materialized_view' ? 'materialized view' : 'table'}`}
                          >
                            <TrashIcon />
                          </button>
                        <button 
                          className="sch-preview-btn" 
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onPreviewTable) onPreviewTable(fullName);
                          }}
                          title="Preview table data"
                        >
                          <PreviewIcon />
                        </button>
                      </div>
                      {isTableOpen && (
                        <div className="sch-table-columns" style={{ display: 'block' }}>
                          {t.columns.map((c, colIdx) => (
                            <div key={colIdx} className="sch-col-row">
                              {c.isPrimaryKey && <KeyIcon />}
                              <span className="sch-col-name">{c.name}</span>
                              <span className="sch-col-type">{c.dataType}</span>
                              {isTimezoneAware(c.dataType) && (
                                <span className="sch-col-tz" title="Timezone-aware column">TZ</span>
                              )}
                              {c.isNullable && (
                                <span className="sch-col-null">NULL</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      };

      return (
        <div key={schemaIdx} className="sch-schema-section" data-schema-name={schemaName}>
          <div className="sch-schema-header" onClick={() => toggleSchema(schemaName)}>
            <span className={`sch-schema-chevron ${isSchemaOpen ? 'sch-chevron-open' : ''}`}>
              <ChevronRightIcon />
            </span>
            <SchemaIcon />
            <span className="sch-schema-title">{schemaName}</span>
            {showDetails && (
              <>
                <span className="sch-schema-count">{allTables.length} obj.</span>
                {sizeStr && <span className="sch-schema-size">{sizeStr}</span>}
              </>
            )}
          </div>
          {isSchemaOpen && (
            <div className="sch-schema-body" style={{ display: 'block' }}>
              {renderTypeSection('Tables', <TableIcon />, baseTables)}
              {renderTypeSection('Views', <ViewIcon />, views)}
              {renderTypeSection('Materialized Views', <MatViewIcon />, matViews)}
            </div>
          )}
        </div>
      );
    });
  };

  return (
    <div className="schema-root" id={`schema-root-${idx}`}>
      <div 
        className="block-body" 
        id={`schema-content-${idx}`} 
        style={{ maxHeight: 500, overflowY: 'auto' }}
      >
        {renderContent()}
      </div>
    </div>
  );
};

export default React.memo(SchemaView);
