import React from 'react';

interface OdometerNumberProps {
  value: string;
  className?: string;
  style?: React.CSSProperties;
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Displays formatted numeric/currency strings with vertically rolling per-digit reels.
 * Respects reduced-motion settings automatically via CSS media rules.
 */
export default function OdometerNumber({ value, className = '', style }: OdometerNumberProps) {
  const chars = value.split('');

  return (
    <span className={`odometer-root tnum ${className}`.trim()} style={style} aria-label={value}>
      {chars.map((char, i) => {
        const digitIdx = DIGITS.indexOf(char);
        if (digitIdx === -1) {
          return (
            <span key={`sep_${i}_${char}`} className="odometer-char" aria-hidden="true">
              {char}
            </span>
          );
        }

        // Right-aligned key stabilizes reel positions when number length stays constant
        const posKey = `d_${chars.length - 1 - i}`;
        return (
          <span key={posKey} className="odometer-digit-window" aria-hidden="true">
            <span
              className="odometer-digit-track"
              style={{ transform: `translate3d(0, -${digitIdx * 10}%, 0)` }}
            >
              {DIGITS.map(d => (
                <span key={d} className="odometer-digit-cell">
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
