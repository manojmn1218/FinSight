import React from 'react';

interface PageHeroProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  variant?: 'editorial' | 'obsidian';
  className?: string;
}

/**
 * Full-bleed architectural hero band aligned to the 8-point grid.
 * Uses crisp directional surface contrast and translucent glass planes without blurry background blobs or eyebrow pills.
 */
export default function PageHero({
  title,
  subtitle,
  actions,
  children,
  variant = 'obsidian',
  className = '',
}: PageHeroProps) {
  return (
    <section className={`hero-full-bleed hero-full-bleed--${variant} ${className}`.trim()}>
      <div className="ambient-stage" aria-hidden="true">
        <div className="ambient-grid-overlay" />
      </div>

      <div className="hero-inner">
        <div className="hero-header-row">
          <div className="hero-copy-col">
            <h1 className="type-display hero-title">{title}</h1>
            {subtitle && <p className="type-lead hero-subtitle">{subtitle}</p>}
          </div>

          {actions && <div className="hero-actions-col">{actions}</div>}
        </div>

        {children && <div className="hero-stage-content">{children}</div>}
      </div>
    </section>
  );
}
