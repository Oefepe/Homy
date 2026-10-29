import { useEffect, useState } from 'react';

/** localStorage helpers that never throw (private windows, blocked storage). */
export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable; the app still works for this session.
  }
}


/** useState that remembers its value in this browser (view choice, filters). */
export function useStoredState<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => readJson<T>(key, initial));
  useEffect(() => writeJson(key, value), [key, value]);
  return [value, setValue];
}
