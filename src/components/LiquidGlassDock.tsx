import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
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

/**
 * Component 1 of Navigation: Existing Floating Liquid Glass Tab Bar featuring only the
 * primary core workspace tabs, synchronized live with the active light/obsidian theme.
 */
export default function LiquidGlassDock() {
  const location = useLocation();
  const { data, setData } = useFinance();
  const [theme, toggleTheme] = useThemeSync();
  const [chatOpen, setChatOpen] = useState(false);

  const recurringAlertCount = useMemo(() => {
    const txns = data.transactions || [];
    if (txns.length === 0) return 0;
    return detectRecurringGrouped(txns).filter(g => g.isHighCost).length;
  }, [data.transactions]);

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

  const toggleChatbot = () => {
    window.dispatchEvent(new CustomEvent('finsight:toggle-chatbot'));
  };

  return (
    <nav className="liquid-glass-dock" data-theme={theme} aria-label="Primary feature tab bar">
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
    </nav>
  );
}
