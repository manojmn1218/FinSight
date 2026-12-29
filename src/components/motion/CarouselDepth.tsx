import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface CarouselDepthProps<T> {
  items: T[];
  renderItem: (item: T, isActive: boolean) => React.ReactNode;
  ariaLabel?: string;
}

/**
 * Depth-weighted carousel: active center card remains razor-sharp while flanking cards
 * recede in scale and clarity.
 */
export default function CarouselDepth<T>({
  items,
  renderItem,
  ariaLabel = 'Interactive card carousel',
}: CarouselDepthProps<T>) {
  const [activeIndex, setActiveIndex] = useState(0);
  if (items.length === 0) return null;

  const prev = () => setActiveIndex(i => (i - 1 + items.length) % items.length);
  const next = () => setActiveIndex(i => (i + 1) % items.length);

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}
    >
      <div
        className="carousel-depth-track"
        style={{
          display: 'grid',
          gridTemplateColumns: items.length >= 3 ? 'minmax(0, 0.85fr) minmax(0, 1.25fr) minmax(0, 0.85fr)' : `repeat(${items.length}, minmax(0, 1fr))`,
          alignItems: 'center',
          gap: 14,
          position: 'relative',
        }}
      >
        {items.map((item, idx) => {
          const isActive = idx === activeIndex;
          const dist = Math.abs(idx - activeIndex);

          return (
            <div
              key={idx}
              onClick={() => setActiveIndex(idx)}
              role="button"
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveIndex(idx);
                }
              }}
              aria-pressed={isActive}
              style={{
                cursor: isActive ? 'default' : 'pointer',
                transform: isActive ? 'scale(1)' : `scale(${dist === 1 ? 0.91 : 0.84})`,
                filter: isActive ? 'blur(0px)' : 'blur(2.2px)',
                opacity: isActive ? 1 : 0.62,
                zIndex: isActive ? 5 : 2,
                transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), filter 0.3s ease, opacity 0.3s ease',
              }}
            >
              {renderItem(item, isActive)}
            </div>
          );
        })}
      </div>

      {items.length > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {items.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Select strategy ${idx + 1}`}
                onClick={() => setActiveIndex(idx)}
                style={{
                  width: idx === activeIndex ? 22 : 8,
                  height: 8,
                  borderRadius: 999,
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  background: idx === activeIndex ? 'var(--pop)' : 'var(--border-hover)',
                  transition: 'width 0.22s ease, background 0.22s ease',
                }}
              />
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={prev}
              className="btn-outline"
              aria-label="Previous strategy"
              style={{ padding: '6px 10px' }}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={next}
              className="btn-outline"
              aria-label="Next strategy"
              style={{ padding: '6px 10px' }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
