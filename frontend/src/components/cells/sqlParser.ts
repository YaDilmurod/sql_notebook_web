export interface TableAlias {
  alias: string;
  tableName: string;
  schema?: string;
  isCte: boolean;
}

export function tokenizeSql(sql: string): string[] {
  let cleaned = '';
  let inString = false;
  let inDoubleQuote = false;
  let inSingleLineComment = false;
  let inMultiLineComment = false;
  
  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    const next = sql[i + 1] || '';
    
    if (inSingleLineComment) {
      if (char === '\n') {
        inSingleLineComment = false;
        cleaned += ' ';
      }
      continue;
    }
    if (inMultiLineComment) {
      if (char === '*' && next === '/') {
        inMultiLineComment = false;
        i++;
        cleaned += ' ';
      }
      continue;
    }
    if (inString) {
      if (char === "'") {
        if (next === "'") {
          i++;
        } else {
          inString = false;
        }
      }
      cleaned += ' ';
      continue;
    }
    if (inDoubleQuote) {
      if (char === '"') {
        inDoubleQuote = false;
      }
      cleaned += ' ';
      continue;
    }
    
    if (char === '-' && next === '-') {
      inSingleLineComment = true;
      i++;
      continue;
    }
    if (char === '/' && next === '*') {
      inMultiLineComment = true;
      i++;
      continue;
    }
    if (char === "'") {
      inString = true;
      cleaned += ' ';
      continue;
    }
    if (char === '"') {
      inDoubleQuote = true;
      cleaned += ' ';
      continue;
    }
    
    cleaned += char;
  }
  
  const tokenRegex = /[a-zA-Z_]\w*|::|[(),.]/g;
  const tokens: string[] = [];
  let match;
  while ((match = tokenRegex.exec(cleaned)) !== null) {
    tokens.push(match[0]);
  }
  return tokens;
}

export function parseSqlAliases(sql: string): TableAlias[] {
  const tokens = tokenizeSql(sql);
  const aliases: TableAlias[] = [];
  
  const keywords = new Set([
    'SELECT', 'FROM', 'WHERE', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'TABLE', 
    'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'CROSS', 'FULL', 'ON', 'GROUP', 
    'ORDER', 'HAVING', 'LIMIT', 'OFFSET', 'AS', 'AND', 'OR', 'NOT', 'IN', 'IS', 
    'NULL', 'WITH', 'UNION', 'ALL', 'USING', 'NATURAL'
  ]);
  const isKeyword = (t: string) => keywords.has(t.toUpperCase());

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const upperToken = token.toUpperCase();
    
    if (upperToken === 'AS' && tokens[i + 1] === '(') {
      const prev = tokens[i - 1];
      if (prev && !isKeyword(prev)) {
        aliases.push({ alias: prev, tableName: '', isCte: true });
      }
    }
    
    if (upperToken === 'FROM' || upperToken === 'JOIN') {
      let j = i + 1;
      while (j < tokens.length) {
        if (j >= tokens.length) break;
        
        if (tokens[j] === '(') {
          let depth = 1;
          j++;
          while (j < tokens.length && depth > 0) {
            if (tokens[j] === '(') depth++;
            else if (tokens[j] === ')') depth--;
            j++;
          }
          if (j < tokens.length) {
            const next = tokens[j];
            if (next.toUpperCase() === 'AS') {
              j++;
              if (j < tokens.length && !isKeyword(tokens[j])) {
                aliases.push({ alias: tokens[j], tableName: '', isCte: false });
                j++;
              }
            } else if (!isKeyword(next) && next !== ',' && next !== ')') {
              aliases.push({ alias: next, tableName: '', isCte: false });
              j++;
            }
          }
        } else {
          if (!isKeyword(tokens[j])) {
            let schema = '';
            let tableName = tokens[j];
            j++;
            if (tokens[j] === '.') {
              schema = tableName;
              j++;
              if (j < tokens.length && !isKeyword(tokens[j])) {
                tableName = tokens[j];
                j++;
              }
            }
            
            if (j < tokens.length) {
              const next = tokens[j];
              if (next.toUpperCase() === 'AS') {
                j++;
                if (j < tokens.length && !isKeyword(tokens[j])) {
                  aliases.push({ alias: tokens[j], tableName, schema, isCte: false });
                  j++;
                }
              } else if (!isKeyword(next) && next !== ',' && next !== '(' && next !== ')') {
                aliases.push({ alias: next, tableName, schema, isCte: false });
                j++;
              } else {
                aliases.push({ alias: tableName, tableName, schema, isCte: false });
              }
            } else {
              aliases.push({ alias: tableName, tableName, schema, isCte: false });
            }
          } else {
            break;
          }
        }
        
        if (j < tokens.length && tokens[j] === ',') {
          j++;
        } else {
          break;
        }
      }
    }
  }
  
  return aliases;
}

