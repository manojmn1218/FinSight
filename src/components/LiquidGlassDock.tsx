import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  Upload,
  BarChart3,
  Crown,
  FileSpreadsheet,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Bot,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { pushToast } from '../utils/toast';

const DOCK_ROUTES = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/transactions', label: 'Ledger', icon: Upload },
  { path: '/analytics', label: 'Analytics', icon: BarChart3 },
  { path: '/portfolio', label: 'Wealth', icon: Crown },
  { path: '/manual-entry', label: 'Entry', icon: FileSpreadsheet },
];

export default function LiquidGlassDock() {
  const location = useLocation();
  const { data, setData } = useFinance();
  const [chatOpen, setChatOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'
  );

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

  const triggerThemeWipe = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: 'dark' | 'light' = theme === 'dark' ? 'light' : 'dark';
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX || rect.left + rect.width / 2;
    const y = e.clientY || rect.top + rect.height / 2;
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const applyTheme = () => {
      document.documentElement.setAttribute('data-theme', next);
      document.body.classList.toggle('light', next === 'light');
      localStorage.setItem('finsight_theme', next);
      setTheme(next);
    };

    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };

    if (
      typeof docWithVT.startViewTransition === 'function' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      document.documentElement.style.setProperty('--wipe-x', `${x}px`);
      document.documentElement.style.setProperty('--wipe-y', `${y}px`);
      document.documentElement.style.setProperty('--wipe-r', `${radius}px`);
      docWithVT.startViewTransition(applyTheme);
    } else {
      applyTheme();
    }

    pushToast(
      next === 'light' ? 'Light Slate Surface' : 'Obsidian Dark Mode',
      `Workspace switched to ${next === 'light' ? 'Swiss Slate Light' : 'Obsidian Dark'}.`,
      'info'
    );
  };

  return (
    <nav className="liquid-glass-dock" aria-label="Liquid glass quick control dock">
      {DOCK_ROUTES.map(item => {
        const Icon = item.icon;
        const active = location.pathname.startsWith(item.path);
        return (
          <Link
            key={item.path}
            to={item.path}
            className={`dock-item${active ? ' active' : ''}`}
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
            <Icon size={18} strokeWidth={active ? 2.2 : 1.85} />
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
        onClick={triggerThemeWipe}
        className="dock-item"
        aria-label={theme === 'dark' ? 'Switch to light slate theme' : 'Switch to dark obsidian theme'}
        aria-pressed={theme === 'light'}
      >
        {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        <span className="dock-tooltip">{theme === 'dark' ? 'Light Ink' : 'Obsidian'}</span>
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
