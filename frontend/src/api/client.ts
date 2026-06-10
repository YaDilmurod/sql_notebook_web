import type { CellData } from '../types';
import type { ProjectMetadata } from '../components/ui/ProjectSelectorModal';
import type { HistoryEntry } from '../components/ui/HistoryModal';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3003';

export interface ForeignKeyInfo {
  constraintName: string;
  sourceSchema: string;
  sourceTable: string;
  sourceColumn: string;
  targetSchema: string;
  targetTable: string;
  targetColumn: string;
  sourceTableOid?: number;
  sourceColumnId?: number;
  [key: string]: unknown;
}

export interface PrimaryKeyInfo {
  tableOid: number;
  columnId: number;
  [key: string]: unknown;
}

export interface Project {
  id: string;
  name: string;
  cells: CellData[];
  history?: HistoryEntry[];
  updatedAt?: number;
}

export interface ExecuteResult {
  rows: Record<string, unknown>[];
  fields: { name: string; dataTypeID?: number; tableID?: number; columnID?: number }[];
  rowCount: number;
  command: string;
  elapsedMs: number;
  hasMore: boolean;
  maxRows: number;
  totalRowCount?: number;
  pid?: number;
  error?: string;
  query?: string;
  currentSort?: { column: string; direction: 'ASC' | 'DESC' | null } | null;
}

export interface ConnectResult {
  success: boolean;
  dbName?: string;
  driverType?: string;
  error?: string;
}

export interface SchemaTable {
  schema: string;
  name: string;
  tableType: 'table' | 'view' | 'materialized_view';
  columns: { name: string; dataType: string; isPrimaryKey: boolean; isNullable: boolean }[];
  sizeBytes: number | null;
  rowCount: number | null;
}


export interface SchemaLoadResult {
  tables?: SchemaTable[];
  foreignKeys?: ForeignKeyInfo[];
  primaryKeys?: PrimaryKeyInfo[];
  elapsedMs?: number;
  error?: string;
}

export interface UploadColumnInfo {
  name: string;
  originalName: string;
  inferredType: string;
  sampleValues: (string | null)[];
  nullCount: number;
  totalCount: number;
}

export interface UploadPreviewResult {
  success: boolean;
  columns?: UploadColumnInfo[];
  previewRows?: Record<string, any>[];
  totalRowCount?: number;
  sheetNames?: string[];
  activeSheet?: string;
  detectedDelimiter?: string;
  hasHeaderRow?: boolean;
  error?: string;
}

export interface ImportOptions {
  tableName: string;
  schema: string;
  ifExists: 'fail' | 'replace' | 'append';
  columns: { name: string; targetType: string; skip: boolean }[];
  headerRow: boolean;
  sheetName?: string;
  delimiter?: string;
}

export interface UploadImportResult {
  success: boolean;
  tableName?: string;
  schema?: string;
  rowCount?: number;
  columnCount?: number;
  error?: string;
}

export interface SavedConnection {
  id: number;
  name: string;
  driver: string;
  connection_string: string;
  credentials?: string;
  created_at: string;
}

export interface DbPrivilegeSchema {
  schema_name: string;
  has_usage: boolean;
  has_create: boolean;
}

export interface DbPrivilegeRelation {
  schema_name: string;
  relation_name: string;
  relation_type: 'table' | 'view' | 'materialized_view' | 'foreign_table' | 'partitioned_table';
  can_select: boolean;
  can_insert: boolean;
  can_update: boolean;
  can_delete: boolean;
  can_truncate: boolean;
  can_reference: boolean;
  can_trigger: boolean;
}

export interface DbPrivilegesResult {
  success: boolean;
  currentUser?: string;
  currentDatabase?: string;
  schemas?: DbPrivilegeSchema[];
  relations?: DbPrivilegeRelation[];
  error?: string;
}

let cachedSchema: SchemaTable[] | null = null;
let cachedForeignKeys: ForeignKeyInfo[] = [];
let cachedPrimaryKeys: PrimaryKeyInfo[] = [];

let activeConnectionString: string | null = null;
let lastProjectSaveTimestamp: number | null = null;

function getHeaders(extraHeaders: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extraHeaders };
  if (activeConnectionString) {
    headers['x-connection-string'] = activeConnectionString;
  }
  return headers;
}

function getHeadersForConnection(connectionString: string | undefined, extraHeaders: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extraHeaders };
  const connStr = connectionString || activeConnectionString;
  if (connStr) {
    headers['x-connection-string'] = connStr;
  }
  return headers;
}


