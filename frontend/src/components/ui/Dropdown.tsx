import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';

export interface DropdownOption<T = string | number> {
  value: T;
  label: string | React.ReactNode;
}

interface DropdownProps<T = string | number> {
  options: DropdownOption<T>[];
  value: T;
  onChange: (value: T) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  width?: string | number;
}

const Dropdown = <T extends string | number>({
  options,
  value,
  onChange,
  placeholder,
  className,
  style,
  disabled,
  width
}: DropdownProps<T>) => {
  const [isOpen, setIsOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const [isFocused, setIsFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find(opt => opt.value === value);
  const displayLabel = selectedOption ? selectedOption.label : (placeholder || '(Select)');

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen && focusedIndex >= 0 && menuRef.current) {
      const item = menuRef.current.children[focusedIndex] as HTMLElement;
      if (item) {
        item.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [focusedIndex, isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
        const idx = options.findIndex(opt => opt.value === value);
        setFocusedIndex(idx >= 0 ? idx : 0);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setFocusedIndex(prev => (prev + 1) % options.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setFocusedIndex(prev => (prev - 1 + options.length) % options.length);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (focusedIndex >= 0 && focusedIndex < options.length) {
          onChange(options[focusedIndex].value);
          setIsOpen(false);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        break;
      case 'Tab':
        setIsOpen(false);
        break;
      default:
        break;
    }
  };

  const handleSelect = (val: T) => {
    onChange(val);
    setIsOpen(false);
  };

  const handleFocus = () => {
    setIsFocused(true);
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (containerRef.current && containerRef.current.contains(e.relatedTarget as Node)) {
      return;
    }
    setIsOpen(false);
    setIsFocused(false);
  };

  return (
    <div
      ref={containerRef}
      className={`custom-select-container ${className || ''}`}
      style={{ width: width || '100%', outline: 'none', position: 'relative', ...style }}
      onKeyDown={handleKeyDown}
      onFocus={handleFocus}
      onBlur={handleBlur}
      tabIndex={disabled ? -1 : 0}
    >
      <div
        className="sqlnb-select custom-select-trigger"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingRight: 10,
          background: 'var(--bg-surface)',
          opacity: disabled ? 0.6 : 1,
          pointerEvents: disabled ? 'none' : 'auto',
          cursor: disabled ? 'not-allowed' : 'pointer',
          boxShadow: (isOpen || isFocused) ? '0 0 0 2px var(--primary-light)' : 'none',
          borderColor: (isOpen || isFocused) ? 'var(--primary)' : 'var(--border-color)',
          height: '32px',
          boxSizing: 'border-box'
        }}
        onClick={() => !disabled && setIsOpen(!isOpen)}
      >
        <span className="custom-select-value" style={{ marginRight: 8, fontSize: 'var(--text-md)', userSelect: 'none' }}>
          {displayLabel}
        </span>
        <span
          className="custom-select-arrow"
          style={{
            transform: isOpen ? 'rotate(180deg)' : 'none',
            display: 'flex',
            alignItems: 'center'
          }}
        >
          <ChevronDown size={14} />
        </span>
      </div>
      {isOpen && (
        <div
          ref={menuRef}
          className="custom-select-menu"
          style={{
            left: 0,
            right: 0,
            top: '100%',
            marginTop: 4,
            maxHeight: 260,
            overflowY: 'auto'
          }}
        >
          {options.map((opt, i) => {
            const isSelected = opt.value === value;
            const isFocusedItem = i === focusedIndex;
            return (
              <div
                key={i}
                className={`custom-select-item ${isSelected ? 'selected' : ''}`}
                style={{
                  background: isFocusedItem ? 'var(--primary-light)' : (isSelected ? 'var(--bg-surface-hover)' : 'transparent'),
                  color: isFocusedItem || isSelected ? 'var(--primary)' : 'var(--text-main)',
                  fontWeight: isSelected ? 600 : 400
                }}
                onClick={() => handleSelect(opt.value)}
                onMouseEnter={() => setFocusedIndex(i)}
              >
                {opt.label}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Dropdown;