export function isExpectingTable(sql: string, pos: number): boolean {
  const sqlUpToCursor = sql.substring(0, pos);
  const tokens = tokenizeSql(sqlUpToCursor);
  
  const stateStack: boolean[] = [];
  const keywords = new Set([
    'SELECT', 'FROM', 'WHERE', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'TABLE', 
    'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'CROSS', 'FULL', 'ON', 'GROUP', 
    'ORDER', 'HAVING', 'LIMIT', 'OFFSET', 'AS', 'AND', 'OR', 'NOT', 'IN', 'IS', 
    'NULL', 'WITH', 'UNION', 'ALL', 'USING', 'NATURAL'
  ]);
  const isKeyword = (t: string) => keywords.has(t.toUpperCase());
  
  let state: 'other' | 'expectTable' | 'expectAliasOrComma' = 'other';
  
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const upperToken = token.toUpperCase();
    
    if (upperToken === 'FROM' || upperToken === 'JOIN') {
      state = 'expectTable';
    } else if (
      upperToken === 'WHERE' || upperToken === 'GROUP' || upperToken === 'ORDER' || 
      upperToken === 'LIMIT' || upperToken === 'OFFSET' || upperToken === 'SELECT' || 
      upperToken === 'HAVING' || upperToken === 'UNION' || upperToken === 'INTERSECT' || 
      upperToken === 'EXCEPT' || upperToken === 'VALUES' || upperToken === 'RETURNING' || 
      upperToken === 'ON' || upperToken === 'USING'
    ) {
      state = 'other';
    } else if (token === '(') {
      stateStack.push(state === 'expectTable' || state === 'expectAliasOrComma');
      state = 'other';
    } else if (token === ')') {
      const outerWasFromContext = stateStack.pop() || false;
      state = outerWasFromContext ? 'expectAliasOrComma' : 'other';
    } else if (token === ',') {
      if (state === 'expectAliasOrComma') {
        state = 'expectTable';
      }
    } else if (token === '.') {
      if (state === 'expectAliasOrComma') {
        state = 'expectTable';
      }
    } else if (!isKeyword(token)) {
      if (state === 'expectTable') {
        state = 'expectAliasOrComma';
      }
    }
  }
  
  return state === 'expectTable';
}

export const formatErrorText = (errorText: string): string => {
  if (!errorText) return '';
  const escaped = errorText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const regex = /\b(view|table|materialized\s+view|relation)\s+("[a-zA-Z0-9_.-]+"(?:\."[a-zA-Z0-9_.-]+")?|[a-zA-Z0-9_.-]+)/gi;

  return escaped.replace(regex, (_match, type, name) => {
    const cleanName = name.replace(/"/g, '');
    const resolvedType = type.toLowerCase() === 'relation' ? 'unknown' : type.toLowerCase().replace(/\s+/g, '_');
    return `${type} <span class="db-object-link" data-type="${resolvedType}" data-name="${cleanName}">${name}</span>`;
  });
};

export interface QueryBlock {
  text: string;
  start: number;
  end: number;
}

export function splitQueries(sql: string): QueryBlock[] {
  const blocks: QueryBlock[] = [];
  let currentStart = 0;
  let inString = false;
  let inDoubleQuote = false;
  let inSingleLineComment = false;
  let inMultiLineComment = false;

  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    const next = sql[i + 1] || '';

    if (inSingleLineComment) {
      if (char === '\n') {
        inSingleLineComment = false;
      }
      continue;
    }
    if (inMultiLineComment) {
      if (char === '*' && next === '/') {
        inMultiLineComment = false;
        i++;
      }
      continue;
    }

    if (inString) {
      if (char === "'") {
        if (next === "'") {
          i++;
        } else {
          inString = false;
        }
      }
      continue;
    }
    if (inDoubleQuote) {
      if (char === '"') {
        inDoubleQuote = false;
      }
      continue;
    }

    if (char === '-' && next === '-') {
      inSingleLineComment = true;
      i++;
      continue;
    }
    if (char === '/' && next === '*') {
      inMultiLineComment = true;
      i++;
      continue;
    }

    if (char === "'") {
      inString = true;
      continue;
    }
    if (char === '"') {
      inDoubleQuote = true;
      continue;
    }

    if (char === ';') {
      const qText = sql.substring(currentStart, i + 1);
      blocks.push({
        text: qText,
        start: currentStart,
        end: i + 1
      });
      currentStart = i + 1;
    }
  }

  if (currentStart < sql.length) {
    const qText = sql.substring(currentStart);
    blocks.push({
      text: qText,
      start: currentStart,
      end: sql.length
    });
  }

  return blocks;
}

export function hasSqlContent(text: string): boolean {
  const clean = text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--.*$/gm, '')
    .trim();
  return clean.length > 0;
}

export function getQueryAtCursor(sql: string, cursorIndex: number): string {
  if (!sql.trim()) return '';

  const blocks = splitQueries(sql);
  const activeBlocks = blocks.filter(b => hasSqlContent(b.text));

  if (activeBlocks.length === 0) {
    return sql;
  }

  // 1. Check if cursor is directly inside an active block
  for (const block of activeBlocks) {
    if (cursorIndex >= block.start && cursorIndex <= block.end) {
      return block.text;
    }
  }

  // 2. Find the closest active block
  let closestBlock = activeBlocks[0];
  let minDistance = Infinity;

  for (const block of activeBlocks) {
    const dist = Math.min(
      Math.abs(block.start - cursorIndex),
      Math.abs(block.end - cursorIndex)
    );
    if (dist < minDistance) {
      minDistance = dist;
      closestBlock = block;
    }
  }

  return closestBlock.text;
}

