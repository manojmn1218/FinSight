import React, { useEffect, useState } from 'react';

interface TextDecodeProps {
  text: string;
  durationMs?: number;
  className?: string;
  style?: React.CSSProperties;
}

const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789/%';

/**
 * Reveals headlines from randomized technical glyphs into clean final copy at 60fps.
 */
export default function TextDecode({
  text,
  durationMs = 460,
  className = '',
  style,
}: TextDecodeProps) {
  const [rendered, setRendered] = useState(text);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const lockedCount = Math.floor(progress * text.length);

      let next = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === ' ' || i < lockedCount) {
          next += ch;
        } else {
          const seed = Math.floor((now / 28 + i * 7) % GLYPHS.length);
          next += GLYPHS[seed];
        }
      }

      setRendered(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setRendered(text);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [text, durationMs]);

  return (
    <span className={className} style={style} aria-label={text}>
      <span aria-hidden="true">{rendered}</span>
    </span>
  );
}
