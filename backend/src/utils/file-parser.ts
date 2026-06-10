// @ts-ignore
import parquet from '@dsnp/parquetjs';
import * as XLSX from 'xlsx';
import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';

// ─── Interfaces ────────────────────────────────────────────────────────────────

export interface ParsedColumn {
  name: string;           // sanitized, deduplicated
  originalName: string;   // raw from file
  inferredType: string;   // PostgreSQL type
  sampleValues: (string | null)[];  // first few non-null values
  nullCount: number;
  totalCount: number;
}

export interface ParseResult {
  columns: ParsedColumn[];
  rows: Record<string, any>[];     // preview rows (first 50)
  totalRowCount: number;
  sheetNames?: string[];            // for Excel files
  activeSheet?: string;
  detectedDelimiter?: string;       // for CSV files
  hasHeaderRow: boolean;
}

export interface ParseOptions {
  sheetName?: string;
  headerRow?: boolean;
  delimiter?: string;
}

// ─── PostgreSQL Reserved Words ─────────────────────────────────────────────────

const PG_RESERVED_WORDS = new Set([
  'all', 'analyse', 'analyze', 'and', 'any', 'array', 'as', 'asc',
  'asymmetric', 'authorization', 'between', 'bigint', 'binary', 'bit',
  'boolean', 'both', 'case', 'cast', 'char', 'character', 'check',
  'coalesce', 'collate', 'collation', 'column', 'concurrently', 'constraint',
  'create', 'cross', 'current_catalog', 'current_date', 'current_role',
  'current_schema', 'current_time', 'current_timestamp', 'current_user',
  'default', 'deferrable', 'desc', 'distinct', 'do', 'else', 'end',
  'except', 'exists', 'extract', 'false', 'fetch', 'float', 'for',
  'foreign', 'freeze', 'from', 'full', 'grant', 'greatest', 'group',
  'having', 'ilike', 'in', 'initially', 'inner', 'inout', 'int',
  'integer', 'intersect', 'interval', 'into', 'is', 'isnull', 'join',
  'lateral', 'leading', 'least', 'left', 'like', 'limit', 'localtime',
  'localtimestamp', 'natural', 'not', 'notnull', 'null', 'nullif',
  'numeric', 'offset', 'on', 'only', 'or', 'order', 'out', 'outer',
  'overlaps', 'overlay', 'placing', 'position', 'primary', 'real',
  'references', 'returning', 'right', 'row', 'select', 'session_user',
  'setof', 'similar', 'smallint', 'some', 'substring', 'symmetric',
  'table', 'tablesample', 'then', 'time', 'timestamp', 'to', 'trailing',
  'treat', 'trim', 'true', 'union', 'unique', 'user', 'using', 'values',
  'varchar', 'variadic', 'verbose', 'when', 'where', 'window', 'with',
]);

// ─── Column Name Sanitization ──────────────────────────────────────────────────

