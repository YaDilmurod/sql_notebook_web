import React, { useEffect, useRef } from 'react';

export interface Suggestion {
  label: string;
  kind: 'keyword' | 'table' | 'view' | 'materialized_view' | 'column' | 'type' | 'schema';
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
        activeElement.scrollIntoView({ block: 'nearest' });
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
        borderRadius: '4px',
        boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
        maxHeight: '200px',
        overflowY: 'auto',
        minWidth: '200px',
        fontFamily: 'var(--font-mono)',
        fontSize: '13px',
        ...style
      }}
    >
      {suggestions.map((suggestion, idx) => (
        <div
          key={idx}
          onClick={() => onSelect(suggestion)}
          style={{
            padding: '6px 12px',
            cursor: 'pointer',
            backgroundColor: idx === selectedIndex ? 'var(--bg-surface-hover)' : 'transparent',
            color: idx === selectedIndex ? 'var(--text-main)' : 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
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
          <span style={{ 
            fontSize: '9px', 
            textTransform: 'uppercase', 
            padding: '2px 4px', 
            borderRadius: '3px',
            backgroundColor: suggestion.kind === 'keyword' ? 'var(--accent-color)' : 
                             suggestion.kind === 'table' ? '#4CAF50' : 
                             suggestion.kind === 'view' ? '#2196F3' : 
                             suggestion.kind === 'materialized_view' ? '#E91E63' : 
                             suggestion.kind === 'type' ? '#9C27B0' : 
                             suggestion.kind === 'schema' ? '#00BCD4' : '#FF9800',
            color: '#fff',
            fontWeight: 600
          }}>
            {suggestion.kind === 'materialized_view' ? 'matview' : suggestion.kind}
          </span>
          {suggestion.label}
        </div>
      ))}
    </div>
  );
};

export default AutocompleteDropdown;
