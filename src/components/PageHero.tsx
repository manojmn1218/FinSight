import React, { useEffect, useRef } from 'react';

interface PageHeroProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  variant?: 'editorial' | 'obsidian';
  className?: string;
}

/**
 * Full-bleed architectural hero band aligned to the 8-point grid with GPU-composited
 * parallax depth collapse driven by `#main-scroll-viewport`.
 */
export default function PageHero({
  title,
  subtitle,
  actions,
  children,
  variant = 'obsidian',
  className = '',
}: PageHeroProps) {
  const innerRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const scroller = document.getElementById('main-scroll-viewport');
    if (!scroller) return;

    let rafId = 0;

    const applyParallax = () => {
      const y = Math.min(scroller.scrollTop, 260);
      const progress = Math.min(1, y / 240);
      if (innerRef.current) {
        innerRef.current.style.transform = `translate3d(0, ${(y * 0.16).toFixed(1)}px, 0) scale(${(1 - progress * 0.03).toFixed(4)})`;
        innerRef.current.style.opacity = `${(1 - progress * 0.24).toFixed(3)}`;
      }
      if (bgRef.current) {
        bgRef.current.style.transform = `translate3d(0, ${(y * 0.08).toFixed(1)}px, 0)`;
      }
    };

    const onScroll = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(applyParallax);
    };

    applyParallax();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      scroller.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <section className={`hero-full-bleed hero-full-bleed--${variant} ${className}`.trim()}>
      <div className="ambient-stage" ref={bgRef} aria-hidden="true" style={{ willChange: 'transform' }}>
        <div className="ambient-grid-overlay" />
      </div>

      <div className="hero-inner" ref={innerRef} style={{ willChange: 'transform, opacity', transformOrigin: 'center top' }}>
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
