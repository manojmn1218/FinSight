import React, { useState } from 'react';
import { Search, X } from 'lucide-react';

interface ExpandingSearchProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  collapsedWidth?: number;
  expandedWidth?: number;
}

/**
 * Compact search control that glides wider on focus or active input without causing overflow.
 */
export default function ExpandingSearch({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel = 'Search records',
  collapsedWidth = 230,
  expandedWidth = 360,
}: ExpandingSearchProps) {
  const [focused, setFocused] = useState(false);
  const isExpanded = focused || value.trim().length > 0;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: isExpanded ? expandedWidth : collapsedWidth,
        transition: 'max-width 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      <Search
        size={15}
        style={{
          position: 'absolute',
          left: 13,
          top: '50%',
          transform: 'translateY(-50%)',
          color: isExpanded ? 'var(--pop)' : 'var(--text3)',
          pointerEvents: 'none',
          transition: 'color 0.2s ease',
        }}
      />
      <input
        type="text"
        className="input"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={e => onChange(e.target.value)}
        style={{
          paddingLeft: 38,
          paddingRight: value ? 34 : 14,
          paddingTop: 9,
          paddingBottom: 9,
          fontSize: 13.5,
        }}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search query"
          style={{
            position: 'absolute',
            right: 10,
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'none',
            border: 'none',
            color: 'var(--text3)',
            cursor: 'pointer',
            padding: 3,
            display: 'flex',
            borderRadius: 6,
          }}
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}
