import React, { useEffect, useRef } from 'react';

export interface Suggestion {
  label: string;
  kind: 'keyword' | 'table' | 'view' | 'materialized_view' | 'column' | 'type' | 'schema';
  description?: string;
  insertText?: string;
}

interface AutocompleteDropdownProps {
  suggestions: Suggestion[];
  selectedIndex: number;
  top: number;
  left: number;
  onSelect: (suggestion: Suggestion) => void;
  position?: 'absolute' | 'fixed';
  width?: string | number;
  style?: React.CSSProperties;
  className?: string;
}

const AutocompleteDropdown: React.FC<AutocompleteDropdownProps> = ({
  suggestions,
  selectedIndex,
  top,
  left,
  onSelect,
  position = 'absolute',
  width,
  style = {},
  className
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      const activeElement = containerRef.current.children[selectedIndex] as HTMLElement;
      if (activeElement) {
        const container = containerRef.current;
        if (activeElement.offsetTop < container.scrollTop) {
          container.scrollTop = activeElement.offsetTop;
        } else if (activeElement.offsetTop + activeElement.offsetHeight > container.scrollTop + container.offsetHeight) {
          container.scrollTop = activeElement.offsetTop + activeElement.offsetHeight - container.offsetHeight;
        }
      }
    }
  }, [selectedIndex]);

  if (suggestions.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        position,
        top: position === 'fixed' ? `${top}px` : `${top + 4}px`,
        left: left + 'px',
        width: width,
        zIndex: 100000,
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--border-radius-sm)',
        boxShadow: '0 4px 12px color-mix(in srgb, var(--bg-app) 50%, transparent)',
        maxHeight: '300px', // slightly taller for descriptions
        overflowY: 'auto',
        minWidth: '250px', // slightly wider for descriptions
        fontFamily: 'var(--font-mono)',
        fontSize: 'var(--text-md)',
        ...style
      }}
    >
      {suggestions.map((suggestion, idx) => (
        <div
          key={idx}
          onClick={() => onSelect(suggestion)}
          style={{
            padding: '8px 12px', // slightly taller padding
            cursor: 'pointer',
            backgroundColor: idx === selectedIndex ? 'var(--bg-surface-hover)' : 'transparent',
            color: idx === selectedIndex ? 'var(--text-main)' : 'var(--text-muted)',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--bg-surface-hover)';
          }}
          onMouseLeave={(e) => {
            if (idx !== selectedIndex) {
              (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent';
            }
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ 
              fontSize: 'var(--text-xs)', 
              textTransform: 'uppercase', 
              padding: '2px 4px', 
              borderRadius: 'var(--border-radius-sm)',
              backgroundColor: suggestion.kind === 'keyword' ? 'var(--primary)' : 
                               suggestion.kind === 'table' ? 'var(--success)' : 
                               suggestion.kind === 'view' ? 'var(--primary)' : 
                               suggestion.kind === 'materialized_view' ? 'var(--danger)' : 
                               suggestion.kind === 'type' ? 'var(--primary)' : 
                               suggestion.kind === 'schema' ? 'var(--primary)' : 'var(--warning)',
              color: 'var(--bg-app)',
              fontWeight: 600,
              minWidth: 'max-content'
            }}>
              {suggestion.kind === 'materialized_view' ? 'matview' : suggestion.kind}
            </span>
            <span style={{ fontWeight: 500, color: 'var(--text-main)' }}>{suggestion.label}</span>
          </div>
          {suggestion.description && (
            <div style={{ 
              fontSize: 'var(--text-xs)', 
              color: 'var(--text-muted)', 
              paddingLeft: '2px',
              fontFamily: 'var(--font-sans)' // use sans for readable descriptions
            }}>
              {suggestion.description}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export default AutocompleteDropdown;
