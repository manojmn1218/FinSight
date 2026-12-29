import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

interface DirectionalTabPanelProps {
  activeKey: string;
  activeIndex: number;
  children: React.ReactNode;
}

const tabVariants = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 28 }),
  center: { opacity: 1, x: 0 },
  exit: (dir: number) => ({ opacity: 0, x: dir * -28 }),
};

/**
 * Slides incoming tab content cleanly left or right according to tab sequence order.
 */
export default function DirectionalTabPanel({
  activeKey,
  activeIndex,
  children,
}: DirectionalTabPanelProps) {
  const [tuple, setTuple] = useState<[number, number]>([activeIndex, 1]);
  if (tuple[0] !== activeIndex) {
    setTuple([activeIndex, activeIndex >= tuple[0] ? 1 : -1]);
  }
  const direction = tuple[1];

  return (
    <div style={{ position: 'relative', overflowX: 'clip' }}>
      <AnimatePresence mode="wait" custom={direction} initial={false}>
        <motion.div
          key={activeKey}
          custom={direction}
          variants={tabVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
