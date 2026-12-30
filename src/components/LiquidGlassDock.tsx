import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  Upload,
  BarChart3,
  Crown,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Bot,
  ArrowUp,
  ChevronUp,
  FileSpreadsheet,
  FileText,
  Lightbulb,
  Target,
  Download,
  User,
  HelpCircle,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { detectRecurringGrouped } from '../utils/transactionParser';
import { useThemeSync } from '../utils/theme';

const IMPORTANT_TABS = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/transactions', label: 'Transactions', icon: Upload },
  { path: '/analytics', label: 'Analytics', icon: BarChart3 },
  { path: '/portfolio', label: 'Portfolio', icon: Crown },
];

const EXTRA_PAGE_META = [
  { path: '/manual-entry', label: 'Manual Entry', icon: FileSpreadsheet },
  { path: '/reports', label: 'Reports', icon: FileText },
  { path: '/insights', label: 'Insights', icon: Lightbulb },
  { path: '/goals', label: 'Goals', icon: Target },
  { path: '/export', label: 'Export', icon: Download },
  { path: '/profile', label: 'Profile', icon: User },
  { path: '/premium', label: 'Premium', icon: Crown },
  { path: '/support', label: 'Support', icon: HelpCircle },
  { path: '/coming-soon', label: 'Roadmap', icon: LayoutDashboard },
];

const PROGRESS_RING_R = 9;
const PROGRESS_RING_C = 2 * Math.PI * PROGRESS_RING_R;

/**
 * Component 1 of Navigation: Existing Floating Liquid Glass Tab Bar featuring only the
 * primary core tabs at rest and morphing smoothly into a scroll-reactive Name Pill when scrolling down.
 */