export function sanitizeColumnName(name: string): string {
  // Trim whitespace
  let sanitized = name.trim();

  // Handle empty names
  if (!sanitized) return 'unnamed_col';

  // Check if the name contains non-Latin unicode letters (Cyrillic, Chinese, Arabic, etc.)
  const hasNonLatin = /[^\u0000-\u007F]/.test(sanitized);

  if (hasNonLatin) {
    // Preserve non-Latin characters — only strip control chars and dangerous SQL chars
    sanitized = sanitized.replace(/[\x00-\x1F\x7F"\\;]/g, '_');

    // Collapse multiple underscores
    sanitized = sanitized.replace(/_+/g, '_');

    // Remove leading/trailing underscores  
    sanitized = sanitized.replace(/^_+|_+$/g, '');

    // Handle empty after sanitization
    if (!sanitized) return 'unnamed_col';

    // Truncate to 63 chars (PG identifier limit)
    sanitized = sanitized.substring(0, 63);
  } else {
    // Pure ASCII — apply strict sanitization (lowercase, alphanumeric + underscore only)
    sanitized = sanitized.toLowerCase();

    // Replace spaces and special chars with underscores
    sanitized = sanitized.replace(/[^a-z0-9_]/g, '_');

    // Collapse multiple underscores
    sanitized = sanitized.replace(/_+/g, '_');

    // Remove leading/trailing underscores
    sanitized = sanitized.replace(/^_+|_+$/g, '');

    // Remove leading digits (prefix with col_)
    if (/^[0-9]/.test(sanitized)) {
      sanitized = 'col_' + sanitized;
    }

    // Handle empty after sanitization
    if (!sanitized) return 'unnamed_col';

    // Truncate to 63 chars (PG identifier limit)
    sanitized = sanitized.substring(0, 63);

    // Handle PostgreSQL reserved words
    if (PG_RESERVED_WORDS.has(sanitized)) {
      sanitized = '_' + sanitized;
    }
  }

  return sanitized;
}

export function deduplicateColumnNames(names: string[]): string[] {
  const result: string[] = [];
  const counts = new Map<string, number>();

  for (const name of names) {
    const existing = counts.get(name) ?? 0;
    if (existing === 0) {
      result.push(name);
    } else {
      result.push(`${name}_${existing}`);
    }
    counts.set(name, existing + 1);
  }

  return result;
}

// ─── CSV Parsing ───────────────────────────────────────────────────────────────

function stripBom(text: string): string {
  if (text.charCodeAt(0) === 0xfeff) {
    return text.slice(1);
  }
  return text;
}

function detectDelimiter(text: string): string {
  // Sample first 5 lines
  const lines = text.split(/\r\n|\n|\r/).slice(0, 5).filter(l => l.trim().length > 0);
  if (lines.length === 0) return ',';

  const candidates = [',', ';', '\t', '|'];
  let bestDelim = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    // Count occurrences per line, and check consistency
    const counts = lines.map(line => {
      let count = 0;
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === delim && !inQuotes) {
          count++;
        }
      }
      return count;
    });

    // A good delimiter should appear consistently across lines
    if (counts[0] === 0) continue;

    // Check consistency: all lines should have roughly the same count
    const first = counts[0];
    const consistent = counts.every(c => c === first);
    const score = consistent ? first * 10 + counts.reduce((a, b) => a + b, 0) : counts.reduce((a, b) => a + b, 0);

    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }

  return bestDelim;
}

function parseCSVLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 2;
        } else {
          inQuotes = false;
          i++;
        }
      } else {
        current += ch;
        i++;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
        i++;
      } else if (ch === delimiter) {
        fields.push(current);
        current = '';
        i++;
      } else {
        current += ch;
        i++;
      }
    }
  }
  fields.push(current);

  return fields;
}

/**
 * Full RFC 4180-compliant CSV parser that handles:
 * - Quoted fields with embedded newlines, delimiters, and escaped quotes
 * - CRLF, LF, CR line endings
 */
function parseCSVRecords(text: string, delimiter: string): string[][] {
  const records: string[][] = [];
  let currentFields: string[] = [];
  let current = '';
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          current += '"';
          i += 2;
        } else {
          inQuotes = false;
          i++;
        }
      } else {
        current += ch;
        i++;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
        i++;
      } else if (ch === delimiter) {
        currentFields.push(current);
        current = '';
        i++;
      } else if (ch === '\r') {
        currentFields.push(current);
        current = '';
        if (currentFields.some(f => f.length > 0) || currentFields.length > 1) {
          records.push(currentFields);
        }
        currentFields = [];
        // Handle CRLF
        if (i + 1 < text.length && text[i + 1] === '\n') {
          i += 2;
        } else {
          i++;
        }
      } else if (ch === '\n') {
        currentFields.push(current);
        current = '';
        if (currentFields.some(f => f.length > 0) || currentFields.length > 1) {
          records.push(currentFields);
        }
        currentFields = [];
        i++;
      } else {
        current += ch;
        i++;
      }
    }
  }

  // Push final record
  currentFields.push(current);
  if (currentFields.some(f => f.length > 0) || currentFields.length > 1) {
    records.push(currentFields);
  }

  return records;
}

