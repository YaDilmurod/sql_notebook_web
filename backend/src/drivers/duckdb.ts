import * as duckdb from 'duckdb';
import { IDatabaseDriver, QueryResult } from './types';

// We create a single shared in-memory database for DuckDB across the session.
// This allows consecutive queries to share context (e.g. creating temp tables).
let sharedDb: duckdb.Database | null = null;
let initPromise: Promise<duckdb.Database> | null = null;

const getDbAsync = (): Promise<duckdb.Database> => {
  if (sharedDb) return Promise.resolve(sharedDb);
  if (initPromise) return initPromise;
  
  initPromise = new Promise((resolve, reject) => {
    const db = new duckdb.Database(':memory:');
    sharedDb = db;
    // Auto-install and load spatial extension so users don't have to
    db.all("INSTALL spatial; LOAD spatial;", (err: any) => {
      if (err) console.error("Failed to auto-load spatial extension:", err);
      resolve(db);
    });
  });
  return initPromise;
};

export class DuckDbDriver implements IDatabaseDriver {
  readonly type = 'postgres'; // We fake it as postgres or generic to fit the interface, or we could add 'duckdb' to types

  async connect(connectionString?: string): Promise<void> {
    // DuckDB handles connections internally. We just ensure the DB is initialized.
    await getDbAsync();
  }

  async disconnect(): Promise<void> {
    if (sharedDb) {
      // duckdb.Database doesn't have a close returning a promise natively, but we can just null it out or close it.
      sharedDb.close();
      sharedDb = null;
      initPromise = null;
    }
  }

  isConnected(): boolean {
    return sharedDb !== null;
  }

  async executeSelect(query: string, maxRows: number): Promise<QueryResult> {
    const db = await getDbAsync();
    
    // In duckdb we just run the query and return the results
    return new Promise((resolve, reject) => {
      // Adding a LIMIT to the query if it's a select and maxRows is specified
      // But the frontend already handles row limiting by displaying it, and backend limits it.
      // DuckDB is very fast so we can just execute.
      db.all(query, (err: any, rows: any[]) => {
        if (err) {
          return reject(err);
        }
        
        let fields: { name: string, dataTypeID?: number, tableID?: number, columnID?: number }[] = [];
        if (rows && rows.length > 0) {
          fields = Object.keys(rows[0]).map(k => {
             let val = null;
             for (const r of rows) {
                if (r[k] !== null && r[k] !== undefined) {
                   val = r[k];
                   break;
                }
             }
             let typeOid = 25; // text
             if (val !== null && val !== undefined) {
                 if (typeof val === 'number') {
                    typeOid = Number.isInteger(val) ? 20 : 701; // int8 or float8
                 } else if (typeof val === 'boolean') {
                    typeOid = 16; // bool
                 } else if (val instanceof Date) {
                    typeOid = 1114; // timestamp
                 }
             }
             return { name: k, dataTypeID: typeOid, tableID: 0, columnID: 0 };
          });
        }

        // Limit the return rows to maxRows to prevent memory overload in the frontend
        const limitedRows = rows ? rows.slice(0, maxRows) : [];
        
        resolve({
          rows: limitedRows,
          fields,
          rowCount: rows ? rows.length : 0,
          command: 'SELECT',
          hasMore: rows && rows.length > maxRows,
        });
      });
    });
  }

  async executeStatement(query: string): Promise<QueryResult> {
    const db = await getDbAsync();
    return new Promise((resolve, reject) => {
      // For statements like CREATE or INSERT, we can use db.run or db.all
      db.all(query, (err: any, rows: any[]) => {
        if (err) {
          return reject(err);
        }
        resolve({
          rows: [],
          fields: [],
          rowCount: 0,
          command: 'STATEMENT',
          hasMore: false,
        });
      });
    });
  }

  async getEstimatedRows(query: string): Promise<number | undefined> {
    return undefined;
  }

  async cancelQuery(pid?: number): Promise<void> {
    // duckdb-node doesn't support query cancellation natively in the simple API
  }

  async getBackendPid(): Promise<number | undefined> {
    return undefined;
  }

  async executeRaw(query: string): Promise<{ rows: Record<string, any>[]; fields?: { name: string }[] }> {
    const db = await getDbAsync();
    return new Promise((resolve, reject) => {
      db.all(query, (err: any, rows: any[]) => {
        if (err) {
          return reject(err);
        }
        let fields: { name: string, dataTypeID?: number, tableID?: number, columnID?: number }[] = [];
        if (rows && rows.length > 0) {
          fields = Object.keys(rows[0]).map(k => {
             let val = null;
             for (const r of rows) {
                if (r[k] !== null && r[k] !== undefined) {
                   val = r[k];
                   break;
                }
             }
             let typeOid = 25; // text
             if (val !== null && val !== undefined) {
                 if (typeof val === 'number') {
                    typeOid = Number.isInteger(val) ? 20 : 701; // int8 or float8
                 } else if (typeof val === 'boolean') {
                    typeOid = 16; // bool
                 } else if (val instanceof Date) {
                    typeOid = 1114; // timestamp
                 }
             }
             return { name: k, dataTypeID: typeOid, tableID: 0, columnID: 0 };
          });
        }
        resolve({ rows: rows || [], fields });
      });
    });
  }

  async executeStream(
    query: string,
    batchSize: number,
    onBatch: (rows: Record<string, any>[], fields: { name: string }[]) => Promise<void>
  ): Promise<void> {
    try {
      const result = await this.executeRaw(query);
      for (let i = 0; i < result.rows.length; i += batchSize) {
        await onBatch(result.rows.slice(i, i + batchSize), result.fields || []);
      }
    } catch (e) {
      throw e;
    }
  }
}
