import React, { useEffect } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { useRubberbandOverscroll } from '../utils/useRubberband';
import FinSightChatbot from './FinSightChatbot';
import LiquidGlassDock from './LiquidGlassDock';
import HamburgerMenu from './HamburgerMenu';

/**
 * Primary workspace layout with sidebar removed: pairs the sticky theme-synced Hamburger Menu
 * (extra features) at top with the floating Liquid Glass Tab Bar (important features) at bottom.
 */
export default function DashboardLayout() {
  const loc = useLocation();
  const { scrollRef, contentRef } = useRubberbandOverscroll<HTMLElement, HTMLDivElement>();

  useEffect(() => {
    if (!loc.hash && scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [loc.pathname, loc.hash, scrollRef]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100svh', overflow: 'hidden', position: 'relative' }}>
      {/* Workspace Subtle Architectural Horizon Stage */}
      <div className="ambient-stage" style={{ position: 'fixed', inset: 0, zIndex: 0 }} aria-hidden="true">
        <div className="ambient-grid-overlay" />
      </div>

      {/* Component 2: Top Utility Bar & Extra-Features Hamburger Menu */}
      <HamburgerMenu />

      {/* Main Scrollable Content Viewport */}
      <main
        id="main-scroll-viewport"
        ref={scrollRef}
        className="main-content-area"
        style={{
          flex: 1,
          minHeight: 0,
          padding: 'var(--main-pad-y) var(--main-pad-x)',
          background: 'transparent',
          overflowY: 'auto',
          overflowX: 'clip',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          position: 'relative',
          zIndex: 1,
        }}
      >
        <div ref={contentRef} key={loc.pathname} style={{ flex: 1, position: 'relative', zIndex: 2, willChange: 'transform' }}>
          <Outlet />
        </div>

        {/* Dashboard Universal Footer */}
        <footer style={{
          marginTop: 48,
          paddingTop: 24,
          borderTop: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 12,
          color: 'var(--text3)',
          flexWrap: 'wrap',
          gap: 16,
          position: 'relative',
          zIndex: 2,
        }}>
          <div>
            &copy; {new Date().getFullYear()} FinSight Technologies Inc. Client-side cryptographic processing &amp; zero data monetization.
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Link to="/legal" style={{ color: 'var(--text3)', textDecoration: 'none' }}>Terms &amp; ARL</Link>
            <Link to="/legal#privacy" style={{ color: 'var(--text3)', textDecoration: 'none' }}>Privacy Policy</Link>
            <Link to="/legal#dmca" style={{ color: 'var(--text3)', textDecoration: 'none' }}>DMCA Notice</Link>
            <Link to="/support" style={{ color: 'var(--text3)', textDecoration: 'none' }}>Contact Support</Link>
          </div>
        </footer>
      </main>

      {/* Component 1: Bottom Floating Important-Features Tab Bar & FinSight AI Assistant */}
      <LiquidGlassDock />
      <FinSightChatbot />
    </div>
  );
}
