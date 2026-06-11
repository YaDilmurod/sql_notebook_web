import type { ExecuteResult } from './api/client';

export type CellType = 'connection' | 'sql' | 'information' | 'schema' | 'chart' | 'summary';

export interface CellStatus {
  type: 'success' | 'error' | 'running';
  text: string;
  startTime?: number;
}

export interface ConnectionOverride {
  connectionId: number;       // saved connection ID
  connectionString: string;   // actual conn string for execution
  connectionName: string;     // display name
  roleId?: string;            // credential profile ID (undefined = default)
  roleName?: string;          // credential profile display name
}

export interface CellData {
  id: string; // Unique ID for React keys
  type: CellType;
  content: string;
  name?: string;
  
  // Per-cell connection override (undefined = use main panel connection)
  connectionOverride?: ConnectionOverride;
  
  // Runtime State
  _collapsed?: boolean;
  _lastStatus?: CellStatus;
  
  // Results
  _outputData?: ExecuteResult;
  _chartData?: unknown;
  _schemaData?: unknown;
  _summaryData?: unknown;
}

export const CELL_TYPES: Record<CellType, { label: string; badgeClass: string; needsConnection: boolean }> = {
  connection:  { label: 'Connection',  badgeClass: 'badge-conn',    needsConnection: false },
  sql:         { label: 'SQL',         badgeClass: 'badge-sql',     needsConnection: true },
  information: { label: 'Information', badgeClass: 'badge-info',    needsConnection: false },
  schema:      { label: 'Schema',      badgeClass: 'badge-schema',  needsConnection: true },
  chart:       { label: 'Chart',       badgeClass: 'badge-chart',   needsConnection: true },
  summary:     { label: 'Profiler',    badgeClass: 'badge-summary', needsConnection: true },
};
