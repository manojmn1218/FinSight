import React from 'react';
import { motion } from 'framer-motion';

interface AnimatedCheckmarkProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

/**
 * Precision completion badge: draws the outer ring closed, then traces the checkmark path.
 */
export default function AnimatedCheckmark({
  size = 56,
  color = 'var(--green)',
  strokeWidth = 3.2,
}: AnimatedCheckmarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 52 52"
      fill="none"
      aria-hidden="true"
      style={{ display: 'block', margin: '0 auto' }}
    >
      <motion.circle
        cx="26"
        cy="26"
        r="23"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        initial={{ pathLength: 0, opacity: 0.35 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      />
      <motion.path
        d="M16 26.5L22.8 33.2L36.5 19.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.24, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}
