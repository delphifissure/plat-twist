// Decision: is it still alive?
import { monthsBetween } from './text.mjs';

// A listing missing on two runs in a row goes off the market. Found again, it comes back.
export function listingAfterCheck(status, misses, found, missesBeforeOff = 2) {
  if (found) return { misses: 0, status: status === 'Off the market' ? 'Listed' : status };
  const n = (misses || 0) + 1;
  const open = status === 'Listed' || status === 'Pending';
  return { misses: n, status: open && n >= missesBeforeOff ? 'Off the market' : status };
}
// Built or permitted homes equal to approved homes means built out.
export function isBuiltOut(approved, built) {
  const a = Number(approved), b = Number(built);
  return String(approved ?? '').trim() !== '' && String(built ?? '').trim() !== '' && a > 0 && b >= a;
}
const WAITING = new Set(['Proposed', 'Rezoned or annexed', 'Preliminary plan filed', 'Preliminary plan approved', 'Approved, stage unknown', 'Plat filed', 'Site work started', 'Coming soon']);
// No new evidence for 24 months means stalled. Only places that are not selling yet can stall.
export function isStalled(stage, lastEvidence, today, months = 24) {
  return WAITING.has(stage) && !!lastEvidence && monthsBetween(lastEvidence, today) >= months;
}
