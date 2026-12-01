import type { Place } from './types';
export const money = (n: number | null | undefined) => (n == null ? '' : '$' + Math.round(n).toLocaleString('en-US'));
export const short = (n: number) => (n >= 1e6 ? '$' + (n / 1e6).toFixed(2).replace(/0$/, '') + 'M' : '$' + Math.round(n / 1000) + 'K');
export const GROUP_LABEL: Record<string, string> = { market: 'On the market', soon: 'Coming soon', predicted: 'Predicted', soldout: 'Sold out or stalled' };
export function priceLine(p: Place): string {
  if (p.price == null) return 'Price not known';
  const range = p.priceHigh && p.priceHigh !== p.price ? `${short(p.price)} to ${short(p.priceHigh)}` : p.priceKind === 'listed' && p.kind === 'community' && !p.priceHigh ? `From ${short(p.price)}` : money(p.price);
  return p.priceKind === 'projected' ? `Est. ${range}` : range;
}
export function year(d: string) { return d.slice(0, 4); }
export function windowLine(p: Place): string {
  if (!p.timing) return '';
  const a = year(p.timing.start), b = year(p.timing.end);
  return a === b ? `Est. first sales ${a}` : `Est. first sales ${a} to ${b}`;
}
export function pinLabel(p: Place): string {
  if (p.priceKind === 'projected' && (p.group === 'market' || p.group === 'soldout')) return 'Lots';
  if (p.group === 'market' || p.group === 'soldout') return p.price ? short(p.price) + (p.kind === 'community' && p.priceHigh !== p.price ? '+' : '') : p.kind === 'lot' ? 'Lot' : 'Open';
  if (p.timing) return "'" + p.timing.start.slice(2, 4) + (year(p.timing.start) !== year(p.timing.end) ? "–'" + p.timing.end.slice(2, 4) : '');
  return '?';
}
export function viewTypes(p: Place): string[] {
  const s = new Set<string>();
  (p.listingViewType || '').split(',').map(v => v.trim()).filter(Boolean).forEach(v => s.add(v[0].toUpperCase() + v.slice(1)));
  (p.terrain?.viewTypes ?? []).forEach(v => s.add(v));
  return [...s];
}