function parseCSV(buffer: Buffer, options?: ParseOptions): ParseResult {
  let text = stripBom(buffer.toString('utf-8'));

  const delimiter = options?.delimiter || detectDelimiter(text);
  const records = parseCSVRecords(text, delimiter);

  if (records.length === 0) {
    return {
      columns: [],
      rows: [],
      totalRowCount: 0,
      detectedDelimiter: delimiter,
      hasHeaderRow: true,
    };
  }

  const hasHeader = options?.headerRow !== undefined ? options.headerRow : true;

  let headerNames: string[];
  let dataRecords: string[][];

  if (hasHeader) {
    headerNames = records[0];
    dataRecords = records.slice(1);
  } else {
    const colCount = records[0].length;
    headerNames = Array.from({ length: colCount }, (_, i) => `col_${i + 1}`);
    dataRecords = records;
  }

  // Sanitize and deduplicate column names
  const sanitizedNames = headerNames.map(h => sanitizeColumnName(h));
  const dedupedNames = deduplicateColumnNames(sanitizedNames);

  // Build row objects
  const allRows: Record<string, any>[] = dataRecords.map(record => {
    const row: Record<string, any> = {};
    for (let i = 0; i < dedupedNames.length; i++) {
      row[dedupedNames[i]] = i < record.length ? record[i] : null;
    }
    return row;
  });

  // Infer column types
  const columns = inferColumnTypes(dedupedNames, headerNames, allRows);

  return {
    columns,
    rows: allRows.slice(0, 50),
    totalRowCount: allRows.length,
    detectedDelimiter: delimiter,
    hasHeaderRow: hasHeader,
  };
}

// ─── Excel Parsing ─────────────────────────────────────────────────────────────

function parseExcel(buffer: Buffer, options?: ParseOptions): ParseResult {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheetNames = workbook.SheetNames;

  const targetSheet = options?.sheetName && sheetNames.includes(options.sheetName)
    ? options.sheetName
    : sheetNames[0];

  const sheet = workbook.Sheets[targetSheet];
  if (!sheet) {
    return {
      columns: [],
      rows: [],
      totalRowCount: 0,
      sheetNames,
      activeSheet: targetSheet,
      hasHeaderRow: true,
    };
  }

  // Convert to array-of-arrays
  const rawData: any[][] = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: null,
    blankrows: false,
  });

  if (rawData.length === 0) {
    return {
      columns: [],
      rows: [],
      totalRowCount: 0,
      sheetNames,
      activeSheet: targetSheet,
      hasHeaderRow: true,
    };
  }

  const hasHeader = options?.headerRow !== undefined ? options.headerRow : true;

  let headerNames: string[];
  let dataRows: any[][];

  if (hasHeader) {
    headerNames = rawData[0].map((h: any) => h != null ? String(h) : '');
    dataRows = rawData.slice(1);
  } else {
    const colCount = Math.max(...rawData.map(r => r.length));
    headerNames = Array.from({ length: colCount }, (_, i) => `col_${i + 1}`);
    dataRows = rawData;
  }

  // Sanitize and deduplicate
  const sanitizedNames = headerNames.map(h => sanitizeColumnName(h));
  const dedupedNames = deduplicateColumnNames(sanitizedNames);

  // Build row objects
  const allRows: Record<string, any>[] = dataRows.map(rowArr => {
    const row: Record<string, any> = {};
    for (let i = 0; i < dedupedNames.length; i++) {
      const val = i < rowArr.length ? rowArr[i] : null;
      // Convert Date objects to ISO strings for consistent handling
      if (val instanceof Date) {
        row[dedupedNames[i]] = val.toISOString();
      } else {
        row[dedupedNames[i]] = val != null ? String(val) : null;
      }
    }
    return row;
  });

  const columns = inferColumnTypes(dedupedNames, headerNames, allRows);

  return {
    columns,
    rows: allRows.slice(0, 50),
    totalRowCount: allRows.length,
    sheetNames,
    activeSheet: targetSheet,
    hasHeaderRow: hasHeader,
  };
}

