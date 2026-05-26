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

export interface SavedConnection {
  id: number;
  name: string;
  driver: string;
  connection_string: string;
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

export const apiClient = {
  async getSavedConnections(): Promise<{ success: boolean; connections?: SavedConnection[]; error?: string }> {
    const res = await fetch(`${API_BASE}/saved-connections`);
    return res.json();
  },

  async saveConnection(name: string, driver: string, connectionString: string): Promise<{ success: boolean; connection?: SavedConnection; error?: string }> {
    const res = await fetch(`${API_BASE}/saved-connections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, driver, connectionString })
    });
    return res.json();
  },

  async updateConnection(id: number, name: string, driver: string, connectionString: string): Promise<{ success: boolean; connection?: SavedConnection; error?: string }> {
    const res = await fetch(`${API_BASE}/saved-connections/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, driver, connectionString })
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ connectionString })
    });
    return res.json();
  },

  async disconnect(): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/disconnect`, {
      method: 'POST'
    });
    this.clearSchemaCache();
    return res.json();
  },

  async getDbPrivileges(): Promise<DbPrivilegesResult> {
    const res = await fetch(`${API_BASE}/db-privileges`);
    return res.json();
  },

  async execute(
    query: string, 
    cellName: string, 
    sortColumn?: string, 
    sortDirection?: string, 
    filterExpr?: string, 
    profile?: boolean,
    maxRows = 500
  ): Promise<ExecuteResult> {
    const res = await fetch(`${API_BASE}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, cellName, maxRows, sortColumn, sortDirection, filterExpr, profile })
    });
    const data = await res.json();
    if (data && !data.error) {
      if (sortColumn && sortDirection && sortDirection !== 'RESET') {
        data.currentSort = { column: sortColumn, direction: sortDirection as 'ASC' | 'DESC' };
      } else {
        data.currentSort = null;
      }
    }
    return data;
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
    const res = await fetch(`${API_BASE}/schema-load`, {
      method: 'POST'
    });
    const data = await res.json();
    if (data && data.tables) {
      cachedSchema = data.tables;
      cachedForeignKeys = data.foreignKeys || [];
      cachedPrimaryKeys = data.primaryKeys || [];
    }
    return data;
  },

  async viewDdl(tableName: string, tableType: string, schemaName: string): Promise<{ ddl?: string; error?: string }> {
    const res = await fetch(`${API_BASE}/view-ddl`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableName, tableType, schemaName })
    });
    return res.json();
  },

  async dropObject(tableName: string, tableType: string, schemaName: string): Promise<{ success: boolean; error?: string }> {
    const res = await fetch(`${API_BASE}/drop-object`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableName, tableType, schemaName })
    });
    return res.json();
  },



  async chartAggregate(payload: {
    datasetKey: string;
    xCol: string;
    yCol: string;
    aggFn: string;
    colorCol?: string;
    extraYCols?: string[];
  }): Promise<{ rows?: Record<string, unknown>[]; fields?: { name: string }[]; error?: string; elapsedMs?: number }> {
    const res = await fetch(`${API_BASE}/chart-aggregate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return res.json();
  },

  async setupLocalDB(): Promise<{ success: boolean; dbName?: string; driverType?: string; connection?: SavedConnection; error?: string }> {
    const res = await fetch(`${API_BASE}/setup-local-db`, {
      method: 'POST'
    });
    return res.json();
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, cells, history })
    });
    return res.json();
  },

  async deleteProject(id: string): Promise<{ success: boolean; error?: string }> {
    const res = await fetch(`${API_BASE}/projects/${id}`, { method: 'DELETE' });
    return res.json();
  }
};
