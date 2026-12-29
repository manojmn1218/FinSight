import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Upload,
  BarChart3,
  Crown,
  FileSpreadsheet,
  Eye,
  EyeOff,
  Bot,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';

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
