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

/**
 * Wraps search query matches inside existing syntax-highlighted nodes with <mark> elements.
 * Preserves all original syntax colors.
 */
export function highlightSqlWithSearch(
  code: string, 
  searchQuery: string, 
  activeRange?: { start: number; end: number } | null
): React.ReactNode[] {
  const syntaxNodes = highlightSql(code);
  if (!searchQuery || searchQuery.length < 2) return syntaxNodes;

  const q = searchQuery.toLowerCase();
  let keyIdx = 0;
  let globalOffset = 0;

  return syntaxNodes.map((node) => {
    if (!React.isValidElement(node)) {
      if (typeof node === 'string') globalOffset += node.length;
      return node;
    }
    const element = node as React.ReactElement<{children?: React.ReactNode}>;
    const child = element.props.children;
    if (typeof child !== 'string') return node;

    // Find all matches in this text chunk
    const text = child;
    const nodeStart = globalOffset;
    globalOffset += text.length;

    const parts: React.ReactNode[] = [];
    let lastEnd = 0;
    let searchFrom = 0;

    while (searchFrom < text.length) {
      const matchIdx = text.toLowerCase().indexOf(q, searchFrom);
      if (matchIdx === -1) break;

      // Text before the match
      if (matchIdx > lastEnd) {
        parts.push(text.slice(lastEnd, matchIdx));
      }
      
      const globalMatchStart = nodeStart + matchIdx;
      const globalMatchEnd = globalMatchStart + searchQuery.length;
      const isActive = activeRange && activeRange.start === globalMatchStart && activeRange.end === globalMatchEnd;

      // The matched text
      parts.push(
        <mark key={`srch-${keyIdx++}`} className={`search-inline-highlight ${isActive ? 'active' : ''}`}>
          {text.slice(matchIdx, matchIdx + searchQuery.length)}
        </mark>
      );
      lastEnd = matchIdx + searchQuery.length;
      searchFrom = lastEnd;
    }

    if (parts.length === 0) return node; // No matches, return original node

    // Add remaining text
    if (lastEnd < text.length) {
      parts.push(text.slice(lastEnd));
    }

    // Clone the original span with the same style but new children
    return React.cloneElement(node as React.ReactElement<{children?: React.ReactNode}>, {
      key: `highlighted-${keyIdx++}`,
      children: parts
    });
  });
}

export function highlightSqlWithError(
  code: string, 
  errorRange: { start: number; end: number } | null,
  searchQuery?: string,
  activeSearchRange?: { start: number; end: number } | null
): React.ReactNode[] {
  // Start with search-highlighted or plain syntax nodes
  const baseNodes = searchQuery && searchQuery.length >= 2
    ? highlightSqlWithSearch(code, searchQuery, activeSearchRange)
    : highlightSql(code);
  
  if (!errorRange) return baseNodes;
  
  const { start: errStart, end: errEnd } = errorRange;
  
  // End-of-input: append a caret marker after the last node
  if (errStart >= code.length) {
    return [...baseNodes, <span key="eoi-marker" className="sql-error-eoi">{'\u200B'}</span>];
  }
  
  let keyIdx = 0;
  let globalOffset = 0;
  
  const processNode = (node: React.ReactNode): React.ReactNode => {
    if (!React.isValidElement(node)) {
      if (typeof node === 'string') globalOffset += node.length;
      return node;
    }
    
    const element = node as React.ReactElement<{ children?: React.ReactNode; className?: string }>;
    const child = element.props.children;
    
    // If children is an array (from search highlighting), process recursively
    if (Array.isArray(child)) {
      const newChildren = child.map((c: React.ReactNode) => processNode(c));
      return React.cloneElement(element, { key: `err-wrap-${keyIdx++}` }, ...newChildren);
    }
    
    if (typeof child !== 'string') {
      return node;
    }
    
    const text = child;
    const nodeStart = globalOffset;
    const nodeEnd = nodeStart + text.length;
    globalOffset = nodeEnd;
    
    // Check if this node overlaps with error range
    if (nodeEnd <= errStart || nodeStart >= errEnd) {
      return node; // No overlap
    }
    
    // There's overlap — split the text
    const parts: React.ReactNode[] = [];
    const overlapStart = Math.max(0, errStart - nodeStart);
    const overlapEnd = Math.min(text.length, errEnd - nodeStart);
    
    if (overlapStart > 0) {
      parts.push(text.slice(0, overlapStart));
    }
    parts.push(
      <mark key={`err-${keyIdx++}`} className="sql-error-token">
        {text.slice(overlapStart, overlapEnd)}
      </mark>
    );
    if (overlapEnd < text.length) {
      parts.push(text.slice(overlapEnd));
    }
    
    return React.cloneElement(element, { key: `err-split-${keyIdx++}` }, ...parts);
  };
  
  return baseNodes.map(processNode);
}

