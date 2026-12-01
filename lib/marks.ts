'use client';
import { useCallback, useSyncExternalStore } from 'react';
import { KEY, parseMarks, toggleMark } from './marks-core.mjs';

export type Mark = 'fav' | 'out';
const EVENT = 'plat-twist-marks-changed';
let cachedText: string | null = null; let cached: Record<string, Mark> = {};
const EMPTY: Record<string, Mark> = {};
function read(): Record<string, Mark> {
  let text: string | null = null; try { text = window.localStorage.getItem(KEY); } catch { /* storage is blocked */ }
  if (text !== cachedText) { cachedText = text; cached = parseMarks(text); }
  return cached;
}
function subscribe(fn: () => void) {
  window.addEventListener('storage', fn); window.addEventListener(EVENT, fn);
  return () => { window.removeEventListener('storage', fn); window.removeEventListener(EVENT, fn); };
}
// Marks are shared by every component on the page and by other tabs of the same browser.
export function useMarks() {
  const marks = useSyncExternalStore(subscribe, read, () => EMPTY);
  const toggle = useCallback((id: string, kind: Mark) => {
    try { window.localStorage.setItem(KEY, JSON.stringify(toggleMark(read(), id, kind))); } catch { /* storage is blocked */ }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return { marks, toggle };
}
