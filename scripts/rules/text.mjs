// Shared text helpers for the rules. No decisions here, only tidy-up of names, numbers and addresses.
export const norm = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
export const squash = s => norm(s).replace(/ /g, '');
export const isBlank = v => v == null || /^(|not (found|stated|announced|known)\.?|unknown|tbd|none)$/i.test(String(v).trim());

// "S-1167; PP276644 (expired); Pipeline FR30" gives ["S1167", "PP276644", "FR30"].
export function fileNumbers(text) {
  const parts = Array.isArray(text) ? text : String(text ?? '').replace(/\([^)]*\)/g, ' ').split(/[;,]/);
  const out = new Set();
  for (const p of parts) {
    const t = squash(String(p).replace(/\([^)]*\)/g, ' ').replace(/\bpipeline\b/i, ' '));
    if (/\d/.test(t) && /[A-Z]/.test(t) && t.length >= 3 && t.length <= 14) out.add(t);
  }
  return [...out];
}
// Frederick County tax accounts are a two-digit district and a six-digit number.
export function taxAccounts(text) {
  const parts = Array.isArray(text) ? text : String(text ?? '').split(/[;,]/);
  return [...new Set(parts.map(p => String(p).replace(/\D/g, '')).map(d => (d.length === 10 && d.startsWith('11') ? d.slice(2) : d)).filter(d => d.length === 8))];
}
const SUFFIX = { ROAD: 'RD', STREET: 'ST', LANE: 'LN', DRIVE: 'DR', COURT: 'CT', CIRCLE: 'CIR', PLACE: 'PL', AVENUE: 'AVE', PARKWAY: 'PKWY', TERRACE: 'TER', BOULEVARD: 'BLVD', HIGHWAY: 'HWY', NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W', MOUNT: 'MT', TRAIL: 'TRL' };
// Only the street line, and only when it starts with a real house number. "0 Mountain Church Rd" is not an address.
export function streetAddress(text) {
  const first = norm(String(text ?? '').split(',')[0]);
  if (!/^[1-9]\d*\s+\S/.test(first)) return '';
  return first.split(' ').map(w => SUFFIX[w] || w).join(' ');
}
const STOP = new Set(['THE', 'AT', 'OF', 'AND', 'PHASE', 'SECTION', 'PUD', 'PROPERTY', 'ANNEXATION', 'LOT', 'LOTS', 'II', 'III', 'SUBDIVISION', 'DIVISION']);
// A name and any alias in brackets. "Summervale (Summers Farm)" gives two token lists.
export function nameForms(name) {
  const s = String(name ?? ''); const forms = [s.replace(/\([^)]*\)/g, ' ')];
  for (const m of s.matchAll(/\(([^)]*)\)/g)) forms.push(m[1]);
  return forms.map(f => norm(f).split(' ').filter(w => w && !STOP.has(w) && !/^\d+$/.test(w))).filter(t => t.length);
}
export function namesSimilar(a, b) {
  for (const x of nameForms(a)) for (const y of nameForms(b)) {
    const small = x.length <= y.length ? x : y, big = new Set(x.length <= y.length ? y : x);
    if (small.every(w => big.has(w)) && small.length / big.size >= 0.5) return true;
  }
  return false;
}
export const namesEqual = (a, b) => nameForms(a).some(x => nameForms(b).some(y => x.join(' ') === y.join(' ')));
export function distMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000, r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
export const addDays = (date, days) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
export const monthsBetween = (a, b) => { const x = new Date(a + 'T00:00:00Z'), y = new Date(b + 'T00:00:00Z'); return (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth() - (y.getUTCDate() < x.getUTCDate() ? 1 : 0); };
export const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s ?? '')) && !Number.isNaN(Date.parse(s));
