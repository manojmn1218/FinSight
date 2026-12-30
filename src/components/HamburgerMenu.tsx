import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Menu,
  X,
  FileSpreadsheet,
  FileText,
  Lightbulb,
  Target,
  Download,
  User,
  Crown,
  HelpCircle,
  Shield,
  ShieldCheck,
  Sun,
  Moon,
  Eye,
  EyeOff,
  Timer,
  LogOut,
  ChevronRight,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatSessionDuration } from '../utils/format';
import { useThemeSync } from '../utils/theme';
import FinSightLogo from './FinSightLogo';

const EXTRA_TOOLS_NAV = [
  { path: '/manual-entry', label: 'Manual Entry', sub: 'Add ledger transactions', icon: FileSpreadsheet },
  { path: '/reports', label: 'Reports', sub: 'Statements & tax summaries', icon: FileText },
  { path: '/insights', label: 'Insights', sub: 'AI spending patterns', icon: Lightbulb },
  { path: '/goals', label: 'Goals', sub: 'Savings targets & progress', icon: Target },
  { path: '/export', label: 'Export', sub: 'CSV, Excel & JSON data', icon: Download },
];

const ACCOUNT_EXTRA_NAV = [
  { path: '/profile', label: 'Profile', sub: 'Account & financial limits', icon: User },
  { path: '/premium', label: 'Premium', sub: 'Plans & Pro capabilities', icon: Crown },
  { path: '/support', label: 'Support', sub: 'Help desk & FAQ', icon: HelpCircle },
  { path: '/legal', label: 'Legal Hub', sub: 'Terms, Privacy & DMCA', icon: Shield },
];

/**
 * Component 2 of Navigation: Theme-synced Top Workspace Bar & Origin-Aware Hamburger Menu
 * containing all secondary tools, planning, and account routes removed from the sidebar.
 */
