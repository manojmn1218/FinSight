import { useEffect, useState, useCallback } from 'react';
import type React from 'react';
import { pushToast } from './toast';

export type ThemeMode = 'dark' | 'light';

const THEME_CHANGE_EVENT = 'finsight:theme-change';

/**
 * Returns the active theme persisted on `<html data-theme>` or `localStorage`.
 */
export function getActiveTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'dark';
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'light' || attr === 'dark') return attr;
  return localStorage.getItem('finsight_theme') === 'light' ? 'light' : 'dark';
}

/**
 * Applies a theme mode across document root, body, localStorage, and notifies all listeners.
 */
export function applyTheme(next: ThemeMode): void {
  document.documentElement.setAttribute('data-theme', next);
  document.body.classList.toggle('light', next === 'light');
  localStorage.setItem('finsight_theme', next);
  window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_CHANGE_EVENT, { detail: next }));
}

/**
 * Toggles between Obsidian Dark and Swiss Slate Light using an origin-aware ViewTransition ink wipe.
 */
export function toggleThemeWithInkWipe(e?: React.MouseEvent<HTMLElement>): ThemeMode {
  const current = getActiveTheme();
  const next: ThemeMode = current === 'dark' ? 'light' : 'dark';

  const rect = e?.currentTarget?.getBoundingClientRect();
  const x = e?.clientX || (rect ? rect.left + rect.width / 2 : window.innerWidth / 2);
  const y = e?.clientY || (rect ? rect.top + rect.height / 2 : window.innerHeight - 40);
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  const docWithVT = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };

  if (
    typeof docWithVT.startViewTransition === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    document.documentElement.style.setProperty('--wipe-x', `${x}px`);
    document.documentElement.style.setProperty('--wipe-y', `${y}px`);
    document.documentElement.style.setProperty('--wipe-r', `${radius}px`);
    docWithVT.startViewTransition(() => applyTheme(next));
  } else {
    applyTheme(next);
  }

  pushToast(
    next === 'light' ? 'Swiss Slate Light' : 'Obsidian Dark Mode',
    `Synced workspace chrome to ${next === 'light' ? 'Light Slate' : 'Obsidian Dark'}.`,
    'info'
  );

  return next;
}

/**
 * React hook keeping any UI navigation or chrome component synchronized with the active theme.
 */
export function useThemeSync(): [ThemeMode, (e?: React.MouseEvent<HTMLElement>) => ThemeMode] {
  const [theme, setTheme] = useState<ThemeMode>(() => getActiveTheme());

  useEffect(() => {
    const handleCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<ThemeMode>).detail;
      if (detail === 'light' || detail === 'dark') {
        setTheme(detail);
      } else {
        setTheme(getActiveTheme());
      }
    };

    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === 'finsight_theme') {
        const next: ThemeMode = ev.newValue === 'light' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        document.body.classList.toggle('light', next === 'light');
        setTheme(next);
      }
    };

    const observer = new MutationObserver(() => {
      setTheme(getActiveTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    window.addEventListener(THEME_CHANGE_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);

    return () => {
      observer.disconnect();
      window.removeEventListener(THEME_CHANGE_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const toggle = useCallback((e?: React.MouseEvent<HTMLElement>) => toggleThemeWithInkWipe(e), []);

  return [theme, toggle];
}