// ─── Parquet Parsing ───────────────────────────────────────────────────────────

const PARQUET_TO_PG_TYPE: Record<string, string> = {
  'BOOLEAN': 'BOOLEAN',
  'INT32': 'INTEGER',
  'INT64': 'BIGINT',
  'INT96': 'BIGINT',
  'FLOAT': 'REAL',
  'DOUBLE': 'DOUBLE PRECISION',
  'BYTE_ARRAY': 'TEXT',
  'UTF8': 'TEXT',
  'INT_8': 'SMALLINT',
  'INT_16': 'SMALLINT',
  'INT_32': 'INTEGER',
  'INT_64': 'BIGINT',
  'UINT_8': 'SMALLINT',
  'UINT_16': 'INTEGER',
  'UINT_32': 'BIGINT',
  'UINT_64': 'BIGINT',
  'DECIMAL': 'NUMERIC',
  'DATE': 'DATE',
  'TIME_MILLIS': 'TIME',
  'TIME_MICROS': 'TIME',
  'TIMESTAMP_MILLIS': 'TIMESTAMP',
  'TIMESTAMP_MICROS': 'TIMESTAMP',
  'JSON': 'JSONB',
  'BSON': 'JSONB',
  'MAP': 'JSONB',
  'LIST': 'JSONB',
};

function mapParquetTypeToPg(field: any): string {
  // Check originalType first (logical type)
  const origType = field.originalType || '';
  if (PARQUET_TO_PG_TYPE[origType]) {
    return PARQUET_TO_PG_TYPE[origType];
  }

  // Then physical type
  const physType = field.primitiveType || field.type || '';
  if (PARQUET_TO_PG_TYPE[physType]) {
    return PARQUET_TO_PG_TYPE[physType];
  }

  return 'TEXT';
}

async function parseParquet(buffer: Buffer, _options?: ParseOptions): Promise<ParseResult> {
  // parquetjs requires a file path, so write buffer to temp file
  const tmpPath = path.join(os.tmpdir(), `parse_${crypto.randomUUID()}.parquet`);

  try {
    fs.writeFileSync(tmpPath, buffer);
    const reader = await parquet.ParquetReader.openFile(tmpPath);
    const schema = reader.getSchema();
    const schemaFields = schema.fields || {};

    const fieldNames = Object.keys(schemaFields);
    const originalNames = [...fieldNames];
    const sanitizedNames = fieldNames.map(n => sanitizeColumnName(n));
    const dedupedNames = deduplicateColumnNames(sanitizedNames);

    // Read all rows via cursor
    const cursor = reader.getCursor();
    const allRows: Record<string, any>[] = [];
    let record: any = null;
    while ((record = await cursor.next())) {
      const row: Record<string, any> = {};
      for (let i = 0; i < fieldNames.length; i++) {
        const val = record[fieldNames[i]];
        row[dedupedNames[i]] = val != null ? val : null;
      }
      allRows.push(row);
    }
    await reader.close();

    // Build columns directly from parquet schema types
    const columns: ParsedColumn[] = [];
    for (let i = 0; i < dedupedNames.length; i++) {
      const field = schemaFields[fieldNames[i]];
      const pgType = mapParquetTypeToPg(field);
      const sampleValues: (string | null)[] = [];
      let nullCount = 0;

      for (let r = 0; r < Math.min(allRows.length, 10); r++) {
        const val = allRows[r][dedupedNames[i]];
        if (val == null) {
          nullCount++;
        } else {
          if (sampleValues.length < 5) {
            sampleValues.push(String(val));
          }
        }
      }

      // Count all nulls
      let totalNulls = 0;
      for (const row of allRows) {
        if (row[dedupedNames[i]] == null) totalNulls++;
      }

      columns.push({
        name: dedupedNames[i],
        originalName: originalNames[i],
        inferredType: pgType,
        sampleValues,
        nullCount: totalNulls,
        totalCount: allRows.length,
      });
    }

    return {
      columns,
      rows: allRows.slice(0, 50),
      totalRowCount: allRows.length,
      hasHeaderRow: true,
    };
  } finally {
    try { fs.unlinkSync(tmpPath); } catch {}
  }
}

