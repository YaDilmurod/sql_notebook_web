/**
 * Safely removes trailing semicolons, trailing whitespace, and trailing comments
 * (both single-line '--' and multi-line '/* *\/') from the end of a SQL query.
 * This preserves internal comments, which might be database optimizer hints.
 */
export function cleanTrailingSemicolons(query: string): string {
  let q = query;
  while (true) {
    const lenBefore = q.length;
    // Remove trailing whitespace (spaces, tabs, newlines, carriage returns)
    q = q.replace(/\s+$/, '');
    // Remove trailing single-line comment if it starts with --
    q = q.replace(/--[^\r\n]*$/, '');
    // Remove trailing multi-line comment if it matches /* ... */ at the end
    // (uses negative lookahead to ensure we only match a single block comment at the end)
    q = q.replace(/\/\*(?:(?!\*\/)[\s\S])*\*\/$/, '');
    // Remove trailing semicolons
    q = q.replace(/;+$/, '');
    
    // If nothing changed in this pass, we have finished cleaning
    if (q.length === lenBefore) {
      break;
    }
  }
  return q;
}

/**
 * Splits a SQL string into individual statements by semicolons,
 * while respecting string literals, quoted identifiers, and comments.
 * Also splits by blank lines followed by SQL keywords (for queries without semicolons).
 * Returns non-empty statements (may still have trailing semicolons).
 */
export function splitStatements(sql: string): string[] {
  const statements: string[] = [];
  let currentStart = 0;
  let inString = false;
  let inDoubleQuote = false;
  let inSingleLineComment = false;
  let inMultiLineComment = false;

  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    const next = sql[i + 1] || '';

    if (inSingleLineComment) {
      if (char === '\n') inSingleLineComment = false;
      continue;
    }
    if (inMultiLineComment) {
      if (char === '*' && next === '/') { inMultiLineComment = false; i++; }
      continue;
    }
    if (inString) {
      if (char === "'") {
        if (next === "'") { i++; } else { inString = false; }
      }
      continue;
    }
    if (inDoubleQuote) {
      if (char === '"') inDoubleQuote = false;
      continue;
    }

    if (char === '-' && next === '-') { inSingleLineComment = true; i++; continue; }
    if (char === '/' && next === '*') { inMultiLineComment = true; i++; continue; }
    if (char === "'") { inString = true; continue; }
    if (char === '"') { inDoubleQuote = true; continue; }

    if (char === ';') {
      const stmt = sql.substring(currentStart, i + 1).trim();
      if (stmt && stmt !== ';') statements.push(stmt);
      currentStart = i + 1;
    }
  }

  // Remaining text after last semicolon
  const remaining = sql.substring(currentStart).trim();
  if (remaining) statements.push(remaining);

  // If semicolons produced only one block, try splitting by blank lines + SQL keyword
  if (statements.length === 1) {
    const blankLineSplit = splitByBlankLineKeyword(statements[0]);
    if (blankLineSplit.length > 1) return blankLineSplit;
  }

  return statements;
}

/**
 * Splits a single SQL text block by blank lines followed by a SQL statement keyword.
 * Handles queries pasted without semicolons between them.
 */
function splitByBlankLineKeyword(sql: string): string[] {
  const sqlKeywords = /^(SELECT|INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|WITH|TRUNCATE|GRANT|REVOKE|EXPLAIN|REFRESH)\b/i;
  const lines = sql.split('\n');
  const blocks: string[] = [];
  let current: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Check if this line starts a new statement after a blank line
    if (trimmed && sqlKeywords.test(trimmed) && current.length > 0) {
      // Look back: was the previous non-empty content followed by at least one blank line?
      let hasBlankBefore = false;
      for (let j = i - 1; j >= 0; j--) {
        if (lines[j].trim() === '') { hasBlankBefore = true; break; }
        else break;
      }
      if (hasBlankBefore) {
        const block = current.join('\n').trim();
        if (block) blocks.push(block);
        current = [];
      }
    }
    current.push(line);
  }

  const lastBlock = current.join('\n').trim();
  if (lastBlock) blocks.push(lastBlock);

  return blocks;
}
