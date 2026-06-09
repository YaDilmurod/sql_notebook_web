import React, { useState, useEffect } from 'react';
import Modal from '../ui/Modal';
import DataTable from './DataTable';
import { apiClient } from '../../api/client';
import type { ExecuteResult } from '../../api/client';
import { SPINNER_SVG, getSafeQualifiedName } from '../ui-utils';
import { clearActiveFilter } from './table/table-state';

interface FkPreviewModalProps {
  schema: string;
  table: string;
  column: string;
  value: string;
  onClose: () => void;
}

const FkPreviewModal: React.FC<FkPreviewModalProps> = ({ schema: initialSchema, table: initialTable, column: initialColumn, value: initialValue, onClose }) => {
  const [history, setHistory] = useState<Array<{ schema: string, table: string, column: string, value: string }>>([
    { schema: initialSchema, table: initialTable, column: initialColumn, value: initialValue }
  ]);
  const [data, setData] = useState<ExecuteResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [sortColumn, setSortColumn] = useState<string | undefined>(undefined);
  const [sortDirection, setSortDirection] = useState<string | undefined>(undefined);
  const [filterExpr, setFilterExpr] = useState<string | undefined>(undefined);
  const [lastStatus, setLastStatus] = useState<{ type: 'running' | 'success' | 'error', text: string } | undefined>(undefined);

  const current = history[history.length - 1];
  const { schema, table, column, value } = current;

  const fullTableName = schema === 'public' ? table : `${schema}.${table}`;
  const safeTable = getSafeQualifiedName(fullTableName);
  const safeCol = `"${column.replace(/"/g, '""')}"`;
  const safeValue = String(value).replace(/'/g, "''");
  
  const fkQuery = `SELECT * FROM ${safeTable} WHERE ${safeCol}::text = '${safeValue}'`;

  useEffect(() => {
    return () => {
      clearActiveFilter(99999);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!data) setLoading(true);
    apiClient.execute(fkQuery, 'fk-preview', sortColumn, sortDirection, filterExpr, undefined, 200)
      .then((res) => {
        if (!active) return;
        if (res.error) {
          setError(res.error);
          setLastStatus({ type: 'error', text: 'Failed' });
        } else {
          setData(res);
          setLastStatus({ type: 'success', text: 'Success' });
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || String(err));
        setLastStatus({ type: 'error', text: 'Failed' });
        setLoading(false);
      });
      
    return () => {
      active = false;
    };
  }, [fkQuery, sortColumn, sortDirection, filterExpr]);

  const handleFkClick = (newSchema: string, newTable: string, newColumn: string, newValue: string) => {
    setLoading(true);
    setError(null);
    setData(null);
    setSortColumn(undefined);
    setSortDirection(undefined);
    setFilterExpr(undefined);
    setLastStatus(undefined);
    clearActiveFilter(99999);
    setHistory((prev) => [...prev, { schema: newSchema, table: newTable, column: newColumn, value: newValue }]);
  };

  const handleBack = () => {
    if (history.length > 1) {
      setLoading(true);
      setError(null);
      setData(null);
      setSortColumn(undefined);
      setSortDirection(undefined);
      setFilterExpr(undefined);
      setLastStatus(undefined);
      clearActiveFilter(99999);
      setHistory((prev) => prev.slice(0, -1));
    }
  };

  const handleSort = (colName: string, direction: string) => {
    const isReset = direction === 'RESET';
    setLastStatus({ type: 'running', text: 'Sorting...' });
    setSortColumn(isReset ? undefined : colName);
    setSortDirection(isReset ? undefined : direction);
  };

  const handleFilter = (expr: string) => {
    setLastStatus({ type: 'running', text: 'Filtering...' });
    setFilterExpr(expr || undefined);
  };

  const handleProfileColumn = React.useCallback(async (columnName: string) => {
    const res = await apiClient.execute(
      fkQuery, 
      'fk-preview', 
      sortColumn, 
      sortDirection, 
      filterExpr, 
      true,
      undefined,
      columnName
    );
    if (res.error) throw new Error(res.error);
    if (!res.rows || res.rows.length === 0) throw new Error('No profile data returned');
    return res.rows[0];
  }, [fkQuery, sortColumn, sortDirection, filterExpr]);

  return (
    <Modal
      id="fk-preview"
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          {history.length > 1 && (
            <button
              onClick={handleBack}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                padding: '4px',
                margin: '0',
                borderRadius: 'var(--border-radius-sm)',
                transition: 'background 0.2s',
                verticalAlign: 'middle',
              }}
              title="Go back"
              onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-surface-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="19" y1="12" x2="5" y2="12"/>
                <polyline points="12 19 5 12 12 5"/>
              </svg>
            </button>
          )}
          <span>{fullTableName}</span>
        </span>
      }
      icon={
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
        </svg>
      }
      subtitle={`WHERE ${column} = '${value}'`}
      size="lg"
      isOpen={true}
      onClose={onClose}
    >
      <div style={{ height: '600px', display: 'flex', flexDirection: 'column', width: '100%', overflow: 'hidden' }}>
        {loading && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px', gap: '8px', color: 'var(--text-muted)' }}>
            <span dangerouslySetInnerHTML={{ __html: SPINNER_SVG }} /> <span>Querying {fullTableName}…</span>
          </div>
        )}
        {!loading && error && (
          <div style={{ padding: '24px', color: 'var(--danger)' }}>
            {error}
          </div>
        )}
        {!loading && data && data.rows && data.rows.length === 0 && (
          <div style={{ padding: '24px', color: 'var(--text-muted)' }}>
            No rows found
          </div>
        )}
        {!loading && data && data.rows && data.rows.length > 0 && (
          <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            {/* 
              DataTable expects to control its own scroll inside sqlnb-table-container.
              We wrap it so it fills the modal body.
            */}
            <style>{`
              #sqlnb-modal-body-fk-preview .sqlnb-table-container {
                max-height: none !important;
                flex: 1;
              }
              #sqlnb-modal-body-fk-preview > div {
                height: 100%;
              }
              #sqlnb-advanced-table-99999 {
                display: flex;
                flex-direction: column;
                height: 100%;
              }
            `}</style>
            <DataTable 
              idx={99999} 
              data={data} 
              onFkClick={handleFkClick} 
              onSort={handleSort}
              onFilter={handleFilter}
              onProfile={handleProfileColumn}
              tableName={fullTableName}
              lastStatus={lastStatus}
            />
          </div>
        )}
      </div>
    </Modal>
  );
};

export default FkPreviewModal;
