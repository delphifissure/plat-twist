// Fit score: how well a place matches what the owners are looking for. 0 to 100.
// Every part states its basis, so the site can show why a place scored the way it did.
// place: { kind: 'community' | 'home' | 'lot', stage, priceLow, priceHigh, priceKind: 'listed' | 'projected' | null, viewScore, approved, built, town }
const GONE = new Set(['Sold out', 'Stalled', 'Off the market', 'Sold']);
const SELLING = new Set(['Selling', 'Lot listed', 'Listed', 'Pending']);
const short = n => (n >= 1e6 ? '$' + (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M' : '$' + Math.round(n / 1000) + 'K');

export function fitScore(p, c) {
  if (GONE.has(p.stage)) return { score: 0, parts: {}, basis: [`${p.stage}. Nothing to buy here.`] };
  const parts = {}, basis = [];
  // Price, up to 30.
  let low = p.priceLow, high = p.priceHigh ?? p.priceLow;
  const est = p.priceKind === 'projected' ? 'estimated ' : '';
  if (low != null && p.kind === 'lot') { low += c.houseBudgetOnALot; high += c.houseBudgetOnALot; }
  const lotNote = p.kind === 'lot' ? ` This is the lot price plus ${short(c.houseBudgetOnALot)} assumed for building a house.` : '';
  if (low == null) { parts.price = 15; basis.push('Price is not known. Scored as neutral.'); }
  else if (low > c.ceilingPrice) { parts.price = 0; basis.push(`The ${est}price starts at ${short(low)}, above the ${short(c.ceilingPrice)} ceiling.${lotNote}`); }
  else if (low > c.targetPrice) { parts.price = Math.round(11 + 19 * (c.ceilingPrice - low) / (c.ceilingPrice - c.targetPrice)); basis.push(`The ${est}price starts at ${short(low)}, between the ${short(c.targetPrice)} target and the ${short(c.ceilingPrice)} ceiling.${lotNote}`); }
  else if (high < c.targetPrice * 0.75) { parts.price = 22; basis.push(`The ${est}price tops out at ${short(high)}, well under the ${short(c.targetPrice)} target.${lotNote}`); }
  else { parts.price = 30; basis.push(`The ${est}price range ${short(low)} to ${short(high)} includes homes near the ${short(c.targetPrice)} target.${lotNote}`); }
  // View, up to 45. This is the strictest part: a place with a weak view cannot score well.
  if (p.viewScore == null) { parts.view = 10; basis.push('The view is not measured yet. Scored low until it is.'); }
  else if (p.viewScore < c.minViewScore) { parts.view = Math.round(8 * p.viewScore / c.minViewScore); basis.push(`View score ${p.viewScore} is under the minimum of ${c.minViewScore}.`); }
  else { parts.view = Math.round(15 + 30 * Math.min(1, (p.viewScore - c.minViewScore) / (c.greatViewScore - c.minViewScore))); basis.push(`View score ${p.viewScore}, measured on bare ground.`); }
  // Kind of opportunity, up to 15.
  const approved = Number(p.approved) || null, built = Number(p.built) || 0;
  if (p.kind === 'lot') { parts.kind = 15; basis.push('A lot to build on.'); }
  else if (p.kind === 'home') { parts.kind = 6; basis.push('One finished or planned home. The lot and plan are already chosen.'); }
  else if (approved && approved <= c.smallSubdivisionMaxLots) { parts.kind = 15; basis.push(`A small subdivision of ${approved} lots.`); }
  else if (!SELLING.has(p.stage)) { parts.kind = 15; basis.push('Not selling yet, so the first homes and the best lots are still open.'); }
  else if (approved && built / approved < 0.25) { parts.kind = 10; basis.push(`Selling, with ${built} of ${approved} homes built or permitted. Early lots are still open.`); }
  else { parts.kind = 6; basis.push(approved ? `Selling, with ${built} of ${approved} homes built or permitted.` : 'Already selling.'); }
  // Area, up to 10.
  const areas = c.areas || [];
  if (!areas.length) { parts.area = 10; basis.push('In Frederick County. No preferred areas are set.'); }
  else if (areas.some(a => a.toLowerCase() === String(p.town ?? '').toLowerCase())) { parts.area = 10; basis.push(`${p.town} is a preferred area.`); }
  else { parts.area = 0; basis.push(`${p.town || 'This area'} is not in the preferred areas.`); }
  const score = Math.max(0, Math.min(100, Object.values(parts).reduce((s, v) => s + v, 0)));
  return { score, parts, basis };
}
