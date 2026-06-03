import React from 'react';

const SQL_KEYWORDS = [
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'TABLE', 'JOIN',
  'LEFT', 'RIGHT', 'INNER', 'OUTER', 'ON', 'GROUP', 'BY', 'ORDER', 'HAVING', 'LIMIT',
  'OFFSET', 'AS', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'WITH', 'UNION', 'ALL',
  'EXISTS', 'ANY', 'SOME', 'BETWEEN', 'LIKE', 'ILIKE', 'SIMILAR', 'CAST', 'CASE',
  'WHEN', 'THEN', 'ELSE', 'END', 'DESC', 'ASC', 'INTO', 'VALUES', 'SET', 'DEFAULT',
  'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'UNIQUE', 'CHECK', 'CONSTRAINT', 'INDEX',
  'VIEW', 'REPLACE', 'MATERIALIZED', 'DROP', 'TRUNCATE', 'ALTER', 'COLUMN', 'TYPE',
  'ADD', 'DROP', 'RENAME', 'TO', 'USING', 'CROSS', 'NATURAL', 'FULL', 'RETURNING',
  'DO', 'NOTHING', 'CONFLICT', 'EXCLUDED', 'OVER', 'PARTITION', 'WINDOW'
];

const BLOCK_COMMENT_REGEX = /(\/\*[\s\S]*?\*\/)/;
const LINE_COMMENT_REGEX = /(--.*)/;
const STRING_REGEX = /('[^']*'|"[^"]*")/;
const NUMBER_REGEX = /(\b\d+(?:\.\d+)?\b)/;
const KEYWORD_REGEX = new RegExp(`(\\b(?:${SQL_KEYWORDS.join('|')})\\b)`);

// Unified regex executes linearly (O(N)), avoiding O(N^2) token overlap checks
const UNIFIED_REGEX = new RegExp([
  BLOCK_COMMENT_REGEX.source,
  LINE_COMMENT_REGEX.source,
  STRING_REGEX.source,
  NUMBER_REGEX.source,
  KEYWORD_REGEX.source
].join('|'), 'gi');

export function highlightSql(code: string): React.ReactNode[] {
  if (!code) return [];

  const nodes: React.ReactNode[] = [];
  let currentIndex = 0;
  let match: RegExpExecArray | null;

  // Reset the regex state
  UNIFIED_REGEX.lastIndex = 0;

  let idx = 0;
  while ((match = UNIFIED_REGEX.exec(code)) !== null) {
    // Add plain text before the match
    if (match.index > currentIndex) {
      nodes.push(<span key={`text-${idx++}`}>{code.substring(currentIndex, match.index)}</span>);
    }

    let color = 'var(--text-main)';
    const value = match[0];

    const commentColor = 'var(--sql-comment)';
    const stringColor = 'var(--sql-string)';
    const numberColor = 'var(--sql-number)';
    const keywordColor = 'var(--sql-keyword)';

    if (match[1]) {
      // Block Comment
      color = commentColor;
    } else if (match[2]) {
      // Line Comment
      color = commentColor;
    } else if (match[3]) {
      // String
      color = stringColor;
    } else if (match[4]) {
      // Number
      color = numberColor;
    } else if (match[5]) {
      // Keyword
      color = keywordColor;
    }

    nodes.push(
      <span key={`token-${idx++}`} style={{ color }}>
        {value}
      </span>
    );

    currentIndex = match.index + value.length;
  }

  // Add any remaining text after the last match
  if (currentIndex < code.length) {
    nodes.push(<span key={`text-${idx}`}>{code.substring(currentIndex)}</span>);
  }

  return nodes;
}
