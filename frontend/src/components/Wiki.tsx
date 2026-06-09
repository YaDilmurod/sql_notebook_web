import React, { useState, useMemo } from 'react';
import { getSqlFunctions } from './sql-functions';
import type { SqlFunctionDef } from './sql-functions';

interface WikiProps {
  onClose?: () => void;
}

const Wiki: React.FC<WikiProps> = ({ onClose }) => {
  const [search, setSearch] = useState('');
  const [dialect, setDialect] = useState<'postgresql' | 'duckdb'>('postgresql');
  const functions = getSqlFunctions(dialect);

  const sections = useMemo(() => {
    const groups: Record<string, SqlFunctionDef[]> = {};
    for (const fn of functions) {
      if (!groups[fn.category]) groups[fn.category] = [];
      groups[fn.category].push(fn);
    }
    
    return Object.keys(groups).map(category => ({
      title: category,
      items: groups[category]
    }));
  }, [functions]);

  const searchResults = useMemo(() => {
    if (!search.trim()) return [];
    const query = search.toLowerCase();
    
    const scored = functions.map(item => {
      let score = 0;
      const nameLower = item.name.toLowerCase();
      const docLower = item.doc.toLowerCase();
      const syntaxLower = item.syntax.toLowerCase();
      const exampleLower = (item.example || '').toLowerCase();
      
      const inName = nameLower.includes(query);
      const inDoc = docLower.includes(query);
      const inSyntax = syntaxLower.includes(query);
      const inExample = exampleLower.includes(query);
      
      if (!inName && !inDoc && !inSyntax && !inExample) {
        return { item, score: 0 };
      }
      
      if (inName) {
        if (nameLower === query) score += 1000;
        else if (nameLower.startsWith(query)) score += 500;
        else score += 200;
      }
      if (inDoc) score += 50;
      if (inSyntax) score += 20;
      if (inExample) score += 10;
      
      return { item, score };
    }).filter(r => r.score > 0);
    
    scored.sort((a, b) => b.score - a.score);
    return scored.map(r => r.item);
  }, [functions, search]);

  const highlightText = (text: string | undefined, query: string) => {
    if (!text) return '';
    if (!query.trim()) return text;
    
    const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escapedQuery})`, 'gi'));
    
    return (
      <>
        {parts.map((part, i) => 
          part.toLowerCase() === query.toLowerCase() ? (
            <mark 
              key={i} 
              style={{ 
                backgroundColor: 'color-mix(in srgb, var(--warning) 30%, transparent)', 
                color: 'inherit', 
                borderRadius: 'var(--border-radius-sm)', 
                padding: '0 2px',
                fontWeight: 'inherit'
              }}
            >
              {part}
            </mark>
          ) : part
        )}
      </>
    );
  };

  const renderItem = (item: SqlFunctionDef, index: number, isSearchResult = false, totalCount = 0) => {
    const nameNode = highlightText(item.name, search);
    const syntaxNode = highlightText(item.syntax, search);
    const docNode = highlightText(item.doc, search);
    const exampleNode = item.example ? highlightText(item.example, search) : null;

    const itemContent = (
      <>
        {isSearchResult ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--text-main)' }}>
              {nameNode}
            </div>
            <span style={{
              fontSize: 'var(--text-xs)',
              textTransform: 'uppercase',
              padding: '2px 6px',
              borderRadius: 'var(--border-radius-sm)',
              backgroundColor: 'var(--bg-app)',
              color: 'var(--text-muted)',
              border: '1px solid var(--border-color)',
              fontWeight: 600
            }}>
              {item.category}
            </span>
          </div>
        ) : (
          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 4, color: 'var(--text-main)' }}>
            {nameNode}
          </div>
        )}
        <div style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 'var(--text-xs)',
          background: 'var(--bg-surface-hover)',
          padding: '2px 6px',
          borderRadius: 'var(--border-radius-sm)',
          color: 'var(--primary)',
          display: 'inline-block',
          marginBottom: 4
        }}>
          {syntaxNode}
        </div>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', lineHeight: 1.4, marginBottom: item.example ? 6 : 0 }}>
          {docNode}
        </div>
        {item.example && (
          <div style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 'var(--text-xs)',
            background: 'var(--bg-app)',
            padding: 8,
            borderRadius: 'var(--border-radius-sm)',
            color: 'var(--text-main)',
            whiteSpace: 'pre-wrap',
            border: '1px solid var(--border-color)',
            marginTop: 6
          }}>
            <div style={{ marginBottom: item.exampleResult ? 6 : 0 }}>
              <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Example:</span><br/>
              <span style={{ color: 'var(--text-main)' }}>{exampleNode}</span>
            </div>
            {item.exampleResult && (
              <div style={{ 
                borderTop: '1px dashed var(--border-color)', 
                paddingTop: 6, 
                marginTop: 6, 
                display: 'flex', 
                alignItems: 'baseline', 
                gap: 6
              }}>
                <span style={{ color: 'var(--success)', fontWeight: 600 }}>Result:</span>
                <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>{highlightText(item.exampleResult, search)}</span>
              </div>
            )}
          </div>
        )}
      </>
    );

    if (isSearchResult) {
      return (
        <div key={index} style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--border-radius-sm)',
          padding: 12,
          height: 'fit-content'
        }}>
          {itemContent}
        </div>
      );
    }

    return (
      <div key={index} style={{
        marginBottom: index === totalCount - 1 ? 0 : 12,
        paddingBottom: index === totalCount - 1 ? 0 : 12,
        borderBottom: index === totalCount - 1 ? 'none' : '1px solid var(--border-color)'
      }}>
        {itemContent}
      </div>
    );
  };

  return (
    <div style={{
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      background: 'var(--bg-app)',
      borderTop: '1px solid var(--border-color)',
      padding: 16,
      color: 'var(--text-main)',
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      boxSizing: 'border-box'
    }}>
      <div style={{
        fontSize: 'var(--text-base)',
        fontWeight: 600,
        marginBottom: 12,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        color: 'var(--primary)',
        justifyContent: 'space-between'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
          <select
            value={dialect}
            onChange={(e) => setDialect(e.target.value as 'postgresql' | 'duckdb')}
            style={{
              background: 'transparent',
              color: 'inherit',
              border: 'none',
              fontSize: 'inherit',
              fontWeight: 'inherit',
              outline: 'none',
              cursor: 'pointer'
            }}
          >
            <option value="postgresql">PostgreSQL Reference</option>
            <option value="duckdb">DuckDB Reference</option>
          </select>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input // ignore-reusable 
            type="text" 
            placeholder="Search functions..." 
            value={search}
            onChange={e => setSearch(e.target.value)}
            autoFocus
            style={{
              padding: '4px 8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-surface)',
              color: 'var(--text-main)',
              borderRadius: 'var(--border-radius-sm)',
              fontSize: 'var(--text-sm)',
              outline: 'none',
              width: 200
            }}
          />
          {onClose && (
            <button 
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 4
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          )}
        </div>
      </div>
      
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: 16,
        overflowY: 'auto',
        paddingRight: 8,
        flex: 1
      }}>
        {search.trim() ? (
          searchResults.map((item, idx) => renderItem(item, idx, true))
        ) : (
          sections.map(sec => (
            <div key={sec.title} style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--border-radius-sm)',
              padding: 12,
              height: 'fit-content'
            }}>
              <h3 style={{
                margin: '0 0 10px 0',
                fontSize: 'var(--text-sm)',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                fontWeight: 600,
                letterSpacing: 0.5
              }}>{sec.title}</h3>
              {sec.items.map((item, idx) => renderItem(item, idx, false, sec.items.length))}
            </div>
          ))
        )}
        {search.trim() && searchResults.length === 0 && (
          <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', padding: 20 }}>No functions found matching "{search}"</div>
        )}
      </div>
    </div>
  );
};

export default Wiki;
