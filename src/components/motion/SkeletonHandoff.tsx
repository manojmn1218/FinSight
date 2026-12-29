import React from 'react';

interface SkeletonHandoffProps {
  variant?: 'workspace' | 'table-rows' | 'card';
  rows?: number;
}

/**
 * Structured shimmer skeleton placeholders that crossfade seamlessly into live views.
 */
export default function SkeletonHandoff({
  variant = 'workspace',
  rows = 5,
}: SkeletonHandoffProps) {
  if (variant === 'table-rows') {
    return (
      <div aria-busy="true" aria-label="Loading records" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '16px 24px' }}>
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="skeleton-shimmer"
            style={{
              height: 44,
              borderRadius: 10,
              animationDelay: `${i * 75}ms`,
            }}
          />
        ))}
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div aria-busy="true" className="panel" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="skeleton-shimmer" style={{ height: 18, width: '38%', borderRadius: 6 }} />
        <div className="skeleton-shimmer" style={{ height: 34, width: '62%', borderRadius: 8 }} />
        <div className="skeleton-shimmer" style={{ height: 14, width: '80%', borderRadius: 6 }} />
      </div>
    );
  }

  return (
    <div
      aria-busy="true"
      aria-label="Loading FinSight workspace"
      style={{
        display: 'flex',
        minHeight: '100svh',
        background: 'var(--bg)',
        padding: 32,
        gap: 32,
        boxSizing: 'border-box',
      }}
    >
      {/* Sidebar rail placeholder */}
      <div
        className="skeleton-shimmer"
        style={{
          width: 224,
          borderRadius: 16,
          flexShrink: 0,
          display: 'none',
        }}
      />
      <div style={{ flex: 1, maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div className="skeleton-shimmer" style={{ height: 168, borderRadius: 20 }} />
        <div className="kpi-strip">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="kpi-cell">
              <div className="skeleton-shimmer" style={{ height: 14, width: '55%', borderRadius: 6, marginBottom: 10 }} />
              <div className="skeleton-shimmer" style={{ height: 30, width: '78%', borderRadius: 8 }} />
            </div>
          ))}
        </div>
        <div className="responsive-grid-2-1">
          <div className="skeleton-shimmer" style={{ height: 260, borderRadius: 16 }} />
          <div className="skeleton-shimmer" style={{ height: 260, borderRadius: 16 }} />
        </div>
      </div>
    </div>
  );
}
