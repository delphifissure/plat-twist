// Decision: what would it cost to make a site ready for a house, beyond the land and the house?
// Only inputs with a source are used. A blank input is listed as not included, never guessed.
// site: { waterType, sewerType, roadFt, canopyPct, acres }. cost: the cost block of data/settings.json.
const WHEN = { 1: 'is connected now', 2: 'is in final design', 3: 'is planned within 3 years', 4: 'is planned in 4 to 6 years', 5: 'is planned in 7 to 10 years', PS: 'is planned in 11 to 20 years', NPS: 'is not planned' };
// "W-1", "S-3 Dev" and "NPS" give "1", "3" and "NPS". Nothing on the map gives "NPS".
export function serviceCategory(type) {
  const m = /\b(NPS|PS|[1-5])\b/.exec(String(type ?? '').toUpperCase().replace(/[WS]-/g, ''));
  return m ? m[1] : 'NPS';
}
// Public service counts when it exists or is due within 3 years. That is categories 1, 2 and 3 of the county Water and Sewerage Plan.
export const isPublic = type => ['1', '2', '3'].includes(serviceCategory(type));
export const serviceLine = (kind, type) => `Public ${kind} ${WHEN[serviceCategory(type)]} (category ${serviceCategory(type)}).`;

export function siteCost(site, cost) {
  const items = [], missing = [];
  const add = (label, amount, basis) => (amount == null ? missing.push(label) : items.push({ label, amount: Math.round(amount), basis }));
  const n = v => (typeof v === 'number' && v >= 0 ? v : null);
  add('County impact fee for a single-family home', n(cost.countyImpactFeeSingleFamily), 'Schools and libraries. Owed for every new home.');
  if (isPublic(site.waterType)) add('Public water connection', n(cost.publicWaterTap), serviceLine('water', site.waterType));
  else add('Well', n(cost.well), serviceLine('water', site.waterType));
  if (isPublic(site.sewerType)) add('Public sewer connection', n(cost.publicSewerTap), serviceLine('sewer', site.sewerType));
  else add('Septic system', n(cost.septic), serviceLine('sewer', site.sewerType));
  const perFt = n(cost.drivewayPerFt);
  if (site.roadFt == null) missing.push('Driveway. The distance to a road is not known.');
  else add(`Driveway, ${Math.round(site.roadFt)} ft to the nearest road`, perFt == null ? null : perFt * site.roadFt, 'Straight-line distance from the pin to the nearest road centerline.');
  const power = n(cost.powerExtensionPerFt);
  if (site.roadFt != null) add('Power line from the road', power == null ? null : power * site.roadFt, 'Assumes power runs along the nearest road.');
  const clear = n(cost.clearingPerWoodedAcre);
  if (site.canopyPct != null && site.acres != null && site.canopyPct > 0) add('Clearing trees for a one-acre house site', clear == null ? null : clear * Math.min(1, site.acres) * site.canopyPct / 100, `${Math.round(site.canopyPct)}% tree cover near the site.`);
  return { total: items.reduce((s, i) => s + i.amount, 0), items, missing, complete: missing.length === 0 };
}
