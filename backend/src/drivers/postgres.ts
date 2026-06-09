import { Pool, PoolClient, types } from 'pg';
import { IDatabaseDriver, QueryResult } from './types';

function mapArrayRowsToObjects(result: any): { rows: Record<string, any>[], fields: any[] } {
  if (!result || !result.fields) return { rows: [], fields: [] };
  const seenNames = new Set<string>();
  const uniqueFields = result.fields.map((f: any) => {
    let name = f.name;
    let counter = 1;
    while (seenNames.has(name)) {
      name = `${f.name}_${counter}`;
      counter++;
    }
    seenNames.add(name);
    return { ...f, name };
  });

  const rows = (result.rows || []).map((rowArray: any[]) => {
    if (!Array.isArray(rowArray)) return rowArray;
    const obj: Record<string, any> = {};
    rowArray.forEach((val, idx) => {
      const field = uniqueFields[idx];
      if (field) {
        obj[field.name] = val;
      }
    });
    return obj;
  });

  return { rows, fields: uniqueFields };
}

// Force node-postgres to return date/time types as raw strings instead of converting to local JS Date objects.
// This preserves the exact database-level representation and prevents timezone shifting.
types.setTypeParser(1082, (val) => val); // DATE (e.g. "2026-05-17")
types.setTypeParser(1083, (val) => val); // TIME (e.g. "19:00:00")
types.setTypeParser(1114, (val) => val); // TIMESTAMP without timezone (e.g. "2026-05-17 19:00:00")
types.setTypeParser(1184, (val) => val); // TIMESTAMPTZ with timezone (e.g. "2026-05-17 19:00:00+05")
types.setTypeParser(1266, (val) => val); // TIMETZ with timezone (e.g. "19:00:00+05")

/**
 * Postgres driver returns BLOBs as Buffer objects, which JSON.stringify
 * turns into massive JSON arrays. This helper gracefully formats them.
 */
function sanitizeRows(rows: Record<string, any>[]): Record<string, any>[] {
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      const val = row[key];
      if (Buffer.isBuffer(val)) {
        row[key] = '[BLOB - ' + val.length + ' bytes]';
      }
    }
  }
  return rows;
}

export class PostgresDriver implements IDatabaseDriver {
  readonly type = 'postgres' as const;
  private _pool: Pool | null = null;
  private _activePids: Set<number> = new Set();

  isConnected(): boolean {
    return this._pool !== null;
  }