// ─── Type Inference ────────────────────────────────────────────────────────────

const DATE_PATTERNS = [
  /^\d{4}-\d{2}-\d{2}$/,                        // 2024-01-15
  /^\d{2}\/\d{2}\/\d{4}$/,                      // 01/15/2024 or 15/01/2024
  /^\d{2}-\d{2}-\d{4}$/,                        // 01-15-2024
  /^\d{4}\/\d{2}\/\d{2}$/,                      // 2024/01/15
];

const TIMESTAMP_PATTERNS = [
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?/,  // ISO 8601 with or without seconds
  /^\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}/,           // 01/15/2024 14:30
];

const BOOLEAN_VALUES = new Set(['true', 'false', 'yes', 'no', '1', '0', 't', 'f', 'y', 'n']);

const INT_MAX = 2147483647;  // 2^31 - 1

function inferColumnTypes(
  columnNames: string[],
  originalNames: string[],
  allRows: Record<string, any>[]
): ParsedColumn[] {
  const sampleRows = allRows.slice(0, 200);
  const columns: ParsedColumn[] = [];

  for (let i = 0; i < columnNames.length; i++) {
    const colName = columnNames[i];
    const origName = i < originalNames.length ? originalNames[i] : colName;

    let intCount = 0;
    let floatCount = 0;
    let boolCount = 0;
    let dateCount = 0;
    let timestampCount = 0;
    let nonNullCount = 0;
    let nullCount = 0;
    let hasBigInt = false;
    const sampleValues: (string | null)[] = [];

    for (const row of sampleRows) {
      const val = row[colName];

      if (val == null || val === '') {
        nullCount++;
        continue;
      }

      nonNullCount++;
      const strVal = String(val).trim();

      if (sampleValues.length < 5) {
        sampleValues.push(strVal);
      }

      // Check boolean
      if (BOOLEAN_VALUES.has(strVal.toLowerCase())) {
        boolCount++;
      }

      // Check integer
      if (/^-?\d+$/.test(strVal)) {
        intCount++;
        const num = Number(strVal);
        if (Math.abs(num) > INT_MAX) {
          hasBigInt = true;
        }
      }
      // Check float
      else if (/^-?\d*\.\d+$/.test(strVal) || /^-?\d+\.\d*$/.test(strVal) || /^-?\d+\.?\d*[eE][+-]?\d+$/.test(strVal)) {
        floatCount++;
      }

      // Check timestamp before date (more specific first)
      if (TIMESTAMP_PATTERNS.some(p => p.test(strVal))) {
        timestampCount++;
      } else if (DATE_PATTERNS.some(p => p.test(strVal))) {
        dateCount++;
      }
    }

    // Determine type based on proportions (90% threshold)
    let inferredType = 'TEXT';
    const threshold = 0.9;

    if (nonNullCount > 0) {
      const boolRatio = boolCount / nonNullCount;
      const intRatio = intCount / nonNullCount;
      const numericRatio = (intCount + floatCount) / nonNullCount;
      const timestampRatio = timestampCount / nonNullCount;
      const dateRatio = dateCount / nonNullCount;

      if (timestampRatio >= threshold) {
        inferredType = 'TIMESTAMP';
      } else if (dateRatio >= threshold) {
        inferredType = 'DATE';
      } else if (boolRatio >= threshold && intRatio < threshold) {
        // Only treat as boolean if they're not all also valid integers
        // (1/0 are valid booleans AND integers, so prioritize boolean only
        // when we also see true/false/yes/no strings)
        inferredType = 'BOOLEAN';
      } else if (intRatio >= threshold) {
        inferredType = hasBigInt ? 'BIGINT' : 'INTEGER';
      } else if (numericRatio >= threshold) {
        inferredType = 'NUMERIC';
      }
    }

    // Count total nulls across all rows (not just sample)
    let totalNullCount = 0;
    for (const row of allRows) {
      if (row[colName] == null || row[colName] === '') {
        totalNullCount++;
      }
    }

    columns.push({
      name: colName,
      originalName: origName,
      inferredType,
      sampleValues,
      nullCount: totalNullCount,
      totalCount: allRows.length,
    });
  }

  return columns;
}

