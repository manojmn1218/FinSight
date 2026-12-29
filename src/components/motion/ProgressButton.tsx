import React from 'react';
import { motion } from 'framer-motion';

interface ProgressButtonProps {
  loading: boolean;
  idleLabel: React.ReactNode;
  loadingLabel: string;
  progress?: number;
  type?: 'button' | 'submit' | 'reset';
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Primary action pill that morphs smoothly into a live calibrated progress bar while executing.
 */
export default function ProgressButton({
  loading,
  idleLabel,
  loadingLabel,
  progress,
  type = 'button',
  onClick,
  disabled = false,
  className = 'btn-primary',
  style,
}: ProgressButtonProps) {
  return (
    <motion.button
      layout
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={className}
      style={{
        position: 'relative',
        overflow: 'hidden',
        ...style,
      }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
    >
      {loading && (
        <motion.span
          aria-hidden="true"
          initial={{ scaleX: 0.08 }}
          animate={{ scaleX: progress !== undefined ? Math.max(0.08, Math.min(1, progress / 100)) : [0.15, 0.85, 0.96] }}
          transition={
            progress !== undefined
              ? { duration: 0.25, ease: 'easeOut' }
              : { duration: 1.6, repeat: Infinity, ease: 'easeInOut' }
          }
          style={{
            position: 'absolute',
            inset: 0,
            transformOrigin: 'left center',
            background: 'linear-gradient(90deg, rgba(255,255,255,0.18), rgba(255,255,255,0.34))',
            pointerEvents: 'none',
          }}
        />
      )}
      <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        {loading ? (
          <span>{progress !== undefined ? `${loadingLabel} ${Math.round(progress)}%` : loadingLabel}</span>
        ) : (
          idleLabel
        )}
      </span>
    </motion.button>
  );
}
