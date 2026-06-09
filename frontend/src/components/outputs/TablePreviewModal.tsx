import React, { useState, useEffect } from 'react';
import Modal from '../ui/Modal';
import DataTable from './DataTable';
import { apiClient } from '../../api/client';
import type { ExecuteResult } from '../../api/client';
import { getSafeQualifiedName } from '../ui-utils';
import { clearActiveFilter } from './table/table-state';
import { Loader2 } from 'lucide-react';

interface TablePreviewModalProps {
  tableName: string;
  onClose: () => void;
  onFkClick?: (schema: string, table: string, column: string, value: string) => void;
}

const TablePreviewModal: React.FC<TablePreviewModalProps> = ({ tableName, onClose, onFkClick }) => {
  const [data, setData] = useState<ExecuteResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [sortColumn, setSortColumn] = useState<string | undefined>(undefined);
  const [sortDirection, setSortDirection] = useState<string | undefined>(undefined);
  const [filterExpr, setFilterExpr] = useState<string | undefined>(undefined);
  const [lastStatus, setLastStatus] = useState<{ type: 'running' | 'success' | 'error', text: string } | undefined>(undefined);

  const safeTable = getSafeQualifiedName(tableName);
  const query = `SELECT * FROM ${safeTable}`;

  useEffect(() => {
    return () => {
      clearActiveFilter(99998); // using 99998 to avoid conflict with fk preview 99999
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!data) setLoading(true);
    apiClient.execute(query, 'preview', sortColumn, sortDirection, filterExpr, undefined, 100)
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
  }, [query, sortColumn, sortDirection, filterExpr]);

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
      query, 
      'preview', 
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
  }, [query, sortColumn, sortDirection, filterExpr]);

  return (
    <Modal 
      id="table-preview" 
      title={`Preview: ${tableName}`} 
      isOpen={true} 
      onClose={onClose}
      size="lg"
    >
      <div style={{ height: '600px', display: 'flex', flexDirection: 'column', width: '100%', overflow: 'hidden' }}>
        {loading && (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
            <Loader2 size={24} className="spin" style={{ marginRight: '8px' }} />
            <span>Loading preview...</span>
          </div>
        )}
        {!loading && error && (
          <div style={{ padding: '24px', color: 'var(--danger)', fontFamily: 'var(--font-mono)' }}>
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
            <style>{`
              #sqlnb-modal-body-table-preview .sqlnb-table-container {
                max-height: none !important;
                flex: 1;
              }
              #sqlnb-modal-body-table-preview > div {
                height: 100%;
              }
              #sqlnb-advanced-table-99998 {
                display: flex;
                flex-direction: column;
                height: 100%;
              }
            `}</style>
            <DataTable
              idx={99998}
              data={data}
              onSort={handleSort}
              onFilter={handleFilter}
              onProfile={handleProfileColumn}
              onFkClick={onFkClick}
              tableName={tableName}
              lastStatus={lastStatus}
            />
          </div>
        )}
      </div>
    </Modal>
  );
};

export default TablePreviewModal;
