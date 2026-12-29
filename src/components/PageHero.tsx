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
 * Full-bleed architectural hero band aligned to the 12-column grid with GPU-composited
 * parallax depth collapse and scroll-linked telemetry rule driven by `#main-scroll-viewport`.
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
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scroller = document.getElementById('main-scroll-viewport');
    if (!scroller) return;

    let rafId = 0;

    const applyScrollMotion = () => {
      const y = scroller.scrollTop;
      const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      const scrollFraction = Math.min(1, Math.max(0, y / maxScroll));

      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${scrollFraction.toFixed(4)})`;
      }

      if (!reduced) {
        const clampedY = Math.min(y, 260);
        const progress = Math.min(1, clampedY / 240);
        if (innerRef.current) {
          innerRef.current.style.transform = `translate3d(0, ${(clampedY * 0.16).toFixed(1)}px, 0) scale(${(1 - progress * 0.03).toFixed(4)})`;
          innerRef.current.style.opacity = `${(1 - progress * 0.24).toFixed(3)}`;
        }
        if (bgRef.current) {
          bgRef.current.style.transform = `translate3d(0, ${(clampedY * 0.08).toFixed(1)}px, 0)`;
        }
      }
    };

    const onScroll = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(applyScrollMotion);
    };

    applyScrollMotion();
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
            <h1 className="type-display hero-title stagger-reveal" style={{ '--stagger-i': 0 } as React.CSSProperties}>
              {title}
            </h1>
            {subtitle && (
              <p className="type-lead hero-subtitle stagger-reveal" style={{ '--stagger-i': 1 } as React.CSSProperties}>
                {subtitle}
              </p>
            )}
          </div>

          {actions && (
            <div className="hero-actions-col stagger-reveal" style={{ '--stagger-i': 2 } as React.CSSProperties}>
              {actions}
            </div>
          )}
        </div>

        {children && (
          <div className="hero-stage-content stagger-reveal" style={{ '--stagger-i': 3 } as React.CSSProperties}>
            {children}
          </div>
        )}
      </div>

      <div ref={progressRef} className="hero-scroll-progress" aria-hidden="true" />
    </section>
  );
}