// ─── Internal: parse returning ALL rows ────────────────────────────────────────

interface FullParseResult extends ParseResult {
  allRows: Record<string, any>[];
}

function parseCSVFull(buffer: Buffer, options?: ParseOptions): FullParseResult {
  let text = stripBom(buffer.toString('utf-8'));
  const delimiter = options?.delimiter || detectDelimiter(text);
  const records = parseCSVRecords(text, delimiter);

  if (records.length === 0) {
    return { columns: [], rows: [], allRows: [], totalRowCount: 0, detectedDelimiter: delimiter, hasHeaderRow: true };
  }

  const hasHeader = options?.headerRow !== undefined ? options.headerRow : true;
  let headerNames: string[];
  let dataRecords: string[][];

  if (hasHeader) {
    headerNames = records[0];
    dataRecords = records.slice(1);
  } else {
    const colCount = records[0].length;
    headerNames = Array.from({ length: colCount }, (_, i) => `col_${i + 1}`);
    dataRecords = records;
  }

  const sanitizedNames = headerNames.map(h => sanitizeColumnName(h));
  const dedupedNames = deduplicateColumnNames(sanitizedNames);

  const allRows: Record<string, any>[] = dataRecords.map(record => {
    const row: Record<string, any> = {};
    for (let i = 0; i < dedupedNames.length; i++) {
      row[dedupedNames[i]] = i < record.length ? record[i] : null;
    }
    return row;
  });

  const columns = inferColumnTypes(dedupedNames, headerNames, allRows);
  return { columns, rows: allRows.slice(0, 50), allRows, totalRowCount: allRows.length, detectedDelimiter: delimiter, hasHeaderRow: hasHeader };
}

function parseExcelFull(buffer: Buffer, options?: ParseOptions): FullParseResult {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheetNames = workbook.SheetNames;
  const targetSheet = options?.sheetName && sheetNames.includes(options.sheetName) ? options.sheetName : sheetNames[0];
  const sheet = workbook.Sheets[targetSheet];

  if (!sheet) {
    return { columns: [], rows: [], allRows: [], totalRowCount: 0, sheetNames, activeSheet: targetSheet, hasHeaderRow: true };
  }

  const rawData: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, blankrows: false });
  if (rawData.length === 0) {
    return { columns: [], rows: [], allRows: [], totalRowCount: 0, sheetNames, activeSheet: targetSheet, hasHeaderRow: true };
  }

  const hasHeader = options?.headerRow !== undefined ? options.headerRow : true;
  let headerNames: string[];
  let dataRows: any[][];

  if (hasHeader) {
    headerNames = rawData[0].map((h: any) => h != null ? String(h) : '');
    dataRows = rawData.slice(1);
  } else {
    const colCount = Math.max(...rawData.map(r => r.length));
    headerNames = Array.from({ length: colCount }, (_, i) => `col_${i + 1}`);
    dataRows = rawData;
  }

  const sanitizedNames = headerNames.map(h => sanitizeColumnName(h));
  const dedupedNames = deduplicateColumnNames(sanitizedNames);

  const allRows: Record<string, any>[] = dataRows.map(rowArr => {
    const row: Record<string, any> = {};
    for (let i = 0; i < dedupedNames.length; i++) {
      const val = i < rowArr.length ? rowArr[i] : null;
      if (val instanceof Date) {
        row[dedupedNames[i]] = val.toISOString();
      } else {
        row[dedupedNames[i]] = val != null ? String(val) : null;
      }
    }
    return row;
  });

  const columns = inferColumnTypes(dedupedNames, headerNames, allRows);
  return { columns, rows: allRows.slice(0, 50), allRows, totalRowCount: allRows.length, sheetNames, activeSheet: targetSheet, hasHeaderRow: hasHeader };
}