  async connect(connectionString?: string): Promise<void> {
    if (this._pool) {
      await this._pool.end();
    }
    if (!connectionString) {
      throw new Error('PostgreSQL requires a connection string.');
    }
    this._pool = new Pool({
      connectionString,
      connectionTimeoutMillis: 5000,  // 5-second connection timeout
    });
    this._pool.on('error', (err) => {
      console.error('Unexpected error on idle pg client:', err.message || err);
    });

    // Test the connection with retries
    const maxAttempts = 3;
    const retryDelayMs = 500;
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const client = await this._pool.connect();
        client.release();
        return; // success
      } catch (err: any) {
        lastError = err;
        if (attempt < maxAttempts) {
          await new Promise(resolve => setTimeout(resolve, retryDelayMs));
        }
      }
    }

    // All attempts failed — clean up and throw
    await this._pool.end();
    this._pool = null;
    throw new Error(`Failed after ${maxAttempts} attempts: ${lastError?.message || 'Unknown error'}`);
  }

  async disconnect(): Promise<void> {
    if (this._pool) {
      await this._pool.end();
      this._pool = null;
    }
  }

  /**
   * Get the backend PID from a client connection and store it for cancellation.
   */
  private async _trackPid(client: PoolClient): Promise<number | null> {
    try {
      const res = await client.query('SELECT pg_backend_pid()');
      const pid = res.rows[0].pg_backend_pid;
      this._activePids.add(pid);
      return pid;
    } catch {
      return null;
    }
  }

  async executeSelect(query: string, maxRows: number): Promise<QueryResult> {
    if (!this._pool) throw new Error('Not connected');
    const client = await this._pool.connect();
    const errorHandler = (err: Error) => { console.warn('Active client error:', err.message); };
    client.on('error', errorHandler);
    let pid: number | null = null;
    let queryError: any = undefined;
    try {
      pid = await this._trackPid(client);
      await client.query('BEGIN');
      const prefix = 'DECLARE _sqlnb_cursor NO SCROLL CURSOR FOR ';
      await client.query(`${prefix}${query}`); // ignore-security
      const rawResult = await client.query({ text: `FETCH ${maxRows + 1} FROM _sqlnb_cursor`, rowMode: 'array' }); // ignore-security
      await client.query('CLOSE _sqlnb_cursor');
      await client.query('COMMIT');

      const mapped = mapArrayRowsToObjects(rawResult);
      let rows = mapped.rows;
      let hasMore = false;
      if (rows.length > maxRows) {
        hasMore = true;
        rows = rows.slice(0, maxRows);
      }

      return {
        rows: sanitizeRows(rows),
        fields: mapped.fields.map((f: any) => ({ name: f.name, dataTypeID: f.dataTypeID, tableID: f.tableID || 0, columnID: f.columnID || 0 })),
        rowCount: rows.length,
        command: 'SELECT',
        hasMore,
        pid: pid || undefined,
      };
    } catch (err: any) {
      queryError = err;
      if (err.position) {
        // Adjust position to account for the DECLARE cursor wrapper (length 43)
        const offset = 43;
        err.position = String(Math.max(1, Number(err.position) - offset));
      }
      try { await client.query('ROLLBACK'); } catch { }
      throw err;
    } finally {
      if (pid) this._activePids.delete(pid);
      client.release(queryError);
    }
  }

  async executeStatement(query: string): Promise<QueryResult> {
    if (!this._pool) throw new Error('Not connected');
    const client = await this._pool.connect();
    const errorHandler = (err: Error) => { console.warn('Active client error:', err.message); };
    client.on('error', errorHandler);
    let pid: number | null = null;
    let queryError: any = undefined;
    try {
      pid = await this._trackPid(client);
      let rawResult = await client.query({ text: query, rowMode: 'array' });
      
      // If multiple statements were executed, pg returns an array of results.
      // We take the last result to return to the user.
      if (Array.isArray(rawResult)) {
        rawResult = rawResult[rawResult.length - 1];
      }

      const mapped = mapArrayRowsToObjects(rawResult);
      return {
        rows: sanitizeRows(mapped.rows),
        fields: mapped.fields.map((f: any) => ({ name: f.name, dataTypeID: f.dataTypeID, tableID: f.tableID || 0, columnID: f.columnID || 0 })),
        rowCount: (rawResult as any).rowCount ?? 0,
        command: (rawResult as any).command || '',
        hasMore: false,
        pid: pid || undefined,
      };
    } catch (err: any) {
      queryError = err;
      throw err;
    } finally {
      if (pid) this._activePids.delete(pid);
      client.removeListener('error', errorHandler);
      client.release(queryError);
    }
  }

  async getEstimatedRows(query: string): Promise<number | undefined> {
    if (!this._pool) return undefined;
    const client = await this._pool.connect();
    try {
      const res = await client.query(`EXPLAIN (FORMAT JSON) ${query}`); // ignore-security
      if (res.rows && res.rows[0] && res.rows[0]['QUERY PLAN']) {
        return res.rows[0]['QUERY PLAN'][0].Plan['Plan Rows'];
      }
      return undefined;
    } catch {
      return undefined;
    } finally {
      client.release();
    }
  }

  async cancelQuery(_pid?: number): Promise<void> {
    if (!this._pool) return;
    if (_pid) {
      // Cancel a specific PID
      const client = await this._pool.connect();
      try {
        await client.query(`SELECT pg_terminate_backend($1)`, [_pid]);
      } finally {
        client.release();
      }
      return;
    }
    // Cancel ALL active queries
    const pids = Array.from(this._activePids);
    if (pids.length === 0) return;
    const client = await this._pool.connect();
    try {
      for (const pid of pids) {
        await client.query(`SELECT pg_terminate_backend($1)`, [pid]);
      }
    } finally {
      client.release();
    }
  }

  async getBackendPid(): Promise<number | undefined> {
    // Return any currently tracked active PID if available
    const first = this._activePids.values().next();
    return first.done ? undefined : first.value;
  }

  async executeRaw(query: string): Promise<{ rows: Record<string, any>[]; fields?: { name: string }[] }> {
    if (!this._pool) throw new Error('Not connected');
    const client = await this._pool.connect();
    const errorHandler = (err: Error) => { console.warn('Active client error:', err.message); };
    client.on('error', errorHandler);
    let pid: number | null = null;
    let queryError: any = undefined;
    try {
      pid = await this._trackPid(client);
      const rawResult = await client.query({ text: query, rowMode: 'array' });
      const mapped = mapArrayRowsToObjects(rawResult);
      return { 
        rows: sanitizeRows(mapped.rows),
        fields: mapped.fields.map((f: any) => ({ name: f.name }))
      };
    } catch (err: any) {
      queryError = err;
      throw err;
    } finally {
      if (pid) this._activePids.delete(pid);
      client.removeListener('error', errorHandler);
      client.release(queryError);
    }
  }

  async executeStream(
    query: string,
    batchSize: number,
    onBatch: (rows: Record<string, any>[], fields: { name: string }[]) => Promise<void>
  ): Promise<void> {
    if (!this._pool) throw new Error('Not connected');
    const client = await this._pool.connect();
    const errorHandler = (err: Error) => { console.warn('Active client error:', err.message); };
    client.on('error', errorHandler);
    let pid: number | null = null;
    let queryError: any = undefined;
    try {
      pid = await this._trackPid(client);
      await client.query('BEGIN');
      const cursorName = `_sqlnb_export_cursor`;
      await client.query(`DECLARE ${cursorName} NO SCROLL CURSOR FOR ${query}`); // ignore-security
      
      let hasMore = true;
      while (hasMore) {
        const rawResult = await client.query({ text: `FETCH ${batchSize} FROM ${cursorName}`, rowMode: 'array' }); // ignore-security
        const mapped = mapArrayRowsToObjects(rawResult);
        const rows = mapped.rows;
        if (rows.length === 0) {
          hasMore = false;
        } else {
          await onBatch(sanitizeRows(rows), mapped.fields.map((f: any) => ({ name: f.name })));
        }
      }
      
      await client.query('CLOSE _sqlnb_export_cursor');
      await client.query('COMMIT');
    } catch (err: any) {
      queryError = err;
      try { await client.query('ROLLBACK'); } catch { }
      throw err;
    } finally {
      if (pid) this._activePids.delete(pid);
      client.removeListener('error', errorHandler);
      client.release(queryError);
    }
  }
}