export default function HamburgerMenu() {
  const loc = useLocation();
  const nav = useNavigate();
  const { data, setData, logoutUser, sessionTimeLeft } = useFinance();
  const [theme, toggleTheme] = useThemeSync();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const adminEmail = (import.meta.env.VITE_ADMIN_EMAIL || 'finsight27@gmail.com').toLowerCase();
  const isUserAdmin = data.isAdmin || data.userEmail.toLowerCase() === adminEmail;

  const accountItems = useMemo(() => {
    const items = [...ACCOUNT_EXTRA_NAV];
    if (isUserAdmin) {
      items.push({
        path: '/admin/dashboard',
        label: 'Admin Console',
        sub: 'Executive telemetry & DB',
        icon: ShieldCheck,
      });
    }
    return items;
  }, [isUserAdmin]);

  const allExtraItems = useMemo(() => [...EXTRA_TOOLS_NAV, ...accountItems], [accountItems]);
  const activeExtra = allExtraItems.find(item => loc.pathname.startsWith(item.path));

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const initials = (data.userName || 'U').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
  const sessionLow = sessionTimeLeft > 0 && sessionTimeLeft < 5 * 60 * 1000;

  const handleLogout = () => {
    setOpen(false);
    logoutUser();
    nav('/login');
  };

  const renderSection = (title: string, items: typeof EXTRA_TOOLS_NAV) => (
    <div className="hamburger-section">
      <div className="hamburger-section-label">{title}</div>
      <div className="hamburger-list">
        {items.map((item, idx) => {
          const active = loc.pathname.startsWith(item.path);
          const Icon = item.icon;
          return (
            <motion.div
              key={item.path}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: Math.min(idx * 0.025, 0.14), duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              <NavLink
                to={item.path}
                onClick={() => setOpen(false)}
                className={`hamburger-item${active ? ' active' : ''}`}
              >
                {active && (
                  <motion.span
                    layoutId="hamburger-active-pill"
                    className="tap-glide-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  />
                )}
                <span className="hamburger-item-icon">
                  <Icon size={17} />
                </span>
                <span className="hamburger-item-copy">
                  <span className="hamburger-item-title">{item.label}</span>
                  <span className="hamburger-item-sub">{item.sub}</span>
                </span>
                <ChevronRight size={14} className="hamburger-item-chevron" />
              </NavLink>
            </motion.div>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      <header className="workspace-topbar" data-theme={theme}>
        <div className="workspace-topbar-inner">
          {/* Left: Hamburger Trigger + Brand Mark + Extra Route Breadcrumb */}
          <div className="workspace-topbar-left">
            <button
              ref={triggerRef}
              type="button"
              onClick={() => setOpen(v => !v)}
              className={`hamburger-trigger${open ? ' open' : ''}${activeExtra ? ' has-active' : ''}`}
              aria-expanded={open}
              aria-controls="hamburger-nav-drawer"
              aria-label={open ? 'Close features menu' : 'Open features menu'}
            >
              {open ? <X size={18} /> : <Menu size={18} />}
              <span className="hamburger-trigger-label">Menu</span>
              {activeExtra && !open && <span className="hamburger-active-dot" aria-hidden="true" />}
            </button>

            <Link to="/dashboard" className="workspace-brand">
              <FinSightLogo size={32} className="app-logo" />
              <span
                style={{
                  fontWeight: 900,
                  fontSize: 18,
                  letterSpacing: -0.4,
                  background: 'var(--grad)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                FinSight
              </span>
            </Link>

            {activeExtra && (
              <div className="workspace-crumb" aria-label="Current extra feature">
                <span className="workspace-crumb-sep">/</span>
                <span className="workspace-crumb-text">{activeExtra.label}</span>
              </div>
            )}
          </div>

          {/* Right: Synced Theme Switch + Profile Pill */}
          <div className="workspace-topbar-right">
            <button
              type="button"
              onClick={toggleTheme}
              className="topbar-utility-btn"
              aria-label={theme === 'dark' ? 'Switch to Swiss Slate Light theme' : 'Switch to Obsidian Dark theme'}
              aria-pressed={theme === 'light'}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              <span className="topbar-utility-label">{theme === 'dark' ? 'Light' : 'Obsidian'}</span>
            </button>

            <Link to="/profile" className="topbar-profile-pill" title={data.userName || 'Account Profile'}>
              <span className="topbar-avatar">{initials}</span>
              <span className="topbar-username">{data.userName || 'Account'}</span>
            </Link>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {open && (
          <>
            {/* Theme-synced Backdrop */}
            <motion.div
              className="hamburger-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />

            {/* Origin-Aware Extra Features Menu Panel */}
            <motion.nav
              id="hamburger-nav-drawer"
              aria-label="Extra features and workspace navigation"
              data-theme={theme}
              className="hamburger-menu-panel"
              initial={{ opacity: 0, scale: 0.94, y: -10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {/* Menu User & Session Header */}
              <div className="hamburger-panel-header">
                <Link
                  to="/profile"
                  onClick={() => setOpen(false)}
                  className="hamburger-user-card"
                >
                  <div className="hamburger-user-avatar">{initials}</div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="hamburger-user-name">{data.userName || 'User'}</div>
                    <div className="hamburger-user-email">{data.userEmail || 'user@finsight.ai'}</div>
                  </div>
                </Link>
                <div
                  className="hamburger-session-pill"
                  style={{
                    color: sessionLow ? 'var(--red)' : 'var(--text2)',
                    borderColor: sessionLow ? 'rgba(248, 113, 113, 0.35)' : 'var(--border)',
                  }}
                  title="Remaining session time"
                >
                  <Timer size={12} />
                  <span className="tnum">{formatSessionDuration(sessionTimeLeft, true)}</span>
                </div>
              </div>

              {/* Scrollable Extra Feature Groups */}
              <div className="hamburger-panel-scroll">
                {renderSection('Tools & Planning', EXTRA_TOOLS_NAV)}
                {renderSection('Account & Help', accountItems)}
              </div>

              {/* Synced Theme + Stealth + Sign Out Controls */}
              <div className="hamburger-panel-footer">
                <div className="hamburger-quick-controls">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="hamburger-footer-btn"
                    aria-pressed={theme === 'light'}
                  >
                    {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                    <span>{theme === 'dark' ? 'Swiss Light' : 'Obsidian Dark'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setData({ stealthMode: !data.stealthMode })}
                    className={`hamburger-footer-btn${data.stealthMode ? ' active' : ''}`}
                    aria-pressed={!!data.stealthMode}
                  >
                    {data.stealthMode ? <EyeOff size={15} /> : <Eye size={15} />}
                    <span>{data.stealthMode ? 'Masked' : 'Stealth'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="hamburger-signout-btn"
                >
                  <LogOut size={15} />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.nav>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
