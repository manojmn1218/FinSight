import React, { useState, useMemo } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, FileText, Lightbulb, Crown, HelpCircle, User, Timer, Upload, BarChart3, Target, Download, Menu, X, FileSpreadsheet, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { useFinance } from '../context/FinanceContext';
import { formatSessionDuration } from '../utils/format';
import { detectRecurringGrouped } from '../utils/transactionParser';
import FinSightChatbot from './FinSightChatbot';
import FinSightLogo from './FinSightLogo';

const MAIN_NAV = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/transactions', label: 'Transactions', icon: Upload },
  { path: '/manual-entry', label: 'Manual Entry', icon: FileSpreadsheet },
  { path: '/analytics', label: 'Analytics', icon: BarChart3 },
  { path: '/reports', label: 'Reports', icon: FileText },
  { path: '/insights', label: 'Insights', icon: Lightbulb },
  { path: '/portfolio', label: 'Portfolio', icon: Crown },
];

const ACCOUNT_NAV = [
  { path: '/goals', label: 'Goals', icon: Target },
  { path: '/export', label: 'Export', icon: Download },
  { path: '/profile', label: 'Profile', icon: User },
  { path: '/premium', label: 'Premium', icon: Crown },
  { path: '/support', label: 'Support', icon: HelpCircle },
];

