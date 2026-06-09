import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { PostgresDriver } from './drivers/postgres';
import { DuckDbDriver } from './drivers/duckdb';
import { IDatabaseDriver } from './drivers/types';
import { buildAggregationQuery } from './engines/chart-engine';
import { buildSummaryQuery } from './engines/summary-engine';
import { buildSchemaQuery, parseSchemaRows, buildConstraintQuery, parseConstraintRows } from './engines/schema-engine';
import { connectionStore } from './services/connection-store';
import { projectStore } from './services/project-store';
import { cleanTrailingSemicolons } from './utils/sql-utils';
import { stream } from 'hono/streaming';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as crypto from 'crypto';
// @ts-ignore
import parquet from '@dsnp/parquetjs';

const app = new Hono();

const formatDbError = (err: any): string => {
  let msg = err.message || String(err);
  if (err.detail) {
    msg += `\nDetail: ${err.detail}`;
  }
  if (err.hint) {
    msg += `\nHint: ${err.hint}`;
  }
  return msg;
};

app.use('*', cors({
  origin: 'http://localhost:5123'
}));

// --- Project Storage Endpoints ---

app.get('/projects', (c) => {
  try {
    const projects = projectStore.listProjects();
    return c.json({ success: true, projects });
  } catch (err: any) {
    return c.json({ success: false, error: err.message });
  }
});

app.get('/projects/:id', (c) => {
  try {
    const id = c.req.param('id');
    const project = projectStore.getProject(id);
    if (!project) return c.json({ success: false, error: 'Project not found' }, 404);
    return c.json({ success: true, project });
  } catch (err: any) {
    return c.json({ success: false, error: err.message });
  }
});

app.post('/projects/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const { name, cells, history } = await c.req.json();
    if (!name || !cells) {
      return c.json({ success: false, error: 'Missing name or cells' }, 400);
    }
    const saved = projectStore.saveProject(id, name, cells, history);
    return c.json({ success: true, project: saved });
  } catch (err: any) {
    return c.json({ success: false, error: err.message });
  }
});

app.delete('/projects/:id', (c) => {
  try {
    const id = c.req.param('id');
    const success = projectStore.deleteProject(id);
    return c.json({ success });
  } catch (err: any) {
    return c.json({ success: false, error: err.message });
  }
});


// Global state for a single user
let globalDriver: IDatabaseDriver | null = null;
let globalDuckDbDriver = new DuckDbDriver();
let currentDbName: string = '';
let isExecuting: boolean = false;
const resultStore = new Map<string, { query: string; rows: any[]; columns: string[] }>();

app.get('/', (c) => c.text('SQL Notebook Backend is running!'));

// --- Connection Storage Endpoints ---

app.get('/saved-connections', (c) => {
  try {
    const connections = connectionStore.getAll();
    return c.json({ success: true, connections });
  } catch (err: any) {
    return c.json({ success: false, error: err.message });
  }
});

app.post('/saved-connections', async (c) => {
  try {
    const { name, driver, connectionString, credentials } = await c.req.json();
    if (!name || !driver || !connectionString) {
      return c.json({ success: false, error: 'Missing required fields' });
    }
    const saved = connectionStore.save(name, driver, connectionString, credentials);
    return c.json({ success: true, connection: saved });
  } catch (err: any) {
    return c.json({ success: false, error: err.message });
  }
});

app.put('/saved-connections/:id', async (c) => {
  try {
    const id = parseInt(c.req.param('id'), 10);
    const { name, driver, connectionString, credentials } = await c.req.json();
    if (!name || !driver || !connectionString) {
      return c.json({ success: false, error: 'Missing required fields' });
    }
    const updated = connectionStore.update(id, name, driver, connectionString, credentials);
    return c.json({ success: true, connection: updated });
  } catch (err: any) {
    return c.json({ success: false, error: err.message });
  }
});

app.delete('/saved-connections/:id', (c) => {
  try {
    const id = parseInt(c.req.param('id'), 10);
    const success = connectionStore.delete(id);
    return c.json({ success });
  } catch (err: any) {
    return c.json({ success: false, error: err.message });
  }
});

// --- Database Connection Endpoints ---


app.post('/connect', async (c) => {
  const { connectionString } = await c.req.json();
  try {
    if (globalDriver) {
      await globalDriver.disconnect();
    }
    globalDriver = new PostgresDriver();
    await globalDriver.connect(connectionString);
    
    try {
      currentDbName = new URL(connectionString).pathname.slice(1) || 'postgres';
    } catch {
      currentDbName = 'postgres';
    }
    
    return c.json({ success: true, dbName: currentDbName, driverType: 'postgres' });
  } catch (err: any) {
    globalDriver = null;
    return c.json({ success: false, error: formatDbError(err) });
  }
});

