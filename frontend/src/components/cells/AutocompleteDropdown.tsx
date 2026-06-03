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
        borderRadius: 'var(--border-radius-sm)',
        boxShadow: '0 4px 12px color-mix(in srgb, var(--bg-app) 50%, transparent)',
        maxHeight: '200px',
        overflowY: 'auto',
        minWidth: '200px',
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
            color: 'var(--text-main)',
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