export default function LiquidGlassDock() {
  const location = useLocation();
  const { data, setData } = useFinance();
  const [theme, toggleTheme] = useThemeSync();
  const [chatOpen, setChatOpen] = useState(false);

  const [scrollCompact, setScrollCompact] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focusedWithin, setFocusedWithin] = useState(false);
  const [manualExpanded, setManualExpanded] = useState(false);
  const lastScrollYRef = useRef(0);

  const recurringAlertCount = useMemo(() => {
    const txns = data.transactions || [];
    if (txns.length === 0) return 0;
    return detectRecurringGrouped(txns).filter(g => g.isHighCost).length;
  }, [data.transactions]);

  const activeRouteMeta = useMemo(() => {
    const all = [...IMPORTANT_TABS, ...EXTRA_PAGE_META];
    return all.find(item => location.pathname.startsWith(item.path)) || IMPORTANT_TABS[0];
  }, [location.pathname]);

  useEffect(() => {
    const onChatState = (e: Event) => {
      const detail = (e as CustomEvent<{ isOpen?: boolean }>).detail;
      if (typeof detail?.isOpen === 'boolean') {
        setChatOpen(detail.isOpen);
      }
    };
    window.addEventListener('finsight:chatbot-state', onChatState);
    return () => window.removeEventListener('finsight:chatbot-state', onChatState);
  }, []);

  useEffect(() => {
    lastScrollYRef.current = 0;

    const scroller = document.getElementById('main-scroll-viewport');
    if (!scroller) return;

    let rafId = 0;

    const updateScrollState = () => {
      const y = scroller.scrollTop;
      const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      const fraction = maxScroll > 0 ? Math.min(1, Math.max(0, y / maxScroll)) : 0;
      const delta = y - lastScrollYRef.current;

      setScrollProgress(fraction);

      if (maxScroll <= 120 || y < 48) {
        setScrollCompact(false);
        setManualExpanded(false);
      } else if (delta > 6 && y > 72) {
        setScrollCompact(true);
        setManualExpanded(false);
      } else if (delta < -10) {
        setScrollCompact(false);
      }

      lastScrollYRef.current = y;
    };

    const onScroll = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateScrollState);
    };

    rafId = requestAnimationFrame(updateScrollState);
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      scroller.removeEventListener('scroll', onScroll);
    };
  }, [location.pathname]);

  const isCompact = scrollCompact && !hovered && !focusedWithin && !manualExpanded && !chatOpen;
  const scrollPct = Math.round(scrollProgress * 100);
  const ringOffset = PROGRESS_RING_C * (1 - scrollProgress);
  const ActiveIcon = activeRouteMeta.icon;

  const toggleChatbot = () => {
    window.dispatchEvent(new CustomEvent('finsight:toggle-chatbot'));
  };

  const scrollToTop = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const scroller = document.getElementById('main-scroll-viewport');
    scroller?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="liquid-glass-dock-anchor">
      <motion.nav
        layout
        transition={{ layout: { type: 'spring', stiffness: 420, damping: 34 } }}
        className={`liquid-glass-dock${isCompact ? ' liquid-glass-dock--compact' : ''}`}
        data-theme={theme}
        aria-label="Primary feature tab bar"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocusedWithin(true)}
        onBlur={e => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setFocusedWithin(false);
          }
        }}
      >
      <AnimatePresence mode="popLayout" initial={false}>
        {isCompact ? (
          <motion.div
            key="dock-name-pill"
            className="dock-name-pill"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            <button
              type="button"
              onClick={() => setManualExpanded(true)}
              className="dock-name-pill-main"
              aria-label={`${activeRouteMeta.label} active — expand tab bar`}
              title="Expand tab bar"
            >
              <span className="dock-name-pill-icon">
                <ActiveIcon size={15} strokeWidth={2.2} />
              </span>
              <span className="dock-name-pill-text">{activeRouteMeta.label}</span>
              <ChevronUp size={13} className="dock-name-pill-chevron" />
            </button>

            <span className="dock-divider" aria-hidden="true" />

            <button
              type="button"
              onClick={scrollToTop}
              className="dock-name-pill-progress"
              aria-label={`Scroll to top (${scrollPct}% read)`}
              title="Back to top"
            >
              <span className="dock-progress-ring-wrap" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" className="dock-progress-ring">
                  <circle
                    cx="12"
                    cy="12"
                    r={PROGRESS_RING_R}
                    fill="none"
                    stroke="var(--border)"
                    strokeWidth="2.2"
                  />
                  <circle
                    cx="12"
                    cy="12"
                    r={PROGRESS_RING_R}
                    fill="none"
                    stroke="var(--pop)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeDasharray={PROGRESS_RING_C}
                    strokeDashoffset={ringOffset}
                    transform="rotate(-90 12 12)"
                  />
                </svg>
                <ArrowUp size={10} strokeWidth={2.5} className="dock-progress-arrow" />
              </span>
              <span className="dock-name-pill-pct tnum">{scrollPct}%</span>
            </button>

            {/* Smooth scroll-linked hairline bar along bottom of pill */}
            <span
              className="dock-name-pill-track"
              aria-hidden="true"
              style={{ transform: `scaleX(${scrollProgress.toFixed(4)})` }}
            />
          </motion.div>
        ) : (
          <motion.div
            key="dock-expanded-tabs"
            className="dock-expanded-group"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {IMPORTANT_TABS.map(item => {
              const Icon = item.icon;
              const active = location.pathname.startsWith(item.path);
              const showAlert = item.path === '/analytics' && recurringAlertCount > 0;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`dock-item dock-tab${active ? ' active' : ''}`}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                >
                  {active && (
                    <motion.span
                      layoutId="dock-active-pill"
                      className="tap-glide-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    />
                  )}
                  <span className="dock-tab-icon-wrap">
                    <Icon size={17} strokeWidth={active ? 2.2 : 1.85} />
                    {showAlert && (
                      <span className="dock-tab-badge" aria-label={`${recurringAlertCount} recurring alerts`}>
                        {recurringAlertCount}
                      </span>
                    )}
                  </span>
                  <span className="dock-tab-label">{item.label}</span>
                  <span className="dock-tooltip">{item.label}</span>
                </Link>
              );
            })}

            <span className="dock-divider" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setData({ stealthMode: !data.stealthMode })}
              className={`dock-item${data.stealthMode ? ' active' : ''}`}
              aria-label={data.stealthMode ? 'Disable stealth balance mask' : 'Enable stealth balance mask'}
              aria-pressed={!!data.stealthMode}
            >
              {data.stealthMode ? <EyeOff size={18} /> : <Eye size={18} />}
              <span className="dock-tooltip">{data.stealthMode ? 'Unmask' : 'Stealth'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="dock-item"
              aria-label={theme === 'dark' ? 'Switch to light slate theme' : 'Switch to dark obsidian theme'}
              aria-pressed={theme === 'light'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              <span className="dock-tooltip">{theme === 'dark' ? 'Swiss Light' : 'Obsidian Dark'}</span>
            </button>

            <button
              type="button"
              onClick={toggleChatbot}
              className={`dock-item dock-item--accent${chatOpen ? ' active' : ''}`}
              aria-label={chatOpen ? 'Close FinSight AI Assistant' : 'Open FinSight AI Assistant'}
              aria-pressed={chatOpen}
            >
              <Bot size={18} />
              <span className="dock-tooltip">FinSight AI</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      </motion.nav>
    </div>
  );
}