app.post('/setup-local-db', async (c) => {
  const defaultConnections = [
    'postgresql://postgres@localhost:5432/postgres',
    'postgresql://localhost:5432/postgres',
    'postgresql://postgres:postgres@localhost:5432/postgres',
    'postgresql://postgres:password@localhost:5432/postgres'
  ];

  let testDriver = new PostgresDriver();
  let connectedString = '';
  let lastErr: any = null;

  for (const connStr of defaultConnections) {
    try {
      await testDriver.connect(connStr);
      connectedString = connStr;
      break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!connectedString) {
    return c.json({
      success: false,
      error: `Could not connect to PostgreSQL on localhost:5432 with default credentials.\n` +
             `Please verify PostgreSQL is running.\n` +
             `Detail: ${lastErr?.message || 'Unknown error'}`
    });
  }

  // Check if sql_notebook_test database exists
  let dbExists = false;
  try {
    const res = await testDriver.executeRaw("SELECT 1 FROM pg_database WHERE datname = 'sql_notebook_test'");
    if (res.rows && res.rows.length > 0) {
      dbExists = true;
    }
  } catch (err) {
    console.error('Error checking if db exists:', err);
  }

  // If not, create it
  if (!dbExists) {
    try {
      await testDriver.executeRaw('CREATE DATABASE sql_notebook_test');
    } catch (err: any) {
      await testDriver.disconnect();
      return c.json({
        success: false,
        error: `Connected to PostgreSQL but failed to create 'sql_notebook_test' database.\nDetail: ${err.message}`
      });
    }
  }

  // Disconnect from the main database
  await testDriver.disconnect();

  // Connect to the new sql_notebook_test database to create tables and mock data
  const targetConnStr = connectedString.replace(/\/postgres$/, '/sql_notebook_test');

  if (globalDriver) {
    await globalDriver.disconnect();
  }
  globalDriver = new PostgresDriver();

  try {
    await globalDriver.connect(targetConnStr);
    currentDbName = 'sql_notebook_test';

    // Create employees table
    await globalDriver.executeStatement(`
      CREATE TABLE IF NOT EXISTS employees (
        id SERIAL PRIMARY KEY,
        first_name VARCHAR(50) NOT NULL,
        last_name VARCHAR(50) NOT NULL,
        email VARCHAR(100) UNIQUE,
        department VARCHAR(50) NOT NULL,
        salary NUMERIC(10, 2) NOT NULL,
        hire_date DATE NOT NULL
      )
    `);

    // Check if empty
    const empCount = await globalDriver.executeRaw('SELECT COUNT(*) AS cnt FROM employees');
    const hasEmployees = empCount.rows && empCount.rows[0] && Number(empCount.rows[0].cnt) > 0;

    if (!hasEmployees) {
      await globalDriver.executeStatement(`
        INSERT INTO employees (first_name, last_name, email, department, salary, hire_date) VALUES
        ('Alice', 'Smith', 'alice.smith@example.com', 'Engineering', 95000.00, '2023-01-15'),
        ('Bob', 'Jones', 'bob.jones@example.com', 'Marketing', 75000.00, '2023-03-20'),
        ('Charlie', 'Brown', 'charlie.brown@example.com', 'Engineering', 105000.00, '2022-11-10'),
        ('Diana', 'Prince', 'diana.prince@example.com', 'Product', 88000.00, '2024-02-01'),
        ('Evan', 'Wright', 'evan.wright@example.com', 'Sales', 65000.00, '2023-08-15')
      `);
    }

    // Create sales table
    await globalDriver.executeStatement(`
      CREATE TABLE IF NOT EXISTS sales (
        id SERIAL PRIMARY KEY,
        employee_id INT REFERENCES employees(id) ON DELETE CASCADE,
        amount NUMERIC(10, 2) NOT NULL,
        sale_date DATE NOT NULL
      )
    `);

    // Check if empty
    const salesCount = await globalDriver.executeRaw('SELECT COUNT(*) AS cnt FROM sales');
    const hasSales = salesCount.rows && salesCount.rows[0] && Number(salesCount.rows[0].cnt) > 0;

    if (!hasSales) {
      await globalDriver.executeStatement(`
        INSERT INTO sales (employee_id, amount, sale_date) VALUES
        (1, 1500.00, '2026-05-10'),
        (2, 1200.50, '2026-05-10'),
        (3, 2400.00, '2026-05-11'),
        (5, 3400.00, '2026-05-12'),
        (1, 450.00, '2026-05-13'),
        (2, 850.00, '2026-05-14'),
        (5, 2100.25, '2026-05-15')
      `);
    }

    // Save this connection to ConnectionStore
    const saved = connectionStore.save('Local Test Database', 'postgres', targetConnStr);

    return c.json({
      success: true,
      dbName: 'sql_notebook_test',
      driverType: 'postgres',
      connection: saved
    });
  } catch (err: any) {
    if (globalDriver) {
      await globalDriver.disconnect();
      globalDriver = null;
    }
    currentDbName = '';
    return c.json({
      success: false,
      error: `Connected to PostgreSQL and created 'sql_notebook_test' but failed to setup tables/connection.\nDetail: ${err.message}`
    });
  }
});

app.post('/disconnect', async (c) => {
  if (globalDriver) {
    try { await globalDriver.disconnect(); } catch {}
    globalDriver = null;
    currentDbName = '';
  }
  resultStore.clear();
  return c.json({ success: true });
});

app.get('/db-privileges', async (c) => {
  if (!globalDriver || !globalDriver.isConnected()) {
    return c.json({ success: false, error: 'Not connected to a database. Use the connection block to connect first.' }, 400);
  }
  try {
    const schemaQuery = `
      SELECT 
        nspname AS schema_name,
        has_schema_privilege(current_user, nspname, 'USAGE') AS has_usage,
        has_schema_privilege(current_user, nspname, 'CREATE') AS has_create
      FROM pg_namespace
      WHERE nspname NOT LIKE 'pg_temp%' AND nspname NOT LIKE 'pg_toast%' AND nspname != 'information_schema'
      ORDER BY schema_name;
    `;
    const relationQuery = `
      SELECT 
        n.nspname AS schema_name,
        c.relname AS relation_name,
        CASE c.relkind
          WHEN 'r' THEN 'table'
          WHEN 'v' THEN 'view'
          WHEN 'm' THEN 'materialized_view'
          WHEN 'f' THEN 'foreign_table'
          WHEN 'p' THEN 'partitioned_table'
        END AS relation_type,
        has_table_privilege(current_user, c.oid, 'SELECT') AS can_select,
        has_table_privilege(current_user, c.oid, 'INSERT') AS can_insert,
        has_table_privilege(current_user, c.oid, 'UPDATE') AS can_update,
        has_table_privilege(current_user, c.oid, 'DELETE') AS can_delete,
        has_table_privilege(current_user, c.oid, 'TRUNCATE') AS can_truncate,
        has_table_privilege(current_user, c.oid, 'REFERENCES') AS can_reference,
        has_table_privilege(current_user, c.oid, 'TRIGGER') AS can_trigger
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind IN ('r', 'v', 'm', 'f', 'p')
        AND n.nspname NOT IN ('pg_catalog', 'information_schema')
      ORDER BY schema_name, relation_type, relation_name;
    `;
    const userQuery = `SELECT current_user AS username, current_database() AS dbname`;

    const [schemasRes, relationsRes, userRes] = await Promise.all([
      globalDriver.executeRaw(schemaQuery),
      globalDriver.executeRaw(relationQuery),
      globalDriver.executeRaw(userQuery)
    ]);

    return c.json({
      success: true,
      currentUser: userRes.rows[0]?.username || 'unknown',
      currentDatabase: userRes.rows[0]?.dbname || 'unknown',
      schemas: schemasRes.rows,
      relations: relationsRes.rows
    });
  } catch (err: any) {
    return c.json({ success: false, error: err.message });
  }
});


app.post('/execute', async (c) => {
  const { query, cellName, maxRows = 500, sortColumn, sortDirection, filterExpr, profile, profileColumn } = await c.req.json();
  if (!globalDriver || !globalDriver.isConnected()) {
    return c.json({ error: 'Not connected to a database. Use the connection block to connect first.' });
  }
  
  const start = performance.now();
  try {
    const cleanQuery = cleanTrailingSemicolons(query);
    const withoutComments = cleanQuery.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, '').trim();
    const isSelect = /^(SELECT|WITH|VALUES|TABLE|\()/i.test(withoutComments);
    
    let finalQuery = cleanQuery;
    if (isSelect && (sortColumn || filterExpr)) {
      let wrapper = `SELECT * FROM (\n${cleanQuery}\n) AS _sqlnb_wrapped`;
      if (filterExpr) {
        // Basic validation: block semicolons and dangerous multi-statement patterns
        const normalizedFilter = filterExpr.replace(/\s+/g, ' ').trim();
        if (/;/.test(normalizedFilter) || /\b(DROP|ALTER|CREATE|INSERT|UPDATE|DELETE|TRUNCATE|GRANT|REVOKE|EXEC)\b/i.test(normalizedFilter)) {
          return c.json({ error: 'Invalid filter expression: contains disallowed SQL keywords', elapsedMs: performance.now() - start });
        }
        wrapper += `\nWHERE ${filterExpr}`;
      }
      if (sortColumn) {
        const safeSortCol = sortColumn.replace(/"/g, '""');
        const safeSortDir = String(sortDirection).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
        wrapper += `\nORDER BY "${safeSortCol}" ${safeSortDir} NULLS LAST`;
      }
      finalQuery = wrapper;
    }

    if (profile && isSelect) {
      const typeCheckResult = await globalDriver.executeSelect(`SELECT * FROM (\n${cleanQuery}\n) AS _sqlnb_type_check`, 0);
      const columnTypes: Record<string, 'numeric' | 'date' | 'string'> = {};
      typeCheckResult.fields.forEach((f: any) => {
        let typeStr = 'string';
        const t = f.dataTypeID;
        // Postgres type IDs: 20=int8, 21=int2, 23=int4, 26=oid, 700=float4, 701=float8, 1700=numeric
        if (t === 20 || t === 21 || t === 23 || t === 26 || t === 700 || t === 701 || t === 1700) {
            typeStr = 'numeric';
        } 
        // 1082=date, 1114=timestamp, 1184=timestamptz, 1083=time, 1266=timetz
        else if (t === 1082 || t === 1114 || t === 1184 || t === 1083 || t === 1266) {
            typeStr = 'date';
        }
        columnTypes[f.name] = typeStr as 'numeric' | 'date' | 'string';
      });
      finalQuery = buildSummaryQuery(finalQuery, columnTypes, profileColumn);
    }
    
    isExecuting = true;
    const result = isSelect 
      ? await globalDriver.executeSelect(finalQuery, maxRows)
      : await globalDriver.executeStatement(finalQuery);
    isExecuting = false;
      
    if (result.rows && result.fields) {
      resultStore.set(cellName, { 
        query: cleanQuery, 
        rows: result.rows, 
        columns: result.fields.map((f: any) => f.name) 
      });
    }

    let totalRowCount = undefined;
    if (result.hasMore && isSelect) {
      try {
        let countQuery = `SELECT COUNT(*) AS cnt FROM (\n${cleanQuery}\n) AS _sqlnb_count`;
        if (filterExpr) {
          countQuery = `SELECT COUNT(*) AS cnt FROM (\nSELECT * FROM (\n${cleanQuery}\n) AS _sqlnb_wrapped\nWHERE ${filterExpr}\n) AS _sqlnb_count`;
        }
        const countResult = await globalDriver.executeRaw(countQuery);
        if (countResult.rows?.[0]) totalRowCount = Number(countResult.rows[0].cnt);
      } catch {}
    }

    return c.json({
      rows: result.rows || [],
      fields: result.fields || [],
      rowCount: result.rowCount ?? 0,
      command: result.command || 'QUERY',
      elapsedMs: performance.now() - start,
      hasMore: result.hasMore || false,
      maxRows,
      totalRowCount,
    });
  } catch (err: any) {
    isExecuting = false;
    return c.json({ error: formatDbError(err), elapsedMs: performance.now() - start, query });
  }
});

app.get('/api/fs/suggest', async (c) => {
  try {
    const inputPath = c.req.query('path') || '';
    
    // If the user types a bare filename (no slashes) and it's at least 3 chars, perform a fast local search
    if (inputPath.length >= 3 && !inputPath.includes('/') && !inputPath.includes('\\\\')) {
      try {
        const { execSync } = require('child_process');
        // Ignore node_modules and .git, search for matching filename
        const projectRoot = path.resolve(__dirname, '../../');
        const cmd = `find . -type f -not -path "*/node_modules/*" -not -path "*/.git/*" -iname "*${inputPath}*" | head -n 20`;
        const output = execSync(cmd, { encoding: 'utf-8', cwd: projectRoot });
        const lines = output.split('\\n').filter((l: string) => l.trim().length > 0);
        
        if (lines.length > 0) {
          const suggestions = lines.map((l: string) => {
            const fullPath = path.resolve(projectRoot, l);
            return {
              name: path.basename(l),
              isDirectory: false,
              path: fullPath
            };
          });
          return c.json({ suggestions });
        }
      } catch (e) {
        // Fall back to regular logic if find fails
      }
    }

    // Default to os homedir if empty
    let searchPath = inputPath;
    if (!searchPath) {
      searchPath = os.homedir();
    }
    
    // Resolve absolute path
    const resolvedPath = path.resolve(searchPath);
    let dirToRead = resolvedPath;
    let filePrefix = '';
    
    try {
      const stats = fs.statSync(resolvedPath);
      if (!stats.isDirectory()) {
        dirToRead = path.dirname(resolvedPath);
        filePrefix = path.basename(resolvedPath);
      } else if (!inputPath.endsWith(path.sep) && inputPath.length > 0) {
        // If it's a directory but user hasn't typed the trailing slash, 
        // they might still be typing the directory name itself
        dirToRead = path.dirname(resolvedPath);
        filePrefix = path.basename(resolvedPath);
      }
    } catch {
      // Path doesn't exist yet, we are typing a filename
      dirToRead = path.dirname(resolvedPath);
      filePrefix = path.basename(resolvedPath);
    }

    if (!fs.existsSync(dirToRead)) {
      return c.json({ suggestions: [] });
    }

    const files = fs.readdirSync(dirToRead, { withFileTypes: true });
    
    const suggestions = files
      .filter(f => !filePrefix || f.name.toLowerCase().startsWith(filePrefix.toLowerCase()))
      .filter(f => !f.name.startsWith('.')) // hide hidden files
      .map(f => {
        const isDir = f.isDirectory();
        return {
          name: f.name,
          isDirectory: isDir,
          path: path.join(dirToRead, f.name) + (isDir ? path.sep : '')
        };
      });
      
    // Sort directories first, then alphabetical
    suggestions.sort((a, b) => {
      if (a.isDirectory && !b.isDirectory) return -1;
      if (!a.isDirectory && b.isDirectory) return 1;
      return a.name.localeCompare(b.name);
    });

    return c.json({ suggestions: suggestions.slice(0, 50) });
  } catch (err: any) {
    return c.json({ error: err.message, suggestions: [] });
  }
});

app.post('/execute-duckdb', async (c) => {
  const { query, cellName, maxRows = 500, sortColumn, sortDirection, filterExpr } = await c.req.json();
  const start = performance.now();
  try {
    const cleanQuery = cleanTrailingSemicolons(query);
    const withoutComments = cleanQuery.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, '').trim();
    const isSelect = /^(SELECT|WITH|VALUES|TABLE|\()/i.test(withoutComments);
    
    let finalQuery = cleanQuery;
    if (isSelect && (sortColumn || filterExpr)) {
      let wrapper = `SELECT * FROM (\n${cleanQuery}\n) AS _sqlnb_wrapped`;
      if (filterExpr) {
        wrapper += `\nWHERE ${filterExpr}`;
      }
      if (sortColumn) {
        const safeSortCol = sortColumn.replace(/"/g, '""');
        const safeSortDir = String(sortDirection).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
        wrapper += `\nORDER BY "${safeSortCol}" ${safeSortDir} NULLS LAST`;
      }
      finalQuery = wrapper;
    }

    isExecuting = true;
    const result = isSelect 
      ? await globalDuckDbDriver.executeSelect(finalQuery, maxRows)
      : await globalDuckDbDriver.executeStatement(finalQuery);
    isExecuting = false;
      
    if (result.rows && result.fields) {
      resultStore.set(cellName, { 
        query: cleanQuery, 
        rows: result.rows, 
        columns: result.fields.map((f: any) => f.name) 
      });
    }

    return c.json({
      rows: result.rows || [],
      fields: result.fields || [],
      rowCount: result.rowCount ?? 0,
      command: result.command || 'QUERY',
      elapsedMs: performance.now() - start,
      hasMore: result.hasMore || false,
      maxRows,
    });
  } catch (err: any) {
    isExecuting = false;
    return c.json({ error: formatDbError(err), elapsedMs: performance.now() - start, query });
  }
});

app.post('/cancel', async (c) => {
  if (!globalDriver || !isExecuting) return c.json({ success: false });
  try {
    await globalDriver.cancelQuery();
    return c.json({ success: true });
  } catch (err: any) {
    return c.json({ success: false, error: err.message });
  }
});

app.post('/schema-load', async (c) => {
  if (!globalDriver || !globalDriver.isConnected()) return c.json({ error: 'Not connected' });
  const start = performance.now();
  try {
    const query = buildSchemaQuery();
    const result = await globalDriver.executeRaw(query);
    const tables = parseSchemaRows(result.rows || []);
    
    const constraintQueries = buildConstraintQuery();
    const fkResult = await globalDriver.executeRaw(constraintQueries.fkQuery);
    const pkResult = await globalDriver.executeRaw(constraintQueries.pkQuery);
    const constraints = parseConstraintRows(fkResult.rows || [], pkResult.rows || []);

    return c.json({ tables, foreignKeys: constraints.foreignKeys, primaryKeys: constraints.primaryKeys, elapsedMs: performance.now() - start });
  } catch (err: any) {
    return c.json({ error: formatDbError(err), elapsedMs: performance.now() - start });
  }
});

const cleanObjectName = (name: string): string => {
  if (!name) return '';
  return name.replace(/^["']|["']$/g, '').trim();
};

const parseFullTableName = (fullName: string, defaultSchema = 'public'): { schema: string; table: string } => {
  const parts = fullName.split('.');
  if (parts.length === 2) {
    return {
      schema: cleanObjectName(parts[0]),
      table: cleanObjectName(parts[1])
    };
  }
  return {
    schema: defaultSchema,
    table: cleanObjectName(fullName)
  };
};

app.post('/view-ddl', async (c) => {
  if (!globalDriver || !globalDriver.isConnected()) {
    return c.json({ error: 'Not connected to a database. Use the connection block to connect first.' });
  }
  try {
    const { tableName, tableType, schemaName } = await c.req.json();
    if (!tableName) {
      return c.json({ error: 'Missing tableName' }, 400);
    }
    
    const parsed = parseFullTableName(tableName, schemaName || 'public');
    const resolvedTable = parsed.table;
    let resolvedSchema = parsed.schema;
    let resolvedType = tableType;

    // Auto-detect schema and type if not specified or unrecognized
    if (!resolvedType || resolvedType === 'unknown' || resolvedType === 'other') {
      const detectQuery = `
        SELECT 
          n.nspname AS schema_name,
          CASE c.relkind
            WHEN 'r' THEN 'table'
            WHEN 'v' THEN 'view'
            WHEN 'm' THEN 'materialized_view'
            ELSE 'table'
          END AS table_type
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relname = '${resolvedTable.replace(/'/g, "''")}'
          ${resolvedSchema ? `AND n.nspname = '${resolvedSchema.replace(/'/g, "''")}'` : ''}
        LIMIT 1;
      `;
      const detectResult = await globalDriver.executeRaw(detectQuery);
      if (detectResult.rows && detectResult.rows.length > 0) {
        resolvedType = detectResult.rows[0].table_type;
        resolvedSchema = detectResult.rows[0].schema_name;
      } else {
        resolvedType = 'table';
      }
    }

    let ddl = '';
    if (resolvedType === 'materialized_view') {
      const ddlQuery = `SELECT definition FROM pg_matviews WHERE schemaname = '${resolvedSchema.replace(/'/g, "''")}' AND matviewname = '${resolvedTable.replace(/'/g, "''")}'`;
      const ddlResult = await globalDriver.executeRaw(ddlQuery);
      if (ddlResult.rows && ddlResult.rows.length > 0) {
        const row = ddlResult.rows[0];
        ddl = row.definition || row.sql || row.pg_get_viewdef || '';
        if (ddl && !ddl.trim().toUpperCase().startsWith('CREATE')) {
          ddl = `CREATE MATERIALIZED VIEW ${resolvedSchema !== 'public' ? resolvedSchema + '.' : ''}${resolvedTable} AS\n${ddl}`;
        }
      } else {
        throw new Error('No DDL definition returned by the database.');
      }
    } else if (resolvedType === 'view') {
      const ddlQuery = `SELECT pg_get_viewdef('${resolvedSchema.replace(/'/g, "''")}."${resolvedTable.replace(/"/g, '""')}"'::regclass, true) AS definition`;
      const ddlResult = await globalDriver.executeRaw(ddlQuery);
      if (ddlResult.rows && ddlResult.rows.length > 0) {
        const row = ddlResult.rows[0];
        ddl = row.definition || row.sql || row.pg_get_viewdef || '';
        if (ddl && !ddl.trim().toUpperCase().startsWith('CREATE')) {
          ddl = `CREATE OR REPLACE VIEW ${resolvedSchema !== 'public' ? resolvedSchema + '.' : ''}${resolvedTable} AS\n${ddl}`;
        }
      } else {
        throw new Error('No DDL definition returned by the database.');
      }
    } else {
      // Generate CREATE TABLE DDL
      const colQuery = `
        SELECT 
          column_name, 
          CASE 
            WHEN data_type = 'USER-DEFINED' THEN udt_name
            WHEN data_type = 'ARRAY' THEN udt_name || '[]'
            ELSE data_type
          END AS data_type,
          character_maximum_length, 
          is_nullable, 
          column_default
        FROM information_schema.columns 
        WHERE table_schema = '${resolvedSchema.replace(/'/g, "''")}' AND table_name = '${resolvedTable.replace(/'/g, "''")}'
        ORDER BY ordinal_position;
      `;
      const colResult = await globalDriver.executeRaw(colQuery);
      if (!colResult.rows || colResult.rows.length === 0) {
        throw new Error(`Table '${resolvedSchema}.${resolvedTable}' not found or has no columns.`);
      }

      const pkQuery = `
        SELECT a.attname AS column_name
        FROM pg_constraint c
        JOIN pg_namespace n ON n.oid = c.connamespace
        JOIN pg_class cl ON cl.oid = c.conrelid
        CROSS JOIN LATERAL unnest(c.conkey) AS cols(attnum)
        JOIN pg_attribute a ON a.attrelid = cl.oid AND a.attnum = cols.attnum
        WHERE n.nspname = '${resolvedSchema.replace(/'/g, "''")}' AND cl.relname = '${resolvedTable.replace(/'/g, "''")}' AND c.contype = 'p';
      `;
      const pkResult = await globalDriver.executeRaw(pkQuery);
      const pkCols = (pkResult.rows || []).map(r => r.column_name);

      const colDefs = colResult.rows.map(col => {
        let typeStr = col.data_type;
        if (col.character_maximum_length) {
          typeStr += `(${col.character_maximum_length})`;
        }
        const nullStr = col.is_nullable === 'NO' ? 'NOT NULL' : '';
        const defaultStr = col.column_default ? `DEFAULT ${col.column_default}` : '';
        return `  "${col.column_name}" ${typeStr} ${nullStr} ${defaultStr}`.trim();
      });

      if (pkCols.length > 0) {
        colDefs.push(`  CONSTRAINT "${resolvedTable}_pkey" PRIMARY KEY (${pkCols.map(c => `"${c}"`).join(', ')})`);
      }

      ddl = `CREATE TABLE ${resolvedSchema !== 'public' ? `"${resolvedSchema}".` : ''}"${resolvedTable}" (\n${colDefs.map(d => `  ${d}`).join(',\n')}\n);`;
    }

    return c.json({ ddl });
  } catch (err: any) {
    return c.json({ error: formatDbError(err) });
  }
});