async function parseParquetFull(buffer: Buffer, options?: ParseOptions): Promise<FullParseResult> {
  const tmpPath = path.join(os.tmpdir(), `parse_${crypto.randomUUID()}.parquet`);
  try {
    fs.writeFileSync(tmpPath, buffer);
    const reader = await parquet.ParquetReader.openFile(tmpPath);
    const schema = reader.getSchema();
    const schemaFields = schema.fields || {};
    const fieldNames = Object.keys(schemaFields);
    const originalNames = [...fieldNames];
    const sanitizedNames = fieldNames.map(n => sanitizeColumnName(n));
    const dedupedNames = deduplicateColumnNames(sanitizedNames);

    const cursor = reader.getCursor();
    const allRows: Record<string, any>[] = [];
    let record: any = null;
    while ((record = await cursor.next())) {
      const row: Record<string, any> = {};
      for (let i = 0; i < fieldNames.length; i++) {
        const val = record[fieldNames[i]];
        row[dedupedNames[i]] = val != null ? val : null;
      }
      allRows.push(row);
    }
    await reader.close();

    const columns: ParsedColumn[] = [];
    for (let i = 0; i < dedupedNames.length; i++) {
      const field = schemaFields[fieldNames[i]];
      const pgType = mapParquetTypeToPg(field);
      const sampleValues: (string | null)[] = [];
      let totalNulls = 0;
      for (const row of allRows) {
        if (row[dedupedNames[i]] == null) totalNulls++;
        else if (sampleValues.length < 5) sampleValues.push(String(row[dedupedNames[i]]));
      }

      columns.push({
        name: dedupedNames[i],
        originalName: originalNames[i],
        inferredType: pgType,
        sampleValues,
        nullCount: totalNulls,
        totalCount: allRows.length,
      });
    }

    return { columns, rows: allRows.slice(0, 50), allRows, totalRowCount: allRows.length, hasHeaderRow: true };
  } finally {
    try { fs.unlinkSync(tmpPath); } catch {}
  }
}

// ─── Main Entry Points ─────────────────────────────────────────────────────────

export async function parseFile(
  buffer: Buffer,
  filename: string,
  options?: ParseOptions
): Promise<ParseResult> {
  const ext = filename.toLowerCase().split('.').pop() || '';

  switch (ext) {
    case 'csv':
    case 'tsv':
    case 'txt':
      return parseCSV(buffer, options);

    case 'xlsx':
    case 'xls':
    case 'xlsb':
    case 'xlsm':
      return parseExcel(buffer, options);

    case 'parquet':
    case 'pq':
      return await parseParquet(buffer, options);

    default:
      return parseCSV(buffer, options);
  }
}

/**
 * Parse a file and return ALL rows (not just preview).
 * Used by the import endpoint to get every row for INSERT.
 */
export async function parseFileAllRows(
  buffer: Buffer,
  filename: string,
  options?: ParseOptions
): Promise<{ columns: ParsedColumn[]; allRows: Record<string, any>[]; totalRowCount: number }> {
  const ext = filename.toLowerCase().split('.').pop() || '';

  let result: FullParseResult;
  switch (ext) {
    case 'csv':
    case 'tsv':
    case 'txt':
      result = parseCSVFull(buffer, options);
      break;
    case 'xlsx':
    case 'xls':
    case 'xlsb':
    case 'xlsm':
      result = parseExcelFull(buffer, options);
      break;
    case 'parquet':
    case 'pq':
      result = await parseParquetFull(buffer, options);
      break;
    default:
      result = parseCSVFull(buffer, options);
      break;
  }

  return { columns: result.columns, allRows: result.allRows, totalRowCount: result.totalRowCount };
}
