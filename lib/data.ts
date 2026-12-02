import fs from 'node:fs';
import path from 'node:path';
import type { Place, Builder, Link, Group, Plan } from './types';

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let row: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter(r => r.some(v => v !== '')).map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}
const file = (f: string) => fs.readFileSync(path.join(process.cwd(), 'data', f), 'utf8');
const num = (v: string | undefined) => (v && !Number.isNaN(Number(v)) ? Number(v) : null);
const links = (v: string): Link[] => (v || '').split(';;').map(s => s.trim()).filter(s => s.includes('|')).map(s => { const i = s.lastIndexOf('|'); return { label: s.slice(0, i).trim(), url: s.slice(i + 1).trim() }; });
const GROUP: Record<string, Group> = {
  'Selling': 'market', 'Lot listed': 'market', 'Coming soon': 'soon', 'Plat filed': 'soon', 'Site work started': 'soon', 'Sold out': 'soldout', 'Stalled': 'soldout',
};
export type Notice = { date: string; id: string; name: string; type: string; detail: string; fit: number; viewScore: number | null };
const split = (v: string | undefined) => (v || '').split(';;').map(s => s.trim()).filter(Boolean);

export type Change = { date: string; id: string; name: string; what: string; from: string; to: string; source: Link | null };
let cache: { changes: Change[]; alerts: any[]; notices: Notice[]; places: Place[]; builders: Builder[]; plans: Plan[]; generatedAt: string | null; settings: any } | null = null;

export function loadData() {
  if (cache) return cache;
  const leads = parseCsv(file('leads.csv')); const listings = parseCsv(file('listings.csv'));
  const enriched = JSON.parse(file('enriched.json')); const settings = JSON.parse(file('settings.json'));
  const E = (id: string) => enriched.places?.[id] ?? {};
  const listedSubs = new Set(listings.map(l => l['Subdivision or lead']));
  const places: Place[] = []; const builders: Builder[] = [];
  const blank = { outline: null, site: null, sale: null, fit: null, conflicts: [] as string[], nextCheck: '', myStatus: '', myNotes: '', likelyBuilder: null, nearbyBuilders: [] as { builder: string; community: string; miles: number }[], leadId: '', leadName: '', lot: '', plan: '', sqft: null, planBase: null, acres: null, water: '', sewer: '', schools: '', listingViewType: '', listingViewFeature: '' };
  for (const l of leads) {
    if (l['Stage'] === 'Builder only') { builders.push({ name: l['Name'], area: l['Area'], links: links(l['Builder website']), contact: l['Sales contact'], summary: l['Price and stage'], nextStep: l['Next step'] }); continue; }
    if (l['Kind'] === 'Lot for sale' && listedSubs.has(l['Name'].split(',')[0])) continue; // shown as its listing instead
    const e = E(l['Lead ID']); const group = GROUP[l['Stage']] ?? 'predicted';
    const low = num(l['Price low']), high = num(l['Price high']);
    places.push({
      ...blank, id: l['Lead ID'], kind: 'community', group, name: l['Name'], area: l['Area'], stage: l['Stage'], stageDate: l['Stage date'], milestone: l['Next milestone'],
      builder: l['Builder'], builderBasis: /^Not (announced|found)$/.test(l['Builder']) ? '' : 'Announced', links: links(l['Builder website']), contact: l['Sales contact'],
      summary: l['Price and stage'], viewsText: l['Views'], nextStep: l['Next step'], sources: links(l['Source']), files: l['County file and plan numbers'], owner: l['Landowner or developer'], lastChecked: l['Last checked'],
      approved: num(l['Approved units']), built: num(l['Built or permitted']), sfLeft: num(l['Single-family left']),
      price: low ?? e.price?.low ?? null, priceHigh: low ? high : e.price?.high ?? null, priceKind: low ? 'listed' : e.price ? 'projected' : null, priceCovers: 'Home and lot',
      priceModel: low ? null : e.price ?? null, timing: e.timing ?? null,
      lat: e.lat ?? null, lon: e.lon ?? null, precision: e.precision ?? 'Not located yet', locatedBy: e.locatedBy ?? '', approx: /approximate/i.test(e.precision ?? ''),
      terrain: e.terrain ?? null, parcelAcres: e.parcel?.acres ?? null,
      likelyBuilder: l['Likely builder'] ? { name: l['Likely builder'], confidence: l['Likely builder confidence'], basis: l['Likely builder basis'] } : null,
      fit: e.fit ?? null, conflicts: split(l['Conflicts']), nextCheck: l['Next check'] ?? '', outline: e.outline?.rings ?? null, site: e.site ?? null, sale: e.ownership?.saleDate ? { date: e.ownership.saleDate, price: e.ownership.salePrice ?? null } : null,
    });
  }
  const leadByName = (sub: string) => leads.find(l => l['Name'] === sub) ?? leads.find(l => l['Name'].startsWith(sub) || sub.startsWith(l['Name'].split(',')[0]));
  for (const f of listings) {
    const e = E(f['Listing ID']); const lead = leadByName(f['Subdivision or lead']);
    const lotOnly = f['Price covers'] === 'Lot only';
    places.push({
      id: f['Listing ID'], kind: lotOnly ? 'lot' : 'home', group: f['Status'] === 'Listed' || f['Status'] === 'Pending' ? 'market' : 'soldout', name: f['Address'] || f['Subdivision or lead'], area: lead?.['Area'] ?? '', stage: f['Status'], stageDate: '', milestone: '',
      builder: f['Builder'], builderBasis: f['Builder basis'], links: links(f['Plan page']), contact: lead?.['Sales contact'] ?? '', summary: '', viewsText: f['View notes'], nextStep: lead?.['Next step'] ?? '',
      sources: links(f['Sources']), files: '', owner: '', lastChecked: f['Last updated'], approved: null, built: null, sfLeft: null,
      price: num(f['Listed price']), priceHigh: null, priceKind: num(f['Listed price']) ? 'listed' : null, priceCovers: f['Price covers'], priceModel: null, timing: null,
      lat: e.lat ?? null, lon: e.lon ?? null, precision: e.precision ?? 'Not located yet', locatedBy: e.locatedBy ?? '', approx: /approximate|not pinpointed/i.test(e.precision ?? ''),
      terrain: e.terrain ?? null, parcelAcres: null, likelyBuilder: null, nearbyBuilders: [], myStatus: '', myNotes: '',
      leadId: lead && !(lead['Kind'] === 'Lot for sale') ? lead['Lead ID'] : '', leadName: f['Subdivision or lead'], lot: f['Lot or homesite'], plan: f['Plan name'], sqft: num(f['Home sq ft']), planBase: num(f['Plan base price']),
      fit: e.fit ?? null, conflicts: split(f['Conflicts']), nextCheck: f['Next check'] ?? '', outline: e.outline?.rings ?? null, site: e.site ?? null, sale: null,
      acres: num(f['Lot acres']), water: f['Water'], sewer: f['Sewer'], schools: f['Schools (elementary, middle, high)'], listingViewType: f['View type'], listingViewFeature: f['View feature'],
    });
  }
  const human = JSON.parse(file('human.json')) as Record<string, { status?: string; notes?: string }>;
  for (const p of places) { const h = human[p.id]; if (h) { p.myStatus = h.status && h.status !== 'To look into' ? h.status : ''; p.myNotes = h.notes ?? ''; } }
  // For communities with no builder named, list the builders selling at the nearest communities. Evidence only.
  const sellers = places.filter(x => x.kind === 'community' && x.group === 'market' && x.lat != null && !x.approx && x.builder && !/^Not |^Your/.test(x.builder));
  for (const p of places) {
    if (p.kind !== 'community' || p.lat == null || !/^Not /.test(p.builder) || p.group === 'market' || p.group === 'soldout') continue;
    p.nearbyBuilders = sellers.map(s => ({ builder: s.builder, community: s.name, miles: Math.round(Math.hypot((s.lat! - p.lat!) * 69, (s.lon! - p.lon!) * 53.4) * 10) / 10 })).filter(s => s.miles <= 6).sort((a, b) => a.miles - b.miles).slice(0, 3);
  }
  const plans: Plan[] = parseCsv(file('plans.csv')).map(r => ({ builder: r['Builder'], community: r['Community'], leadName: r['Lead name'], plan: r['Plan'], type: r['Home type'], beds: num(r['Beds']), baths: num(r['Baths']), garage: num(r['Garage']), sqft: num(r['Sq ft']), price: num(r['From price']), tour: r['3D tour listed'] === 'Yes', source: links(r['Source'])[0] ?? null }));
  const changes: Change[] = parseCsv(file('changelog.csv')).map(r => ({ date: r['Date'], id: r['ID'], name: r['Name'], what: r['What changed'], from: r['From'], to: r['To'], source: links(r['Source'])[0] ?? null })).reverse();
  const alerts = JSON.parse(file('alerts.json'));
  const notices: Notice[] = (JSON.parse(file('notify.json')) as Notice[]).slice().reverse();
  cache = { changes, alerts, notices, places, builders, plans, generatedAt: enriched.generatedAt ?? null, settings };
  return cache;
}