app.post('/drop-object', async (c) => {
  if (!globalDriver || !globalDriver.isConnected()) {
    return c.json({ error: 'Not connected to a database. Use the connection block to connect first.' });
  }
  try {
    const { tableName, tableType, schemaName } = await c.req.json();
    if (!tableName || !tableType) {
      return c.json({ error: 'Missing tableName or tableType' }, 400);
    }

    const parsed = parseFullTableName(tableName, schemaName || 'public');
    const resolvedTable = parsed.table;
    const resolvedSchema = parsed.schema;

    const escapedSchema = resolvedSchema.replace(/"/g, '""');
    const escapedTable = resolvedTable.replace(/"/g, '""');
    
    let dropQuery: string;
    if (tableType === 'materialized_view') {
      dropQuery = `DROP MATERIALIZED VIEW IF EXISTS "${escapedSchema}"."${escapedTable}"`;
    } else if (tableType === 'view') {
      dropQuery = `DROP VIEW IF EXISTS "${escapedSchema}"."${escapedTable}"`;
    } else {
      return c.json({ error: `Cannot drop object of type ${tableType}` }, 400);
    }

    await globalDriver.executeStatement(dropQuery);
    return c.json({ success: true });
  } catch (err: any) {
    return c.json({ error: formatDbError(err) });
  }
});



app.post('/chart-aggregate', async (c) => {
  const { datasetKey, xCol, yCol, aggFn, colorCol, extraYCols } = await c.req.json();
  const stored = resultStore.get(datasetKey);
  if (!stored) return c.json({ error: `No data for table '${datasetKey}'. Run SQL cell first.` });
  if (!globalDriver || !globalDriver.isConnected()) return c.json({ error: 'Not connected' });
  
  const cleanQuery = cleanTrailingSemicolons(stored.query);
  const q = buildAggregationQuery(cleanQuery, xCol, yCol, aggFn, colorCol, extraYCols);
  const start = performance.now();
  try {
    const res = await globalDriver.executeRaw(q);
    return c.json({ 
      rows: res.rows || [], 
      fields: res.fields || [],
      elapsedMs: performance.now() - start 
    });
  } catch (err: any) {
    return c.json({ error: formatDbError(err), elapsedMs: performance.now() - start });
  }
});

app.post('/export', async (c) => {
  const contentType = c.req.header('content-type') || '';
  let body: any = {};
  if (contentType.includes('application/json')) {
    body = await c.req.json();
  } else {
    body = await c.req.parseBody();
  }
  const query = body.query as string;
  const format = body.format as string;
  const sortColumn = body.sortColumn as string | undefined;
  const sortDirection = body.sortDirection as string | undefined;
  const filterExpr = body.filterExpr as string | undefined;
  const cellName = body.cellName as string || 'export';
  const batchSize = Number(body.batchSize) || 2000;

  const driver = globalDriver;
  if (!driver || !driver.isConnected()) {
    return c.text('Not connected to a database. Use the connection block to connect first.', 400);
  }

  const cleanQuery = cleanTrailingSemicolons(query);
  const withoutComments = cleanQuery.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, '').trim();
  const isSelect = /^(SELECT|WITH|VALUES|TABLE|\()/i.test(withoutComments);

  if (!isSelect) {
    return c.text('Only SELECT queries can be exported.', 400);
  }

  let finalQuery = cleanQuery;
  if (sortColumn || filterExpr) {
    let wrapper = `SELECT * FROM (\n${cleanQuery}\n) AS _sqlnb_wrapped`;
    if (filterExpr) {
      wrapper += `\nWHERE ${filterExpr}`;
    }
    if (sortColumn) {
      const safeSortCol = sortColumn.replace(/"/g, '""');
      const safeSortDir = String(sortDirection).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
      wrapper += `\nORDER BY "${safeSortCol}" ${safeSortDir} NULLS LAST`;
    }
    finalQuery = wrapper;
  }

  const safeFilename = String(cellName).replace(/[^a-zA-Z0-9_-]/g, '_');

  if (format === 'parquet') {
    const tempFilePath = path.join(os.tmpdir(), `export_${crypto.randomUUID()}.parquet`);
    let writer: any = null;
    try {
      await driver.executeStream(finalQuery, batchSize, async (rows, fields) => {
        if (!writer) {
          const schemaFields: Record<string, any> = {};
          fields.forEach((f) => {
            let pType = 'UTF8';
            const t = (f as any).dataTypeID;
            if (t === 20 || t === 21 || t === 23 || t === 26) {
              pType = 'INT64';
            } else if (t === 700 || t === 701 || t === 1700) {
              pType = 'DOUBLE';
            } else if (t === 16) {
              pType = 'BOOLEAN';
            }
            schemaFields[f.name] = { type: pType, optional: true };
          });
          const schema = new parquet.ParquetSchema(schemaFields);
          writer = await parquet.ParquetWriter.openFile(schema, tempFilePath);
        }

        for (const row of rows) {
          const formattedRow: Record<string, any> = {};
          for (const f of fields) {
            const val = row[f.name];
            if (val === null || val === undefined) {
              formattedRow[f.name] = undefined;
            } else {
              const t = (f as any).dataTypeID;
              if (t === 20 || t === 21 || t === 23 || t === 26) {
                const num = Number(val);
                formattedRow[f.name] = isNaN(num) ? undefined : num;
              } else if (t === 700 || t === 701 || t === 1700) {
                const num = Number(val);
                formattedRow[f.name] = isNaN(num) ? undefined : num;
              } else if (t === 16) {
                formattedRow[f.name] = val === true || val === 'true' || val === 1 || val === '1';
              } else {
                formattedRow[f.name] = String(val);
              }
            }
          }
          await writer.appendRow(formattedRow);
        }
      });

      if (writer) {
        await writer.close();
      } else {
        const schema = new parquet.ParquetSchema({});
        writer = await parquet.ParquetWriter.openFile(schema, tempFilePath);
        await writer.close();
      }

      c.header('Content-Type', 'application/octet-stream');
      c.header('Content-Disposition', `attachment; filename="${safeFilename}.parquet"`);

      return stream(c, async (stream) => {
        try {
          const fileStream = fs.createReadStream(tempFilePath);
          for await (const chunk of fileStream) {
            await stream.write(chunk);
          }
        } finally {
          try {
            await fs.promises.unlink(tempFilePath);
          } catch (unlinkErr) {
            console.error('Failed to delete temp parquet file:', unlinkErr);
          }
        }
      });
    } catch (err: any) {
      console.error('Error during Parquet export:', err);
      try {
        await fs.promises.unlink(tempFilePath);
      } catch {}
      return c.text(`Export failed: ${err.message || err}`, 500);
    }
  }

  // Handle CSV/Excel
  const isExcel = format === 'excel' || format === 'xlsx';
  const ext = format === 'csv' ? 'csv' : (format === 'xlsx' ? 'xlsx' : 'xls');
  c.header('Content-Type', format === 'csv' ? 'text/csv; charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  c.header('Content-Disposition', `attachment; filename="${safeFilename}.${ext}"`);

  return stream(c, async (stream) => {
    let headersWritten = false;
    let headersList: string[] = [];

    const escCsv = (val: unknown): string => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      if (str.includes(',') || str.includes('\n') || str.includes('"')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const escXml = (v: unknown): string => {
      if (v === null || v === undefined) return '';
      return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    };

    if (format === 'excel' || format === 'xlsx') {
      let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
      xml += '<?mso-application progid="Excel.Sheet"?>\n';
      xml += '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"\n';
      xml += '  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n';
      xml += `  <Worksheet ss:Name="Sheet1">\n    <Table>\n`;
      await stream.write(xml);
    }

    try {
      await driver.executeStream(finalQuery, batchSize, async (rows, fields) => {
        if (!headersWritten) {
          headersList = fields.map(f => f.name);
          if (format === 'csv') {
            const headerRow = headersList.map(h => escCsv(h)).join(',') + '\n';
            await stream.write(headerRow);
          } else {
            let headerRow = '      <Row>\n';
            for (const h of headersList) {
              headerRow += `        <Cell><Data ss:Type="String">${escXml(h)}</Data></Cell>\n`;
            }
            headerRow += '      </Row>\n';
            await stream.write(headerRow);
          }
          headersWritten = true;
        }

        if (format === 'csv') {
          let chunk = '';
          for (const row of rows) {
            chunk += headersList.map(h => escCsv(row[h])).join(',') + '\n';
          }
          await stream.write(chunk);
        } else {
          let chunk = '';
          for (const row of rows) {
            chunk += '      <Row>\n';
            for (const h of headersList) {
              const val = row[h];
              if (val === null || val === undefined) {
                chunk += '        <Cell><Data ss:Type="String"></Data></Cell>\n';
              } else if (typeof val === 'number') {
                chunk += `        <Cell><Data ss:Type="Number">${val}</Data></Cell>\n`;
              } else {
                chunk += `        <Cell><Data ss:Type="String">${escXml(val)}</Data></Cell>\n`;
              }
            }
            chunk += '      </Row>\n';
          }
          await stream.write(chunk);
        }
      });

      if (format === 'excel' || format === 'xlsx') {
        await stream.write('    </Table>\n  </Worksheet>\n</Workbook>');
      }
    } catch (err: any) {
      console.error('Error during streaming export:', err);
      if (format === 'csv') {
        await stream.write(`\nERROR: Export interrupted: ${err.message || err}\n`);
      } else {
        await stream.write(`\n<!-- ERROR: Export interrupted: ${escXml(err.message || err)} -->\n    </Table>\n  </Worksheet>\n</Workbook>`);
      }
    }
  });
});

const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3003;
serve({
  fetch: app.fetch,
  port
}, (info) => {
  console.log(`Backend running on http://localhost:${info.port}`);
});
