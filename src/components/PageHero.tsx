import React from 'react';
import { motion } from 'framer-motion';

interface PageHeroProps {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  variant?: 'editorial' | 'obsidian';
  className?: string;
}

/**
 * Full-bleed atmospheric hero band that snaps to the 8-point spatial grid,
 * projects multi-layered studio ambient light, and frames a clear visual hierarchy.
 */
export default function PageHero({
  eyebrow,
  title,
  subtitle,
  actions,
  children,
  variant = 'editorial',
  className = '',
}: PageHeroProps) {
  const isObsidian = variant === 'obsidian';

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className={`hero-full-bleed hero-full-bleed--${variant} ${className}`.trim()}
    >
      {/* Ambient studio lighting pools */}
      <div className="ambient-stage" aria-hidden="true">
        <div className={`ambient-orb ambient-orb--warm ${isObsidian ? 'ambient-orb--intense' : ''}`} />
        <div className={`ambient-orb ambient-orb--amber ${isObsidian ? 'ambient-orb--intense' : ''}`} />
        <div className="ambient-orb ambient-orb--cool" />
        <div className="ambient-grid-overlay" />
      </div>

      {/* Inner aligned 8pt container */}
      <div className="hero-inner">
        <div className="hero-header-row">
          <div className="hero-copy-col">
            {eyebrow && <div className="hero-eyebrow">{eyebrow}</div>}
            <h1 className="type-display hero-title">{title}</h1>
            {subtitle && <p className="type-lead hero-subtitle">{subtitle}</p>}
          </div>

          {actions && <div className="hero-actions-col">{actions}</div>}
        </div>

        {children && <div className="hero-stage-content">{children}</div>}
      </div>
    </motion.section>
  );
}