// Which sample home plans to show for a place, and why.
export function plansFor(p: Place): { title: string; note: string; plans: Plan[] }[] {
  const { places, plans } = loadData();
  const leadName = p.kind === 'community' ? p.name : (places.find(x => x.id === p.leadId)?.name ?? p.leadName);
  const own = plans.filter(pl => pl.leadName === leadName);
  if (own.length) return [{ title: `Plans offered at ${leadName}`, note: 'Published plans with starting prices. Lot premiums and options are extra.', plans: own }];
  if (p.likelyBuilder) {
    const lb = plans.filter(pl => p.likelyBuilder!.name.includes(pl.builder));
    if (lb.length) return [{ title: `Plans from the likely builders: ${p.likelyBuilder.name}`, note: `No builder is announced here. ${p.likelyBuilder.basis} These are their current plans at ${[...new Set(lb.map(s => s.community))].join(' and ')}.`, plans: lb }];
  }
  const known = p.builder && !/^Not |^Your/.test(p.builder);
  if (known) {
    const same = plans.filter(pl => p.builder.includes(pl.builder));
    if (same.length) return [{ title: `Plans ${same[0].builder} sells nearby`, note: `No plan list was found for this place. These are plans the same builder sells at ${[...new Set(same.map(s => s.community))].join(' and ')}. A builder often reuses its plans, so they are a fair guide to what could be built here.`, plans: same }];
    return [];
  }
  if (p.kind !== 'community' || p.lat == null || p.lon == null) return [];
  const withPlans = [...new Set(plans.map(pl => pl.leadName))].map(n => places.find(x => x.name === n)).filter((x): x is Place => !!x && x.lat != null && x.lon != null);
  const d = (a: Place) => Math.hypot((a.lat! - p.lat!) * 69, (a.lon! - p.lon!) * 53.4);
  return withPlans.sort((a, b) => d(a) - d(b)).slice(0, 2).map(c => ({
    title: `${c.name}, ${d(c).toFixed(1)} mi away`, note: '', plans: plans.filter(pl => pl.leadName === c.name),
  }));
}
