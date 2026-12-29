import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { TOAST_EVENT, type ToastItem } from '../../utils/toast';

/**
 * Stacked notification deck: compresses active notifications into a layered pile
 * at rest and expands smoothly on hover or keyboard focus.
 */
export default function ToastStack() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const timers = new Map<string, number>();

    const onToast = (e: Event) => {
      const item = (e as CustomEvent<ToastItem>).detail;
      if (!item) return;

      setToasts(prev => [item, ...prev].slice(0, 4));
      const timer = window.setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== item.id));
        timers.delete(item.id);
      }, 4200);
      timers.set(item.id, timer);
    };

    window.addEventListener(TOAST_EVENT, onToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast);
      timers.forEach(t => window.clearTimeout(t));
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      className="toast-stack-root"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onFocus={() => setExpanded(true)}
      onBlur={() => setExpanded(false)}
      role="region"
      aria-label="Notifications"
      style={{
        position: 'fixed',
        top: 20,
        right: 24,
        zIndex: 10050,
        width: 'min(340px, calc(100vw - 32px))',
        height: expanded ? toasts.length * 76 : 74 + (toasts.length - 1) * 8,
        transition: 'height 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast, idx) => {
          const offsetY = expanded ? idx * 74 : idx * 9;
          const scale = expanded ? 1 : Math.max(0.86, 1 - idx * 0.055);
          const opacity = expanded ? 1 : Math.max(0.55, 1 - idx * 0.2);

          const iconColor =
            toast.type === 'warning' ? 'var(--amber)' : toast.type === 'info' ? 'var(--blue)' : 'var(--green)';
          const Icon =
            toast.type === 'warning' ? AlertTriangle : toast.type === 'info' ? Info : CheckCircle2;

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -16, scale: 0.94 }}
              animate={{
                opacity,
                y: offsetY,
                scale,
              }}
              exit={{ opacity: 0, x: 40, scale: 0.92 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                zIndex: toasts.length - idx,
                transformOrigin: 'top center',
                background: 'var(--glass-floating)',
                backdropFilter: 'blur(24px) saturate(160%)',
                WebkitBackdropFilter: 'blur(24px) saturate(160%)',
                border: '1px solid var(--border-hover)',
                borderRadius: 14,
                padding: '12px 14px',
                boxShadow: 'var(--shadow-studio)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
              }}
            >
              <Icon size={18} color={iconColor} style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', lineHeight: 1.25 }}>
                  {toast.title}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--text2)',
                    marginTop: 2,
                    whiteSpace: expanded ? 'normal' : 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {toast.desc}
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text3)',
                  cursor: 'pointer',
                  padding: 4,
                  borderRadius: 6,
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={14} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
