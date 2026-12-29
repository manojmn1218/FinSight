import React from 'react';
import { motion, useMotionValue, useTransform } from 'framer-motion';
import { Trash2 } from 'lucide-react';

interface SwipeableRowProps {
  children: React.ReactNode;
  onDelete: () => void;
  deleteLabel?: string;
  elevated?: boolean;
}

/**
 * Interactive ledger row supporting horizontal swipe-to-reveal action with stretching background
 * pill and animated fold-away collapse on removal.
 */
export default function SwipeableRow({
  children,
  onDelete,
  deleteLabel = 'Delete',
  elevated = false,
}: SwipeableRowProps) {
  const x = useMotionValue(0);
  const actionWidth = useTransform(x, [-120, -24, 0], [108, 44, 0]);
  const actionOpacity = useTransform(x, [-80, -18, 0], [1, 0.75, 0]);

  const handleDragEnd = (_: unknown, info: { offset: { x: number } }) => {
    if (info.offset.x < -88) {
      onDelete();
    }
  };

  return (
    <motion.div
      layout
      initial={false}
      exit={{
        opacity: 0,
        height: 0,
        scaleY: 0.85,
        marginTop: 0,
        marginBottom: 0,
        overflow: 'hidden',
      }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="tx-swipe-item"
      style={{
        position: 'relative',
        transformOrigin: 'top',
        zIndex: elevated ? 35 : 1,
      }}
    >
      {/* Revealed & stretching behind-row action */}
      <motion.button
        type="button"
        onClick={onDelete}
        aria-label={deleteLabel}
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 0,
          width: actionWidth,
          opacity: actionOpacity,
          border: 'none',
          background: 'linear-gradient(90deg, rgba(220, 38, 38, 0.85), #dc2626)',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          fontSize: 12,
          fontWeight: 700,
          cursor: 'pointer',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          zIndex: 1,
        }}
      >
        <Trash2 size={14} />
        <span>{deleteLabel}</span>
      </motion.button>

      {/* Foreground draggable plane */}
      <motion.div
        drag="x"
        dragConstraints={{ left: -108, right: 0 }}
        dragElastic={{ left: 0.14, right: 0 }}
        dragSnapToOrigin
        onDragEnd={handleDragEnd}
        style={{ x, position: 'relative', zIndex: 2, background: 'var(--surface-solid)' }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
