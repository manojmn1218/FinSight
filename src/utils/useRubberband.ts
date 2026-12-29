import { useEffect, useRef } from 'react';

/**
 * Adds elastic boundary rubberband resistance at scroll extremes (`scrollTop === 0` or bottom)
 * without interfering with normal native scrolling or fixed overlays.
 */
export function useRubberbandOverscroll<
  S extends HTMLElement = HTMLElement,
  C extends HTMLElement = HTMLDivElement
>() {
  const scrollRef = useRef<S>(null);
  const contentRef = useRef<C>(null);

  useEffect(() => {
    const scroller = scrollRef.current;
    const content = contentRef.current;
    if (!scroller || !content) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let offset = 0;
    let resetTimer: number | null = null;
    let touchStartY = 0;

    const release = () => {
      offset = 0;
      content.style.transition = 'transform 0.32s cubic-bezier(0.16, 1, 0.3, 1)';
      content.style.transform = 'translate3d(0, 0, 0)';
    };

    const applyPull = (rawDelta: number) => {
      offset = Math.max(-140, Math.min(140, offset + rawDelta * 0.42));
      const damped = Math.tanh(offset / 120) * 26;
      content.style.transition = 'none';
      content.style.transform = `translate3d(0, ${damped.toFixed(1)}px, 0)`;

      if (resetTimer) window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(release, 130);
    };

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 2) return;
      const atTop = scroller.scrollTop <= 0;
      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;

      if ((atTop && e.deltaY < 0) || (atBottom && e.deltaY > 0)) {
        applyPull(-e.deltaY);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0]?.clientY ?? 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      const currentY = e.touches[0]?.clientY ?? touchStartY;
      const dy = currentY - touchStartY;
      touchStartY = currentY;

      const atTop = scroller.scrollTop <= 0;
      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;

      if ((atTop && dy > 0) || (atBottom && dy < 0)) {
        applyPull(dy);
      }
    };

    scroller.addEventListener('wheel', onWheel, { passive: true });
    scroller.addEventListener('touchstart', onTouchStart, { passive: true });
    scroller.addEventListener('touchmove', onTouchMove, { passive: true });
    scroller.addEventListener('touchend', release, { passive: true });

    return () => {
      if (resetTimer) window.clearTimeout(resetTimer);
      scroller.removeEventListener('wheel', onWheel);
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      scroller.removeEventListener('touchend', release);
    };
  }, []);

  return { scrollRef, contentRef };
}
