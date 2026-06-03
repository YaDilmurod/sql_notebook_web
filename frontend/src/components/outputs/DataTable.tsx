import React from 'react';
import type { ExecuteResult } from '../../api/client';
import type { CellStatus } from '../../types';
import TableContainer from './table/TableContainer';

interface DataTableProps {
  idx: number;
  data: ExecuteResult;
  onSort?: (column: string, direction: string) => void;
  onFilter?: (expr: string) => void;
  onProfile?: (columnName: string, filterExpr?: string) => Promise<Record<string, unknown>>;
  onFkClick?: (schema: string, table: string, column: string, value: string) => void;
  lastStatus?: CellStatus;
  tableName?: string;
}

const DataTable: React.FC<DataTableProps> = (props) => {
  return <TableContainer {...props} />;
};

export default React.memo(DataTable);