async function withAutoReconnect<T>(fn: () => Promise<T>): Promise<T> {
  const result = await fn();
  const resObj = result as { success?: boolean; error?: string };
  const isNotConnected = resObj && (
    (typeof resObj.error === 'string' && /not connected/i.test(resObj.error)) ||
    (resObj.success === false && typeof resObj.error === 'string' && /not connected/i.test(resObj.error))
  );

  if (isNotConnected && activeConnectionString) {
    console.warn("Detected database disconnection. Attempting automatic reconnection...");
    try {
      const connRes = await apiClient.connect(activeConnectionString);
      if (connRes.success) {
        console.info("Reconnection successful! Retrying original request...");
        return await fn();
      }
    } catch (e) {
      console.error("Automatic reconnection failed:", e);
    }
  }
  return result;
}

export const apiClient = {
  API_BASE,
  setActiveConnectionString(connStr: string | null) {
    activeConnectionString = connStr;
  },

  async getSavedConnections(): Promise<{ success: boolean; connections?: SavedConnection[]; error?: string }> {
    const res = await fetch(`${API_BASE}/saved-connections`);
    return res.json();
  },

  async saveConnection(name: string, driver: string, connectionString: string, credentials?: string): Promise<{ success: boolean; connection?: SavedConnection; error?: string }> {
    const res = await fetch(`${API_BASE}/saved-connections`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name, driver, connectionString, credentials })
    });
    return res.json();
  },

  async updateConnection(id: number, name: string, driver: string, connectionString: string, credentials?: string): Promise<{ success: boolean; connection?: SavedConnection; error?: string }> {
    const res = await fetch(`${API_BASE}/saved-connections/${id}`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name, driver, connectionString, credentials })
    });
    return res.json();
  },

  async deleteConnection(id: number): Promise<{ success: boolean; error?: string }> {
    const res = await fetch(`${API_BASE}/saved-connections/${id}`, {
      method: 'DELETE'
    });
    return res.json();
  },

  async connect(connectionString: string): Promise<ConnectResult> {
    const res = await fetch(`${API_BASE}/connect`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ connectionString })
    });
    const data = await res.json();
    if (data && data.success) {
      activeConnectionString = connectionString;
    }
    return data;
  },

  async disconnect(): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/disconnect`, {
      method: 'POST',
      headers: getHeaders()
    });
    activeConnectionString = null;
    this.clearSchemaCache();
    return res.json();
  },

  async getDbPrivileges(): Promise<DbPrivilegesResult> {
    return withAutoReconnect(async () => {
      const res = await fetch(`${API_BASE}/db-privileges`, { headers: getHeaders() });
      return res.json();
    });
  },

  async execute(
    query: string, 
    cellName: string, 
    sortColumn?: string, 
    sortDirection?: string, 
    filterExpr?: string, 
    profile?: boolean,
    maxRows = 500,
    profileColumn?: string,
    overrideConnectionString?: string
  ): Promise<ExecuteResult> {
    return withAutoReconnect(async () => {
      const res = await fetch(`${API_BASE}/execute`, {
        method: 'POST',
        headers: getHeadersForConnection(overrideConnectionString, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ query, cellName, maxRows, sortColumn, sortDirection, filterExpr, profile, profileColumn })
      });
      const data = await res.json();
      if (data) {
        data.query = query;
        if (!data.error) {
          if (sortColumn && sortDirection && sortDirection !== 'RESET') {
            data.currentSort = { column: sortColumn, direction: sortDirection as 'ASC' | 'DESC' };
          } else {
            data.currentSort = null;
          }
        }
      }
      return data;
    });
  },

  async executeDuckDb(
    query: string, 
    cellName: string, 
    sortColumn?: string, 
    sortDirection?: string, 
    filterExpr?: string, 
    profile?: boolean,
    maxRows = 500,
    profileColumn?: string
  ): Promise<ExecuteResult> {
    return withAutoReconnect(async () => {
      const res = await fetch(`${API_BASE}/execute-duckdb`, {
        method: 'POST',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ query, cellName, maxRows, sortColumn, sortDirection, filterExpr, profile, profileColumn })
      });
      const data = await res.json();
      if (data) {
        data.query = query;
        if (!data.error) {
          if (sortColumn && sortDirection && sortDirection !== 'RESET') {
            data.currentSort = { column: sortColumn, direction: sortDirection as 'ASC' | 'DESC' };
          } else {
            data.currentSort = null;
          }
        }
      }
      return data;
    });
  },

  async cancelQuery(): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/cancel`, {
        method: 'POST',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
      });
      return await res.json();
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  },

  getSchemaCache(): SchemaTable[] | null {
    return cachedSchema;
  },

  getForeignKeys(): ForeignKeyInfo[] {
    return cachedForeignKeys;
  },

  getPrimaryKeys(): PrimaryKeyInfo[] {
    return cachedPrimaryKeys;
  },

  clearSchemaCache() {
    cachedSchema = null;
    cachedForeignKeys = [];
    cachedPrimaryKeys = [];
  },

  async loadSchema(): Promise<SchemaLoadResult> {
    return withAutoReconnect(async () => {
      const res = await fetch(`${API_BASE}/schema-load`, {
        method: 'POST',
        headers: getHeaders()
      });
      const data = await res.json();
      if (data && data.tables) {
        cachedSchema = data.tables;
        cachedForeignKeys = data.foreignKeys || [];
        cachedPrimaryKeys = data.primaryKeys || [];
      }
      return data;
    });
  },

  async viewDdl(tableName: string, tableType: string, schemaName: string): Promise<{ ddl?: string; error?: string }> {
    return withAutoReconnect(async () => {
      const res = await fetch(`${API_BASE}/view-ddl`, {
        method: 'POST',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ tableName, tableType, schemaName })
      });
      return res.json();
    });
  },

  async dropObject(tableName: string, tableType: string, schemaName: string): Promise<{ success: boolean; error?: string }> {
    return withAutoReconnect(async () => {
      const res = await fetch(`${API_BASE}/drop-object`, {
        method: 'POST',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ tableName, tableType, schemaName })
      });
      return res.json();
    });
  },

  async chartAggregate(payload: {
    query: string;
    xCol: string;
    yCol: string;
    aggFn: string;
    colorCol?: string;
    extraYCols?: string[];
  }): Promise<{ rows?: Record<string, unknown>[]; fields?: { name: string }[]; error?: string; elapsedMs?: number }> {
    return withAutoReconnect(async () => {
      const res = await fetch(`${API_BASE}/chart-aggregate`, {
        method: 'POST',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload)
      });
      return res.json();
    });
  },

  async setupLocalDB(): Promise<{ success: boolean; dbName?: string; driverType?: string; connection?: SavedConnection; error?: string }> {
    const res = await fetch(`${API_BASE}/setup-local-db`, {
      method: 'POST',
      headers: getHeaders()
    });
    const data = await res.json();
    if (data && data.success && data.connection) {
      activeConnectionString = data.connection.connection_string;
    }
    return data;
  },

  // --- Projects API ---
  async getProjects(): Promise<{ success: boolean; projects?: ProjectMetadata[]; error?: string }> {
    const res = await fetch(`${API_BASE}/projects`);
    return res.json();
  },

  async getProject(id: string): Promise<{ success: boolean; project?: Project; error?: string }> {
    const res = await fetch(`${API_BASE}/projects/${id}`);
    return res.json();
  },

  async saveProject(id: string, name: string, cells: CellData[], history?: HistoryEntry[]): Promise<{ success: boolean; project?: Project; error?: string }> {
    const res = await fetch(`${API_BASE}/projects/${id}`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name, cells, history })
    });
    const data = await res.json();
    if (data && data.success && data.project && data.project.updatedAt) {
      lastProjectSaveTimestamp = data.project.updatedAt;
    }
    return data;
  },

  async deleteProject(id: string): Promise<{ success: boolean; error?: string }> {
    const res = await fetch(`${API_BASE}/projects/${id}`, { method: 'DELETE' });
    return res.json();
  },

  getLastProjectSaveTimestamp(): number | null {
    return lastProjectSaveTimestamp;
  },

  setLastProjectSaveTimestamp(ts: number | null) {
    lastProjectSaveTimestamp = ts;
  },

  async suggestFilePaths(path: string): Promise<{ name: string, path: string, isDirectory: boolean }[]> {
    try {
      const res = await fetch(`${API_BASE}/api/fs/suggest?path=${encodeURIComponent(path)}`);
      if (!res.ok) return [];
      const data = await res.json();
      return data.suggestions || [];
    } catch {
      return [];
    }
  },

  async uploadPreview(file: File, sheetName?: string, headerRow?: boolean, delimiter?: string): Promise<UploadPreviewResult> {
    const formData = new FormData();
    formData.append('file', file);
    if (sheetName) formData.append('sheetName', sheetName);
    if (headerRow !== undefined) formData.append('headerRow', String(headerRow));
    if (delimiter) formData.append('delimiter', delimiter);
    const res = await fetch(`${API_BASE}/upload/preview`, {
      method: 'POST',
      headers: getHeaders(),
      body: formData
    });
    return res.json();
  },

  async uploadImport(file: File, options: ImportOptions): Promise<UploadImportResult> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('options', JSON.stringify(options));
    const res = await fetch(`${API_BASE}/upload/import`, {
      method: 'POST',
      headers: getHeaders(),
      body: formData
    });
    return res.json();
  },

  async getSchemas(): Promise<{ success: boolean; schemas?: string[]; error?: string }> {
    const res = await fetch(`${API_BASE}/upload/schemas`, { headers: getHeaders() });
    return res.json();
  }
};
