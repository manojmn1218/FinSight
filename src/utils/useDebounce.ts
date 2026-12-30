import { useState, useEffect } from 'react';

/**
 * Delays updating the returned value until `delayMs` has elapsed without changes,
 * preventing excessive filtering, serialization, or API lookups while typing.
 */
export function useDebounce<T>(value: T, delayMs = 220): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debouncedValue;
}
