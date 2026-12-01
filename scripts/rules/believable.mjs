// Decision: is the new data believable?
// Hold back a price change over 25%, a pin move over 1 km, or a drop in row counts. Keep the old value.
// A held value is accepted when it is reported again on a later day, so nobody has to review it.
import { distMeters } from './text.mjs';

export function priceChange(oldValue, newValue, holdPct = 25) {
  const a = Number(oldValue), b = Number(newValue);
  if (!(a > 0) || !(b > 0)) return { ok: true, pct: null };
  const pct = Math.abs(b - a) / a * 100;
  return { ok: pct <= holdPct, pct: Math.round(pct * 10) / 10 };
}
export function pinMove(oldPin, newPin, holdMeters = 1000) {
  if (!oldPin || !newPin || oldPin.lat == null || newPin.lat == null) return { ok: true, meters: null };
  const meters = Math.round(distMeters(oldPin.lat, oldPin.lon, newPin.lat, newPin.lon));
  return { ok: meters <= holdMeters, meters };
}
export function rowCounts(before, after) {
  const dropped = Object.keys(before).filter(k => (after[k] ?? 0) < before[k]);
  return { ok: dropped.length === 0, dropped };
}
// held: { value, date, count } or undefined. Returns { accept, held }.
export function confirmHeld(held, value, date, needed = 2) {
  const same = held && Number(held.value) > 0 && Math.abs(Number(value) - Number(held.value)) / Number(held.value) <= 0.05;
  if (!same) return { accept: false, held: { value: String(value), date, count: 1 } };
  if (date <= held.date) return { accept: false, held };
  const count = held.count + 1;
  return { accept: count >= needed, held: { value: String(value), date, count } };
}
