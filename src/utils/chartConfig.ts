import type { CSSProperties } from 'react';

/** Shared fast animation props so Recharts Pies, Bars, Areas, and Lines sweep in crisply (~220ms vs 1.9s default). */
export const FAST_CHART_ANIM = {
  animationBegin: 0,
  animationDuration: 220,
  animationEasing: 'ease-out' as const,
};

/** Snappy hover tooltip motion across pie slices and bar groups. */
export const FAST_TOOLTIP_PROPS = {
  animationDuration: 50,
  animationEasing: 'ease-out' as const,
};

export const CHART_TOOLTIP_STYLE: CSSProperties = {
  background: 'var(--bg3)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  fontSize: 13,
  color: 'var(--text)',
  boxShadow: 'var(--shadow)',
};
