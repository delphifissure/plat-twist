// Favorites and ruled-out places. Kept in the browser only, under one localStorage key. Nothing is sent anywhere.
export const KEY = 'plat-twist-marks';
/** @typedef {'fav' | 'out'} Mark */
/** @param {string | null | undefined} text @returns {Record<string, Mark>} */
export function parseMarks(text) {
  try {
    const j = JSON.parse(text || '{}'); if (!j || typeof j !== 'object' || Array.isArray(j)) return {};
    return Object.fromEntries(Object.entries(j).filter(([, v]) => v === 'fav' || v === 'out'));
  } catch { return {}; }
}
// Pressing the same button again clears the mark. Pressing the other one switches it.
/** @param {Record<string, Mark>} marks @param {string} id @param {Mark} kind @returns {Record<string, Mark>} */
export function toggleMark(marks, id, kind) {
  const next = { ...marks };
  if (next[id] === kind) delete next[id]; else next[id] = kind;
  return next;
}