export default function DashboardLayout() {
  const loc = useLocation();
  const nav = useNavigate();
  const { data, setData, logoutUser, sessionTimeLeft } = useFinance();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Count recurring alerts for badge
  const recurringAlertCount = useMemo(() => {
    const txns = data.transactions || [];
    if (txns.length === 0) return 0;
    const groups = detectRecurringGrouped(txns);
    return groups.filter(g => g.isHighCost).length;
  }, [data.transactions]);

  void logoutUser;
  void nav;

  const sessionLow = sessionTimeLeft > 0 && sessionTimeLeft < 5 * 60 * 1000;

  const adminEmail = (import.meta.env.VITE_ADMIN_EMAIL || 'finsight27@gmail.com').toLowerCase();
  const isUserAdmin = data.isAdmin || data.userEmail.toLowerCase() === adminEmail;

  const accountNavItems = useMemo(() => {
    const items = [...ACCOUNT_NAV];
    if (isUserAdmin) {
      items.push({ path: '/admin/dashboard', label: 'Admin Console', icon: ShieldCheck });
    }
    return items;
  }, [isUserAdmin]);

  const initials = (data.userName || 'U').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

  const renderNav = (items: typeof MAIN_NAV) => items.map(lnk => {
    const active = loc.pathname.startsWith(lnk.path);
    const Icon = lnk.icon;
    const showBadge = lnk.path === '/analytics' && recurringAlertCount > 0;
    return (
      <Link
        key={lnk.path}
        to={lnk.path}
        className={`nav-item${active ? ' active' : ''}`}
        onClick={() => setMobileOpen(false)}
      >
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Icon size={18} className="nav-icon" />
          {showBadge && (
            <span className="notif-badge" style={{ position: 'absolute', top: -6, right: -8 }}>
              {recurringAlertCount}
            </span>
          )}
        </div>
        <span>{lnk.label}</span>
      </Link>
    );
  });

  return (
    <div style={{ display: 'flex', minHeight: '100vh', position: 'relative' }}>
      {/* Workspace Ambient Light Backdrop */}
      <div className="ambient-stage" style={{ position: 'fixed', inset: 0, zIndex: 0 }} aria-hidden="true">
        <div className="ambient-orb ambient-orb--warm" style={{ top: '-12%', left: '16%' }} />
        <div className="ambient-orb ambient-orb--amber" style={{ bottom: '-14%', right: '8%' }} />
        <div className="ambient-orb ambient-orb--cool" style={{ top: '36%', right: '22%' }} />
      </div>
      {/* Mobile menu button */}
      <button
        onClick={() => setMobileOpen(!mobileOpen)}
        className="btn-ghost"
        aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
        style={{
          position: 'fixed', top: 12, left: 12, zIndex: 150, padding: 8,
          display: 'none',
          background: 'var(--surface)',
          borderRadius: 8,
          border: '1px solid var(--border)',
        }}
        id="mobile-menu-btn"
      >
        {mobileOpen ? <X size={22} /> : <Menu size={22} />}
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 99 }}
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar (Layered Frosted Glass Rail on 8pt Grid) */}
      <aside className={`sidebar-collapsible${mobileOpen ? ' open' : ''}`} style={{
        width: 248,
        height: '100vh',
        maxHeight: '100vh',
        overflowY: 'hidden',
        overflowX: 'hidden',
        padding: '16px 12px 8px',
        background: 'rgba(239, 233, 222, 0.74)',
        backdropFilter: 'blur(24px) saturate(150%)',
        WebkitBackdropFilter: 'blur(24px) saturate(150%)',
        borderRight: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        position: 'relative',
        zIndex: 20,
      }}>
        {/* Clickable Brand Logo Header */}
        <Link to="/dashboard" style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '3px 8px 6px', textDecoration: 'none', color: 'inherit' }}>
          <FinSightLogo size={40} className="app-logo" />
          <span className="sidebar-session-text" style={{ fontWeight: 900, fontSize: 19.5, letterSpacing: -0.4, background: 'var(--grad)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            FinSight
          </span>
        </Link>

        {/* User Card & Quick Stealth Mode Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
          <Link to="/profile" style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 9, padding: '5px 8px', background: 'var(--surface)', borderRadius: 9, border: '1px solid var(--border)', textDecoration: 'none', color: 'inherit', boxShadow: '0 1px 3px rgba(28,25,23,0.04)', minWidth: 0 }}>
            <div style={{
              width: 40, height: 40, borderRadius: 10,
              background: 'var(--grad)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#ffffff', fontWeight: 700, fontSize: 15,
              flexShrink: 0,
            }}>
              {initials}
            </div>
            <div className="sidebar-user-info" style={{ overflow: 'hidden', lineHeight: 1.25 }}>
              <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {data.userName || 'User'}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {data.userEmail || 'user@finsight.ai'}
              </div>
            </div>
          </Link>

          <button
            onClick={(e) => {
              e.preventDefault();
              setData({ stealthMode: !data.stealthMode });
            }}
            title={data.stealthMode ? 'Stealth Mode Active (Click to reveal balances)' : 'Enable Stealth Shield (Mask balances)'}
            style={{
              width: 38,
              height: 40,
              borderRadius: 9,
              border: `1px solid ${data.stealthMode ? 'var(--pop)' : 'var(--border)'}`,
              background: data.stealthMode ? 'rgba(234, 88, 12, 0.12)' : 'var(--surface)',
              color: data.stealthMode ? 'var(--pop)' : 'var(--text3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
              transition: 'all 0.15s ease',
            }}
          >
            {data.stealthMode ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        {/* Navigation Tabs Container — Fills sidebar with regular space without scrolling */}
        <div className="sidebar-nav-container">
          <div className="sidebar-nav-section">
            <div className="section-label" style={{ fontSize: 10, padding: '0 8px', marginBottom: 3, fontWeight: 700, letterSpacing: 0.8 }}>Main</div>
            <nav className="sidebar-nav-group">
              {renderNav(MAIN_NAV)}
            </nav>
          </div>

          <div className="sidebar-nav-section">
            <div className="section-label" style={{ fontSize: 10, padding: '0 8px', marginBottom: 3, fontWeight: 700, letterSpacing: 0.8 }}>Tools &amp; Account</div>
            <nav className="sidebar-nav-group">
              {renderNav(accountNavItems)}
            </nav>
          </div>
        </div>

        {/* Session timer pill */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '4px 10px', margin: '0 2px',
          borderRadius: 999,
          background: sessionLow ? 'rgba(248,113,113,0.08)' : 'var(--surface)',
          border: `1px solid ${sessionLow ? 'rgba(248,113,113,0.15)' : 'var(--border)'}`,
          fontSize: 10.5, fontWeight: 600,
          color: sessionLow ? 'var(--red)' : 'var(--text3)',
        }}>
          <Timer size={11} />
          <span className="sidebar-session-text">
            {formatSessionDuration(sessionTimeLeft, true)}
          </span>
          <div style={{
            width: 5, height: 5, borderRadius: '50%',
            background: sessionLow ? 'var(--red)' : 'var(--green)',
            animation: sessionLow ? 'pulse 1s infinite' : 'none',
            marginLeft: 'auto',
          }} />
        </div>

        {/* Footer info & copyright */}
        <div className="sidebar-session-text" style={{ padding: '6px 8px 2px', fontSize: 9.5, color: 'var(--text3)', borderTop: '1px solid var(--border)', marginTop: 4, lineHeight: 1.4, textAlign: 'center' }}>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 2 }}>
            <Link to="/legal" style={{ color: 'var(--text3)', textDecoration: 'none' }}>Legal Hub</Link>
            •
            <Link to="/support" style={{ color: 'var(--text3)', textDecoration: 'none' }}>Help Desk</Link>
          </div>
          <div>&copy; {new Date().getFullYear()} FinSight Inc.</div>
        </div>
      </aside>

      {/* Main Content */}
      <main
        className="main-content-area"
        style={{
          flex: 1,
          padding: 'var(--main-pad-y) var(--main-pad-x)',
          background: 'transparent',
          overflowY: 'auto',
          overflowX: 'hidden',
          maxHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          position: 'relative',
          zIndex: 1,
        }}
      >
        <motion.div
          key={loc.pathname}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
          style={{ flex: 1, position: 'relative', zIndex: 2 }}
        >
          <Outlet />
        </motion.div>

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

      {/* Mobile menu button styles (inline for simplicity) */}
      <style>{`
        @media (max-width: 768px) {
          #mobile-menu-btn { display: flex !important; }
        }
      `}</style>

      {/* FinSight Dedicated AI Chatbot */}
      <FinSightChatbot />
    </div>
  );
}
