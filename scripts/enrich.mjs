// Homecoming enrichment. Reads data/leads.csv and data/listings.csv, then:
//   1. finds a map location for every lead and listing
//   2. measures the terrain and the view at each exact location
//   3. estimates a release window and a price range for places that are not selling yet
//   4. scores how well each place fits what the owners want, and decides which queued events are worth an alert
//   node scripts/enrich.mjs --offline   redoes step 4 only, with no internet
// Writes data/enriched.json and data/enrichment-report.json.
// Needs open internet access, so it runs in GitHub Actions (see .github/workflows/enrich.yml) or on your own machine.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './lib/csv.mjs';
import { fitScore } from './rules/fit.mjs';
import { worthAlert } from './rules/alert.mjs';
import { pinMove } from './rules/believable.mjs';
import { recordPipeline } from './rules/timing.mjs';
import { siteCost } from './rules/cost.mjs';
import { splitTrees, treesAgainstView, insideParcel } from './rules/trees.mjs';
import { mailKey, careOfCompany, findEntity } from './rules/builder.mjs';
import { recordPoints, replayDem } from './lib/terrain.mjs';
import { TileDem, Mask, ringMetrics, slopeAt, viewshed, horizon, lineOfSight, localMax, distMeters, bearing, dirName, offset, M2FT } from './lib/terrain.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const settings = JSON.parse(read('data/settings.json'));
const leads = parseCsv(read('data/leads.csv'));
const listings = parseCsv(read('data/listings.csv'));
const TODAY = new Date().toISOString().slice(0, 10);
const UA = 'plat-twist/0.1 (+https://github.com/delphifissure/plat-twist)';
const REGION = { minLat: 39.15, minLon: -77.82, maxLat: 39.80, maxLon: -77.00 };
const report = { ranAt: new Date().toISOString(), steps: {}, errors: [], locations: {}, pipelineMatches: {}, heldPins: [], keptOldPins: [] };
const readJson = (f, fallback) => { try { return JSON.parse(read(f)); } catch { return fallback; } };
const previous = readJson('data/enriched.json', { places: {} }).places || {};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const round = (v, n = 0) => (v == null || Number.isNaN(v) ? null : Math.round(v * 10 ** n) / 10 ** n);

async function fetchRaw(url, { tries = 3, timeout = 45000 } = {}) {
  let last;
  for (let t = 0; t < tries; t++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(timeout) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res;
    } catch (e) { last = e; await sleep(1500 * (t + 1)); }
  }
  throw new Error(`${last} for ${url.slice(0, 160)}`);
}
async function getJson(url, opts) {
  try { const j = await (await fetchRaw(url, opts)).json(); if (j && j.error) throw new Error(JSON.stringify(j.error).slice(0, 200) + ' for ' + url.slice(0, 160)); return j; }
  catch (e) { report.errors.push(String(e.message || e)); return null; }
}
const qs = o => Object.entries(o).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');

// ---------- 1a. Frederick County Residential Development Pipeline map layer ----------
const PIPELINE_SERVICES = [
  'https://fcgis.frederickcountymd.gov/server_pub/rest/services/PlanningAndPermitting/ResidentialDevelopmentPipeline/MapServer',
  'https://fcgis.frederickcountymd.gov/server_pub/rest/services/PlanningAndPermitting/ResidentialDevelopmentPipelineLabels/MapServer',
];
function centroid(geom) {
  if (!geom) return null;
  if (typeof geom.x === 'number') return [geom.y, geom.x];
  const rings = geom.rings || geom.paths; if (!rings) return null;
  let best = null, bestA = -1;
  for (const r of rings) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f;
    }
    if (Math.abs(a) > bestA && a !== 0) { bestA = Math.abs(a); best = [cy / (3 * a), cx / (3 * a)]; }
    else if (bestA < 0) { best = [r[0][1], r[0][0]]; }
  }
  return best;
}
async function loadPipeline() {
  const feats = []; const info = [];
  for (const base of PIPELINE_SERVICES) {
    const meta = await getJson(base + '?f=json');
    if (!meta) continue;
    for (const layer of [...(meta.layers || []), ...(meta.tables || [])]) {
      if (layer.subLayerIds && layer.subLayerIds.length) continue;
      let off = 0, count = 0, fields = null;
      for (let page = 0; page < 20; page++) {
        const j = await getJson(`${base}/${layer.id}/query?` + qs({ where: '1=1', outFields: '*', returnGeometry: 'true', outSR: 4326, f: 'json', resultOffset: off, resultRecordCount: 1000 }));
        if (!j || !j.features) break;
        fields = fields || (j.fields || []).map(f => f.name);
        for (const f of j.features) {
          const c = centroid(f.geometry);
          const attrs = Object.fromEntries(Object.entries(f.attributes || {}).filter(([k, v]) => v != null && v !== '' && !/^shape|objectid|globalid/i.test(k)));
          feats.push({ layer: layer.name, attrs, lat: c ? c[0] : null, lon: c ? c[1] : null });
        }
        count += j.features.length; off += j.features.length;
        if (!j.exceededTransferLimit || !j.features.length) break;
      }
      info.push({ service: base.split('/').slice(-2)[0], layer: layer.name, id: layer.id, features: count, fields });
    }
    if (feats.length) break;
  }
  report.steps.pipeline = { features: feats.length, layers: info };
  return feats;
}
const norm = s => String(s).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
const isIdToken = t => /\d/.test(t);
function matchPipeline(lead, feats) {
  const tokens = (lead['Pipeline match'] || '').split(';').map(s => s.trim()).filter(Boolean);
  if (!tokens.length) return null;
  const town = norm(lead['Town'] || '');
  const withGeo = feats.filter(f => f.lat != null);
  const hayOf = f => Object.values(f.attrs).map(norm);
  const ids = tokens.filter(isIdToken).map(norm), names = tokens.filter(t => !isIdToken(t)).map(norm);
  const squash = s => s.replace(/ /g, '');
  let hits = withGeo.filter(f => hayOf(f).some(v => ids.some(id => squash(v) === squash(id) || squash(v) === 'MUN' + squash(id))));
  let how = 'file number';
  if (!hits.length && names.length) {
    hits = withGeo.filter(f => hayOf(f).some(v => names.some(n => (' ' + v + ' ').includes(' ' + n + ' '))));
    how = 'name';
    // A name that matches projects in several towns is ambiguous. Keep the ones in the lead's town if the layer says so.
    if (hits.length > 1 && town) { const inTown = hits.filter(f => hayOf(f).some(v => v.includes(town))); if (inTown.length) hits = inTown; }
  }
  if (!hits.length) return null;
  const lat = hits.reduce((s, f) => s + f.lat, 0) / hits.length, lon = hits.reduce((s, f) => s + f.lon, 0) / hits.length;
  const spread = Math.max(...hits.map(f => distMeters(lat, lon, f.lat, f.lon)));
  report.pipelineMatches[lead['Lead ID']] = { name: lead['Name'], how, hits: hits.length, spreadM: Math.round(spread), matched: hits.slice(0, 4).map(f => f.attrs) };
  if (spread > 3000) return null; // too scattered to be one project
  return { lat, lon, how, units: hits };
}

// ---------- 1b. Maryland parcel points (MD iMAP, Maryland Department of Planning) ----------
const PARCEL_URLS = [
  'https://mdgeodata.md.gov/imap/rest/services/PlanningCadastre/MD_PropertyData/MapServer/0/query',
  'https://geodata.md.gov/imap/rest/services/PlanningCadastre/MD_PropertyData/MapServer/0/query',
];
let parcelFields = null;
async function parcelByAccount(acct) {
  const digits = acct.replace(/\D/g, ''); if (digits.length !== 8) return null;
  for (const url of PARCEL_URLS) {
    for (const where of [`ACCTID = '11${digits}'`, `ACCTID LIKE '%${digits}' AND JURSCODE = 'FRED'`]) {
      const j = await getJson(url + '?' + qs({ where, outFields: '*', returnGeometry: 'true', outSR: 4326, f: 'json' }), { tries: 2 });
      if (j && j.features && j.features.length) {
        const f = j.features[0]; const a = f.attributes || {};
        parcelFields = parcelFields || Object.keys(a);
        const c = centroid(f.geometry); if (!c) continue;
        const d = String(a.TRADATE || ''); const mail = [a.OWNADD1, a.OWNADD2];
        // The owner's mailing address is used here to recognise companies and is never written to a file as it stands.
        return { lat: c[0], lon: c[1], acres: Number(a.ACRES) || null, address: [a.ADDRESS, a.CITY].filter(Boolean).join(', ') || null, landUse: a.DESCLU || a.LU || null,
          own: { account: acct, company: careOfCompany(mail), key: mailKey(mail, a.OWNERZIP), saleDate: /^\d{8}$/.test(d) && d > '19000101' ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : null, salePrice: Number(a.CONSIDR1) > 0 ? Number(a.CONSIDR1) : null, dataDate: a.SDATDATE || null } };
      }
    }
  }
  return null;
}

// A street address looked up in the same parcel records. This gives the parcel itself, not a spot along the road.
const STREET_TYPE = { ROAD: 'RD', STREET: 'ST', LANE: 'LN', DRIVE: 'DR', COURT: 'CT', CIRCLE: 'CIR', PLACE: 'PL', AVENUE: 'AVE', PARKWAY: 'PKWY', TERRACE: 'TER', BOULEVARD: 'BLVD', HIGHWAY: 'HWY', TRAIL: 'TRL' };
export function parcelAddressForms(q) {
  const first = norm(String(q).split(',')[0]); if (!/^[1-9]\d*\s+\S/.test(first)) return null;
  const words = first.split(' '); const exact = words.map((w, i) => (i === words.length - 1 && STREET_TYPE[w]) || w).join(' ');
  return { exact, prefix: `${words[0]} ${words[1]}` };
}
async function parcelByAddress(q) {
  const f = parcelAddressForms(q); if (!f) return null;
  for (const url of PARCEL_URLS) for (const where of [`JURSCODE = 'FRED' AND ADDRESS = '${f.exact}'`, `JURSCODE = 'FRED' AND ADDRESS LIKE '${f.prefix} %'`]) {
    const j = await getJson(url + '?' + qs({ where, outFields: 'ACCTID,ADDRESS,CITY,ACRES', returnGeometry: 'true', outSR: 4326, f: 'json' }), { tries: 2 });
    if (!j || !j.features) continue;
    if (j.features.length !== 1) continue; // none, or more than one parcel, is not a safe match
    const c = centroid(j.features[0].geometry); if (!c) continue;
    return { lat: c[0], lon: c[1], matched: j.features[0].attributes.ADDRESS };
  }
  return null;
}

// ---------- 1c. Street addresses: parcel record, then US Census geocoder, then OpenStreetMap Nominatim ----------
async function censusGeocode(q) {
  const j = await getJson('https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?' + qs({ address: q, benchmark: 'Public_AR_Current', format: 'json' }), { tries: 2 });
  const m = j && j.result && j.result.addressMatches && j.result.addressMatches[0];
  return m ? { lat: m.coordinates.y, lon: m.coordinates.x, matched: m.matchedAddress } : null;
}
let lastNom = 0;
async function nominatim(q) {
  const wait = 1200 - (Date.now() - lastNom); if (wait > 0) await sleep(wait); lastNom = Date.now();
  const j = await getJson('https://nominatim.openstreetmap.org/search?' + qs({ q, format: 'jsonv2', limit: 1, countrycodes: 'us', viewbox: `${REGION.minLon},${REGION.maxLat},${REGION.maxLon},${REGION.minLat}`, bounded: 1 }), { tries: 2 });
  const m = Array.isArray(j) && j[0];
  return m ? { lat: Number(m.lat), lon: Number(m.lon), matched: m.display_name, kind: m.addresstype || m.type } : null;
}
const inRegion = p => p && p.lat > REGION.minLat && p.lat < REGION.maxLat && p.lon > REGION.minLon && p.lon < REGION.maxLon;
async function geocode(q) {
  const hasNumber = /^\d+\s/.test(q) && !/^0\s/.test(q);
  if (hasNumber) { const p = await parcelByAddress(q); if (inRegion(p)) return { ...p, precision: 'Parcel record', via: `MD iMAP Maryland Property Data, parcel with the address ${p.matched}` }; }
  if (hasNumber) { const c = await censusGeocode(q); if (inRegion(c)) return { ...c, precision: 'Street address', via: 'US Census geocoder (position along the street, not the house site)' }; }
  const n = await nominatim(q.replace(/^0\s+/, ''));
  if (inRegion(n)) {
    const exact = hasNumber && /house|building|place|residential/.test(n.kind || '') && /^\d/.test(n.matched || '');
    return { ...n, precision: exact ? 'Street address' : 'Street (approximate)', via: 'OpenStreetMap Nominatim' };
  }
  return null;
}

// Town centres, used only when nothing better is found. Shown on the map as approximate.
const TOWNS = {
  'Frederick': [39.4143, -77.4105], 'Thurmont': [39.6237, -77.4108], 'Emmitsburg': [39.7045, -77.3269], 'Walkersville': [39.4862, -77.3519],
  'New Market': [39.3826, -77.2694], 'Myersville': [39.5051, -77.5664], 'Middletown': [39.4437, -77.5447], 'Brunswick': [39.3143, -77.6278],
  'Adamstown': [39.3110, -77.4747], 'Jefferson': [39.3620, -77.5320], 'Lake Linganore': [39.4120, -77.3100],
};

// ---------- 2. Landmarks used to name a view ----------
const LANDMARKS = [
  { name: 'Sugarloaf Mountain', group: 'Mountains', pts: [[39.2690, -77.3935]] },
  { name: 'South Mountain', group: 'Mountains', pts: [[39.3330, -77.6760], [39.4057, -77.6395], [39.4480, -77.6270], [39.4990, -77.6230], [39.5700, -77.5900], [39.6950, -77.5140]] },
  { name: 'Catoctin Mountain', group: 'Mountains', pts: [[39.3300, -77.5300], [39.4180, -77.5040], [39.4640, -77.4950], [39.5300, -77.4850], [39.5850, -77.4700], [39.6350, -77.4500]] },
  { name: 'Lake Linganore', group: 'Lake', pts: [[39.4130, -77.3050]], maxKm: 5, noSummit: true },
];

// Believable rule for pins. With the same inputs as last time, a pin does not jump over 1 km or fall back to a rougher location in one run.
// The old pin is kept. The move is accepted when the same new location comes back on three different days.
function guardPin(id, loc, key) {
  const prev = previous[id], R = settings.rules || {};
  if (!prev || prev.lat == null) return loc ? { ...loc, key } : null;
  const keep = extra => ({ lat: prev.lat, lon: prev.lon, precision: prev.precision, via: prev.locatedBy, key: prev.locKey ?? key, ...extra });
  if (!loc) { report.keptOldPins.push(`${id}: no location found this run. Kept the old pin.`); return keep(); }
  if (prev.locKey != null && prev.locKey !== key) return { ...loc, key };
  const mv = pinMove(prev, loc, R.pinMoveHoldMeters ?? 1000);
  const rougher = /approximate|not pinpointed/.test(loc.precision) && !/approximate|not pinpointed/.test(prev.precision || '');
  if (mv.ok && !rougher) return { ...loc, key };
  const p = prev.pendingMove, same = p && distMeters(p.lat, p.lon, loc.lat, loc.lon) < 100;
  const count = same ? p.count + (p.date === TODAY ? 0 : 1) : 1;
  if (count >= (R.pinMoveRunsToAccept ?? 3)) return { ...loc, key };
  report.heldPins.push(`${id}: the pin would ${rougher ? 'fall back to a rougher location' : 'move ' + mv.meters + ' m'} with no change to its inputs. Kept the old pin. Seen on ${count} of ${R.pinMoveRunsToAccept ?? 3} days.`);
  return keep({ pendingMove: { lat: round(loc.lat, 5), lon: round(loc.lon, 5), count, date: TODAY } });
}
const place = (rec, loc) => Object.assign(rec, { lat: round(loc.lat, 5), lon: round(loc.lon, 5), precision: loc.precision, locatedBy: loc.via, locKey: loc.key }, loc.pendingMove ? { pendingMove: loc.pendingMove } : {});

// Step 4. Fit score for every place, then the alert rule for events queued by scripts/apply.mjs.
function finish(out) {
  const num = v => (Number(v) > 0 ? Number(v) : null);
  const leadByName = sub => leads.find(l => l['Name'] === sub) || leads.find(l => l['Name'].startsWith(sub) || sub.startsWith(l['Name'].split(',')[0]));
  for (const lead of leads) {
    const rec = out[lead['Lead ID']]; if (!rec || lead['Stage'] === 'Builder only') continue;
    const low = num(lead['Price low']);
    // A lot row whose listing is priced as home and lot is judged as a home.
    const own = listings.find(li => li['Subdivision or lead'] === lead['Name'].split(',')[0]);
    const kind = lead['Kind'] !== 'Lot for sale' ? 'community' : own && own['Price covers'] !== 'Lot only' ? 'home' : 'lot';
    rec.fit = fitScore({ kind, stage: lead['Stage'], priceLow: low ?? rec.price?.low ?? null, priceHigh: low ? num(lead['Price high']) : rec.price?.high ?? null, priceKind: low ? 'listed' : rec.price ? 'projected' : null,
      viewScore: rec.terrain?.score ?? null, approved: lead['Approved units'], built: lead['Built or permitted'], town: lead['Town'] }, settings.criteria);
  }
  for (const li of listings) {
    const rec = out[li['Listing ID']]; if (!rec) continue; const lead = leadByName(li['Subdivision or lead']);
    rec.fit = fitScore({ kind: li['Price covers'] === 'Lot only' ? 'lot' : 'home', stage: li['Status'], priceLow: num(li['Listed price']), priceHigh: null, priceKind: num(li['Listed price']) ? 'listed' : null, viewScore: rec.terrain?.score ?? null, town: lead?.['Town'] ?? '' }, settings.criteria);
  }
  const events = readJson('data/events.json', []); const notify = readJson('data/notify.json', []);
  for (const e of events) {
    const rec = out[e.id] || {}; const verdict = worthAlert(e, { fit: rec.fit?.score ?? null, viewScore: rec.terrain?.score ?? null }, settings.alerts);
    if (verdict.alert) notify.push({ date: e.date, id: e.id, name: rec.name || e.id, type: e.type, detail: e.detail, fit: rec.fit.score, viewScore: rec.terrain?.score ?? null });
  }
  report.steps.alerts = { eventsRead: events.length, alertsNow: notify.length };
  fs.writeFileSync(path.join(ROOT, 'data/notify.json'), JSON.stringify(notify.slice(-100), null, 1) + '\n');
  fs.writeFileSync(path.join(ROOT, 'data/events.json'), '[]\n');
}

// ---------- Sharper ground and tree cover near the site ----------
// Maryland 1 m LiDAR bare-earth elevation, and the statewide 30 m tree canopy cover layer (NASA CMS and UMD, 2011 to 2013). Both from MD iMAP.
const LIDAR = ['https://mdgeodata.md.gov/lidar/rest/services/Frederick/MD_frederick_dem_m/ImageServer', 'https://mdgeodata.md.gov/lidar/rest/services/Statewide/MD_statewide_dem_m/ImageServer'];
const CANOPY = 'https://mdgeodata.md.gov/imap/rest/services/Biota/MD_CanopyCover/ImageServer';
async function samplePoints(base, points) {
  const body = new URLSearchParams({ geometry: JSON.stringify({ points: points.map(p => [p[1], p[0]]), spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryMultipoint', returnFirstValueOnly: 'true', interpolation: 'RSP_BilinearInterpolation', f: 'json' });
  for (let t = 0; t < 2; t++) {
    try {
      const res = await fetch(base + '/getSamples', { method: 'POST', body, headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(45000) });
      const j = await res.json(); if (!res.ok || !j.samples) throw new Error('HTTP ' + res.status + ' ' + JSON.stringify(j.error || '').slice(0, 120));
      const out = new Array(points.length).fill(NaN); for (const s of j.samples) out[s.locationId] = Number(s.value);
      return out;
    } catch (e) { if (t === 1) report.errors.push(`${e.message || e} for ${base.slice(0, 120)}`); else await sleep(1500); }
  }
  return null;
}
let fineOff = 0; // stop asking after repeated failures, so a server outage does not slow the whole run
async function fineGround(lat, lon, V) {
  if (fineOff >= 3) return {};
  const measure = d => { const ring = ringMetrics(d, lat, lon, V.ringMeters, V.steepSlopePct); return { ring, sl: slopeAt(d, lat, lon) }; };
  const points = recordPoints(measure); const out = {};
  for (const base of LIDAR) {
    const v = await samplePoints(base, points); if (!v) { fineOff++; break; }
    if (v.some(Number.isNaN)) continue; // outside this layer
    Object.assign(out, measure(replayDem(points, v))); fineOff = 0; break;
  }
  const c = await samplePoints(CANOPY, points);
  if (c && !c.every(Number.isNaN)) {
    const cover = replayDem(points, c); const ok = c.filter(x => !Number.isNaN(x));
    out.canopyPct = ok.reduce((s, x) => s + x, 0) / ok.length;
    out.canopyLine = az => { const line = []; for (let d = 30; d <= V.ringMeters; d += 30) { const [la, lo] = offset(lat, lon, az, d); line.push({ lat: la, lon: lo, cover: cover.sample(la, lo) }); } return line; };
    out.canopyOn = rings => { const on = points.map((p, i) => (insideParcel(p[0], p[1], rings) ? c[i] : NaN)).filter(x => !Number.isNaN(x)); return on.length ? on.reduce((s, x) => s + x, 0) / on.length : null; };
  }
  return out;
}

// The outline of the parcel the pin sits on, from the Frederick County parcel layer. Used to tell the owner's trees from the neighbours'.
async function parcelOutline(lat, lon) {
  const j = await getJson(`${FC}/Basemap/Parcels/MapServer/0/query?` + atPoint(lat, lon, { outFields: 'TAX_ACCT,GIS_ACRES', returnGeometry: 'true', outSR: 4326, geometryPrecision: 5, maxAllowableOffset: 0.00003 }), { tries: 2 });
  const f = j?.features?.[0]; if (!f?.geometry?.rings) return null;
  return { rings: f.geometry.rings, acres: Number(f.attributes.GIS_ACRES) || null };
}

// ---------- Site facts from Frederick County GIS: water and sewer category, and distance to the nearest road ----------
const FC = 'https://fcgis.frederickcountymd.gov/server_pub/rest/services';
const atPoint = (lat, lon, extra = {}) => qs({ geometry: `${lon},${lat}`, geometryType: 'esriGeometryPoint', inSR: 4326, spatialRel: 'esriSpatialRelIntersects', outFields: '*', f: 'json', ...extra });
async function serviceType(lat, lon, layers) {
  for (const id of layers) {
    const j = await getJson(`${FC}/PlanningAndPermitting/WaterSewerServiceAreas/MapServer/${id}/query?` + atPoint(lat, lon, { returnGeometry: 'false' }), { tries: 2 });
    if (!j) return undefined; // the server did not answer, which is different from no service area
    const a = j.features?.[0]?.attributes; const k = a && Object.keys(a).find(x => /^[WS]P_?Type$|service.?type/i.test(x));
    if (k && a[k]) return String(a[k]);
  }
  return null;
}
function distToPath(lat, lon, path) {
  const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 111320; let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const ax = (path[i - 1][0] - lon) * kx, ay = (path[i - 1][1] - lat) * ky, bx = (path[i][0] - lon) * kx, by = (path[i][1] - lat) * ky;
    const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, dx || dy ? -(ax * dx + ay * dy) / (dx * dx + dy * dy) : 0));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}
async function nearestRoadFt(lat, lon) {
  for (const meters of [150, 1500]) {
    const j = await getJson(`${FC}/Basemap/Centerlines/MapServer/0/query?` + atPoint(lat, lon, { distance: meters, units: 'esriSRUnit_Meter', outFields: 'OBJECTID', returnGeometry: 'true', outSR: 4326 }), { tries: 2 });
    if (!j) return null;
    const d = Math.min(...(j.features || []).flatMap(f => (f.geometry?.paths || []).map(p => distToPath(lat, lon, p))));
    if (Number.isFinite(d)) return Math.round(d * M2FT);
  }
  return null;
}

function monthsAdd(dateStr, months) { const d = new Date(dateStr + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + months); return d.toISOString().slice(0, 10); }

async function main() {
  const out = {};
  // ----- locations for leads -----
  const feats = await loadPipeline();
  // Watch the county pipeline layer for new projects and changed unit counts. The daily update reads data/alerts.json and clears it.
  try {
    const before = JSON.parse(read('data/pipeline-features.json')); const alerts = JSON.parse(read('data/alerts.json'));
    const key = f => f.attrs.SUBDIVID || f.attrs.Subdivision; const old = new Map(before.map(f => [key(f), f]));
    const day = new Date().toISOString().slice(0, 10);
    if (feats.length && before.length) {
      for (const f of feats) {
        const o = old.get(key(f)); const name = String(f.attrs.Subdivision || '').trim();
        if (!o) alerts.push({ date: day, kind: 'New project on the county pipeline map', name, id: f.attrs.SUBDIVID || '', detail: `${f.attrs.A_ApprovedUnits ?? '?'} approved units, ${f.attrs.Planning_Region || ''}`, lat: f.lat, lon: f.lon });
        else for (const [field, label] of [['A_ApprovedUnits', 'Approved units'], ['B_RecordedLots', 'Recorded lots'], ['C_DevelopedOrPermittedUnits', 'Built or permitted units']])
          if (o.attrs[field] !== f.attrs[field]) alerts.push({ date: day, kind: `${label} changed on the county pipeline map`, name, id: f.attrs.SUBDIVID || '', detail: `${o.attrs[field] ?? 'blank'} to ${f.attrs[field] ?? 'blank'}` });
      }
      const now = new Set(feats.map(key));
      for (const f of before) if (!now.has(key(f))) alerts.push({ date: day, kind: 'Project removed from the county pipeline map', name: String(f.attrs.Subdivision || '').trim(), id: f.attrs.SUBDIVID || '', detail: 'Often means it is built out.' });
      fs.writeFileSync(path.join(ROOT, 'data/alerts.json'), JSON.stringify(alerts, null, 1) + '\n');
    }
  } catch (e) { report.errors.push('pipeline watch: ' + e.message); }
  if (feats.length) fs.writeFileSync(path.join(ROOT, 'data/pipeline-history.json'), JSON.stringify(recordPipeline(readJson('data/pipeline-history.json', {}), feats, TODAY), null, 1) + '\n');
  if (feats.length) fs.writeFileSync(path.join(ROOT, 'data/pipeline-features.json'), JSON.stringify(feats.map(f => ({ ...f, lat: round(f.lat, 5), lon: round(f.lon, 5) })), null, 1));
  const townCount = {}; const owners = [];
  for (const lead of leads) {
    const id = lead['Lead ID']; const rec = { id, name: lead['Name'] }; out[id] = rec;
    if (lead['Stage'] === 'Builder only') { rec.precision = 'No location (builder)'; continue; }
    let loc = null;
    if (lead['Latitude'] && lead['Longitude']) loc = { lat: Number(lead['Latitude']), lon: Number(lead['Longitude']), precision: 'Set by hand', via: 'leads.csv' };
    if (!loc) { const m = matchPipeline(lead, feats); if (m) loc = { lat: m.lat, lon: m.lon, precision: 'County pipeline map', via: 'Frederick County Residential Development Pipeline map layer, matched by ' + m.how }; }
    for (const acct of (lead['Tax account IDs'] || '').split(/[;,]/).map(s => s.trim()).filter(Boolean).slice(0, 5)) {
      const p = await parcelByAccount(acct);
      if (p) { owners.push({ id, ...p.own }); if (rec.parcel) continue; rec.parcel = { acres: p.acres, address: p.address, landUse: p.landUse }; if (!loc) loc = { lat: p.lat, lon: p.lon, precision: 'Parcel record', via: 'MD iMAP Maryland Property Data, tax account ' + acct }; }
    }
    if (!loc && lead['Location query']) { const g = await geocode(lead['Location query']); if (g) loc = { lat: g.lat, lon: g.lon, precision: g.precision, via: `${g.via}: ${lead['Location query']}` }; }
    if (!loc && TOWNS[lead['Town']]) {
      const n = (townCount[lead['Town']] = (townCount[lead['Town']] || 0) + 1);
      const [la, lo] = offset(...TOWNS[lead['Town']], (n * 67) % 360, 500 + 150 * n); // spread so pins do not stack
      loc = { lat: la, lon: lo, precision: 'Town center (approximate)', via: `Exact site not found. Placed near the center of ${lead['Town']}.` };
    }
    loc = guardPin(id, loc, ['Latitude', 'Longitude', 'Pipeline match', 'Tax account IDs', 'Location query', 'Town'].map(c => lead[c]).join('|'));
    if (loc) place(rec, loc);
    else rec.precision = 'Not located';
    report.locations[id] = `${lead['Name']}: ${rec.precision}${loc ? ' via ' + loc.via : ''}`;
  }
  // ----- ownership, from the same MD iMAP parcel records -----
  // A company is recognised from data/builder-entities.csv or from a "care of" line. Then every tracked parcel with the same mailing address gets the same owner.
  const entities = parseCsv(read('data/builder-entities.csv'));
  const learned = owners.filter(o => o.company && o.key).map(o => ({ Entity: findEntity(o, entities).entity, Role: findEntity(o, entities).role, Builder: findEntity(o, entities).builder, 'Name match': '', 'Mailing address key': o.key }));
  for (const o of owners) {
    const rec = out[o.id]; const sale = { saleDate: o.saleDate, salePrice: o.salePrice, account: o.account, dataDate: o.dataDate };
    const e = findEntity(o, [...entities, ...learned]);
    const newer = !rec.ownership || (o.saleDate || '') > (rec.ownership.saleDate || '');
    if (e && (newer || !rec.ownership.entity)) rec.ownership = { ...sale, ...e };
    else if (!rec.ownership) rec.ownership = sale;
  }
  report.steps.ownership = { parcelsRead: owners.length, withCompany: Object.values(out).filter(r => r.ownership?.entity).map(r => `${r.name}: ${r.ownership.entity}`) };

  // ----- locations for listings -----
  const leadByName = Object.fromEntries(leads.map(l => [l['Name'], l]));
  const findLead = sub => leadByName[sub] || leads.find(l => l['Name'].startsWith(sub) || sub.startsWith(l['Name'].split(',')[0]));
  for (const li of listings) {
    const id = li['Listing ID']; const rec = { id, name: li['Address'] || li['Subdivision or lead'] }; out[id] = rec;
    const lead = findLead(li['Subdivision or lead']); if (lead) rec.leadId = lead['Lead ID'];
    let loc = null;
    if (li['Latitude'] && li['Longitude']) loc = { lat: Number(li['Latitude']), lon: Number(li['Longitude']), precision: 'Set by hand', via: 'listings.csv' };
    if (!loc && li['Address']) { const g = await geocode(li['Address']); if (g) loc = { lat: g.lat, lon: g.lon, precision: g.precision, via: `${g.via}: ${li['Address']}` }; }
    if (!loc && lead && out[lead['Lead ID']].lat != null) {
      const L = out[lead['Lead ID']];
      const [la, lo] = offset(L.lat, L.lon, (Number(id.slice(-3)) * 97) % 360, 120);
      loc = { lat: la, lon: lo, precision: L.precision.includes('approximate') ? L.precision : 'Community location (lot not pinpointed)', via: 'Placed at its community: ' + lead['Name'] };
    }
    loc = guardPin(id, loc, ['Latitude', 'Longitude', 'Address', 'Subdivision or lead'].map(c => li[c]).join('|'));
    if (loc) place(rec, loc);
    else rec.precision = 'Not located';
    report.locations[id] = `${rec.name}: ${rec.precision}${loc ? ' via ' + loc.via : ''}`;
  }
  report.steps.parcelFields = parcelFields;

  // ----- terrain -----
  const { PNG } = await import('pngjs');
  const dem = new TileDem(12, buf => PNG.sync.read(buf), async url => Buffer.from(await (await fetchRaw(url)).arrayBuffer()));
  report.steps.terrainTiles = await dem.preload(REGION.minLat, REGION.minLon, REGION.maxLat, REGION.maxLon);
  const haveDem = dem.loaded > 0;

  // ----- protected land (MD iMAP Maryland Protected Lands) -----
  const mask = new Mask(REGION.minLat, REGION.minLon, REGION.maxLat, REGION.maxLon);
  const protLayers = [];
  for (const base of ['https://mdgeodata.md.gov/imap/rest/services/Environment/MD_ProtectedLands/FeatureServer', 'https://geodata.md.gov/imap/rest/services/Environment/MD_ProtectedLands/FeatureServer']) {
    const meta = await getJson(base + '?f=json'); if (!meta || !meta.layers) continue;
    for (const layer of meta.layers) {
      let off = 0, n = 0;
      for (let page = 0; page < 30; page++) {
        const j = await getJson(`${base}/${layer.id}/query?` + qs({ where: '1=1', geometry: `${REGION.minLon},${REGION.minLat},${REGION.maxLon},${REGION.maxLat}`, geometryType: 'esriGeometryEnvelope', inSR: 4326, spatialRel: 'esriSpatialRelIntersects', outFields: 'OBJECTID', returnGeometry: 'true', outSR: 4326, geometryPrecision: 5, f: 'json', resultOffset: off, resultRecordCount: 1000 }), { timeout: 90000 });
        if (!j || !j.features) break;
        for (const f of j.features) if (f.geometry && f.geometry.rings) mask.fill(f.geometry.rings);
        n += j.features.length; off += j.features.length;
        if (!j.exceededTransferLimit || !j.features.length) break;
      }
      protLayers.push({ layer: layer.name, polygons: n });
    }
    if (mask.polygons) break;
  }
  const haveMask = mask.polygons > 0;
  report.steps.protectedLands = { polygons: mask.polygons, layers: protLayers, shareOfRegion: round(mask.data.reduce((s, v) => s + v, 0) / mask.data.length, 3) };

  const V = settings.view, S = settings.score;
  const exact = r => r.lat != null && !/approximate/.test(r.precision);
  const landmarks = haveDem ? LANDMARKS.map(l => ({ ...l, pts: l.pts.map(p => (l.noSummit ? { lat: p[0], lon: p[1] } : localMax(dem, p[0], p[1]))) })) : [];
  const futureStages = new Set(['Proposed', 'Rezoned or annexed', 'Preliminary plan filed', 'Preliminary plan approved', 'Approved, stage unknown', 'Plat filed', 'Site work started', 'Coming soon', 'Selling']);
  const bigProjects = leads.filter(l => futureStages.has(l['Stage']) && Number(l['Approved units'] || 0) - Number(l['Built or permitted'] || 0) >= 10 && exact(out[l['Lead ID']]));

  for (const rec of Object.values(out)) {
    if (!haveDem || !exact(rec)) continue;
    const { lat, lon } = rec;
    let ring = ringMetrics(dem, lat, lon, V.ringMeters, V.steepSlopePct);
    if (Number.isNaN(ring.siteM)) continue;
    let sl = slopeAt(dem, lat, lon);
    const fine = await fineGround(lat, lon, V);
    if (fine.ring) { ring = fine.ring; sl = fine.sl; }
    let visProt = 0, visAll = 0;
    const vs = viewshed(dem, lat, lon, V.eyeHeightMeters, V.viewshedRadiusKm * 1000, (la, lo, d) => { visAll += d; if (haveMask && mask.has(la, lo)) visProt += d; });
    const seen = [];
    for (const lm of landmarks) {
      let best = null;
      for (const p of lm.pts) {
        const d = distMeters(lat, lon, p.lat, p.lon);
        if (d > (lm.maxKm || V.landmarkMaxKm) * 1000 || d < 200) continue;
        if (lineOfSight(dem, lat, lon, V.eyeHeightMeters, p.lat, p.lon, 0) && (!best || d < best.d)) best = { d, az: bearing(lat, lon, p.lat, p.lon) };
      }
      if (best) seen.push({ name: lm.name, group: lm.group, distMi: round(best.d / 1609.34, 1), dir: dirName(best.az), az: Math.round(best.az) });
    }
    const pipelineInView = bigProjects.filter(l => {
      const o = out[l['Lead ID']]; if (o.id === rec.id || o.id === rec.leadId) return false;
      const d = distMeters(lat, lon, o.lat, o.lon);
      return d > 250 && d <= V.pipelineInViewRadiusKm * 1000 && lineOfSight(dem, lat, lon, V.eyeHeightMeters, o.lat, o.lon, 9);
    }).map(l => l['Name']);
    const openPct = vs.openShare * 100;
    const viewAz = vs.sectorShare.indexOf(Math.max(...vs.sectorShare)) * 22.5;
    const outline = fine.canopyLine ? await parcelOutline(lat, lon) : null;
    const trees = fine.canopyLine ? splitTrees(fine.canopyLine(viewAz), outline?.rings) : null;
    const canopyViewPct = trees ? trees.todayPct : null, treesBlocking = treesAgainstView(trees);
    if (outline) rec.outline = { rings: outline.rings, acres: outline.acres };
    const types = [];
    if (seen.some(s => s.group === 'Mountains' && s.distMi <= V.mountainViewMaxMi)) types.push('Mountains');
    if (seen.some(s => s.group === 'Lake')) types.push('Lake');
    if (openPct >= V.longViewOpenPct && ring.heightAboveM > 3) types.push('Long valley view');
    if (!types.length) types.push(openPct < V.enclosedOpenPct ? 'Enclosed' : 'Rolling hills');
    if (treesBlocking != null && treesBlocking >= V.woodedCanopyPct) types.push('Wooded');
    else if (canopyViewPct != null && canopyViewPct >= V.woodedCanopyPct) types.push('Wooded lot');
    const protShare = haveMask && visAll ? visProt / visAll : null;
    const parts = {
      base: S.base,
      dropOff: round(S.dropOff * Math.min(1, ring.dropM / V.dropThresholdMeters), 1),
      downslopeGrade: round(S.downslopeGrade * Math.min(1, ring.gradePct / V.steepSlopePct), 1),
      protectedInView: protShare == null ? null : round(S.protectedInView * protShare, 1),
      steepForeground: round(S.unbuildableForeground * ring.steepShare, 1),
      pipelineInView: S.perPipelineProjectInView * Math.min(S.maxPipelineProjectsCounted, pipelineInView.length),
      treeCover: treesBlocking == null ? null : round(S.treesTowardView * treesBlocking / 100, 1),
    };
    const score = Math.max(0, Math.min(100, Math.round(Object.values(parts).reduce((s, v) => s + (v || 0), 0))));
    rec.terrain = {
      elevFt: round(ring.siteM * M2FT), heightAboveFt: round(ring.heightAboveM * M2FT), slopePct: round(sl.slopePct, 1), faces: dirName(sl.faces),
      dropFt: round(ring.dropM * M2FT), dropDir: dirName(ring.dropAz), gradePct: round(ring.gradePct, 1), steepPct: round(ring.steepShare * 100),
      openPct: round(openPct, 1), sectors: vs.sectorShare.map(v => round(v, 3)), sectorFarMi: vs.sectorFarM.map(v => round(v / 1609.34, 1)),
      protectedPct: protShare == null ? null : round(protShare * 100), landmarks: seen, viewTypes: types, pipelineInView,
      score, scoreParts: parts,
      groundSource: fine.ring ? 'Maryland 1 m LiDAR' : '30 m terrain tiles', canopyPct: fine.canopyPct == null ? null : round(fine.canopyPct), canopyViewPct: canopyViewPct == null ? null : round(canopyViewPct),
      canopyViewClearedPct: trees?.clearedPct == null ? null : round(trees.clearedPct), viewOnParcelPct: trees?.onParcelPct == null ? null : round(trees.onParcelPct), canopyOnParcelPct: outline && fine.canopyOn ? (v => (v == null ? null : round(v)))(fine.canopyOn(outline.rings)) : null,
      elevM: round(ring.siteM, 1), viewAz, dropAz: ring.dropAz,
      horizon: horizon(dem, lat, lon, V.eyeHeightMeters),
    };
  }

  // ----- site facts and site development cost -----
  let siteDown = 0;
  for (const rec of Object.values(out)) {
    if (!exact(rec) || siteDown >= 3) continue;
    const waterType = await serviceType(rec.lat, rec.lon, [0, 1]), sewerType = await serviceType(rec.lat, rec.lon, [2, 3]);
    if (waterType === undefined || sewerType === undefined) { siteDown++; if (previous[rec.id]?.site) rec.site = previous[rec.id].site; continue; }
    const roadFt = await nearestRoadFt(rec.lat, rec.lon);
    rec.site = { waterType, sewerType, roadFt, cost: siteCost({ waterType, sewerType, roadFt, canopyPct: rec.terrain?.canopyOnParcelPct ?? rec.terrain?.canopyPct ?? null, acres: rec.outline?.acres ?? rec.parcel?.acres ?? null }, settings.cost) };
  }
  report.steps.site = { withSiteFacts: Object.values(out).filter(r => r.site).length };

  // ----- release window (leads that are not selling yet) -----
  for (const lead of leads) {
    const lag = settings.timing.monthsToFirstSales[lead['Stage']]; if (!lag) continue;
    const anchor = lead['Stage date'] || lead['Last checked'] || TODAY;
    let start = monthsAdd(anchor, lag[0]), end = monthsAdd(anchor, lag[1]);
    const overdue = end < TODAY; if (start < TODAY) start = TODAY; if (end < TODAY) end = monthsAdd(TODAY, 6);
    out[lead['Lead ID']].timing = {
      start, end, overdue,
      basis: `Stage "${lead['Stage']}" ${lead['Stage date'] ? 'dated ' + lead['Stage date'] : 'with no stage date, so counted from ' + anchor}. Rule of thumb: ${lag[0]} to ${lag[1]} months from this stage to first sales.` + (overdue ? ' That window has already passed, so it may be close or stalled.' : ''),
    };
  }

  // ----- price range from the nearest priced new-home communities -----
  const comps = leads.filter(l => Number(l['Price low']) > 0 && exact(out[l['Lead ID']]) && l['Kind'] !== 'Lot for sale')
    .map(l => ({ name: l['Name'], low: Number(l['Price low']), high: Number(l['Price high']) || Number(l['Price low']), o: out[l['Lead ID']] }));
  for (const lead of leads) {
    const rec = out[lead['Lead ID']];
    if (Number(lead['Price low']) > 0 || rec.lat == null || lead['Stage'] === 'Builder only' || lead['Kind'] === 'Lot for sale') continue;
    const near = comps.map(c => ({ ...c, km: distMeters(rec.lat, rec.lon, c.o.lat, c.o.lon) / 1000 })).filter(c => c.km <= settings.price.compsMaxKm).sort((a, b) => a.km - b.km).slice(0, settings.price.compsToUse);
    if (!near.length) continue;
    rec.price = {
      low: Math.min(...near.map(c => c.low)), high: Math.max(...near.map(c => c.high)),
      comps: near.map(c => ({ name: c.name, low: c.low, high: c.high, miles: round(c.km / 1.609, 1) })),
      basis: `Range of today's new single-family prices at the ${near.length} nearest priced communities${/approximate/.test(rec.precision) ? ' (distance measured from an approximate location)' : ''}. Not adjusted for lot size, home size or future price changes.`,
    };
  }

  // Check that the browser-side tile servers the 3D view depends on answer and allow cross-site loading.
  report.steps.tileServers = {};
  for (const [name, url] of Object.entries({
    usgsImagery: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/14/6232/4661',
    awsTerrain: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/4661/6232.png',
    openStreetMap: 'https://tile.openstreetmap.org/14/4661/6232.png',
    openTopoMap: 'https://a.tile.opentopomap.org/14/4661/6232.png',
    mdSixInchImageServer: 'https://mdgeodata.md.gov/imagery/rest/services/SixInch/SixInchImagery/ImageServer/exportImage?bbox=-8617500,4781000,-8617000,4781500&bboxSR=3857&imageSR=3857&size=512,512&format=jpg&f=image',
    mdSixInchMapServer: 'https://mdgeodata.md.gov/imagery/rest/services/SixInch/SixInchImagery/MapServer/export?bbox=-8617500,4781000,-8617000,4781500&bboxSR=3857&imageSR=3857&size=512,512&format=jpg&f=image',
  })) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Origin: 'https://homecomings.vercel.app', Referer: 'https://homecomings.vercel.app/' }, signal: AbortSignal.timeout(30000) });
      report.steps.tileServers[name] = { status: res.status, type: res.headers.get('content-type'), allowOrigin: res.headers.get('access-control-allow-origin'), bytes: (await res.arrayBuffer()).byteLength };
    } catch (e) { report.steps.tileServers[name] = { error: String(e) }; }
  }

  // List Maryland's public imagery and LiDAR services, to see what sharper free data the 3D view could use.
  report.steps.mdServices = {};
  for (const base of ['https://geodata.md.gov/imagery/rest/services', 'https://mdgeodata.md.gov/imagery/rest/services', 'https://lidar.geodata.md.gov/imap/rest/services', 'https://mdgeodata.md.gov/lidar/rest/services', 'https://lidar.geodata.md.gov/arcgis/rest/services']) {
    const root = await getJson(base + '?f=json', { tries: 1, timeout: 20000 });
    if (!root) { report.steps.mdServices[base] = 'no answer'; continue; }
    const entry = { folders: root.folders, services: (root.services || []).map(s => s.name + ' ' + s.type) };
    for (const f of (root.folders || []).filter(f => /six|frederick|statewide|naip|dsm|surface/i.test(f))) {
      const sub = await getJson(`${base}/${f}?f=json`, { tries: 1, timeout: 20000 });
      entry[f] = sub ? (sub.services || []).map(s => s.name + ' ' + s.type) : 'no answer';
    }
    report.steps.mdServices[base] = entry;
  }

  finish(out);
  const recs = Object.values(out);
  report.summary = {
    leads: leads.length, listings: listings.length,
    located: recs.filter(r => r.lat != null).length,
    exact: recs.filter(exact).length,
    approximate: recs.filter(r => r.lat != null && !exact(r)).length,
    notLocated: recs.filter(r => r.lat == null).map(r => r.name),
    withTerrain: recs.filter(r => r.terrain).length, withLidar: recs.filter(r => r.terrain?.groundSource === 'Maryland 1 m LiDAR').length, withCanopy: recs.filter(r => r.terrain?.canopyViewPct != null).length, withTiming: recs.filter(r => r.timing).length, withPrice: recs.filter(r => r.price).length, withFit: recs.filter(r => r.fit).length,
    byPrecision: recs.reduce((m, r) => ((m[r.precision] = (m[r.precision] || 0) + 1), m), {}),
  };
  report.errors = report.errors.slice(0, 60);
  fs.writeFileSync(path.join(ROOT, 'data/enriched.json'), JSON.stringify({ generatedAt: report.ranAt, elevationSource: 'AWS Terrain Tiles (Mapzen terrarium, zoom 12, about 30 m per pixel, from USGS 3DEP)', protectedLandSource: haveMask ? 'MD iMAP Maryland Protected Lands' : null, places: out }, null, 1));
  fs.writeFileSync(path.join(ROOT, 'data/enrichment-report.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report.summary, null, 1));
  console.log('errors:', report.errors.length);
}

if (process.argv.includes('--selftest')) {
  // Checks the terrain maths on a made-up hill, with no internet.
  const hill = { sample: (lat, lon) => 100 + 80 * Math.exp(-((distMeters(lat, lon, 39.4, -77.4) / 400) ** 2)) + (lon > -77.38 ? 60 : 0) };
  const top = ringMetrics(hill, 39.4, -77.4, 300, 25), topV = viewshed(hill, 39.4, -77.4, 5, 10000);
  const [bl, bo] = offset(39.4, -77.4, 270, 1500);
  const lowV = viewshed(hill, bl, bo, 5, 10000);
  const m = new Mask(39, -78, 40, -77); m.fill([[[-77.5, 39.3], [-77.3, 39.3], [-77.3, 39.5], [-77.5, 39.5]], [[-77.45, 39.35], [-77.35, 39.35], [-77.35, 39.45], [-77.45, 39.45]]]);
  const checks = {
    hilltopDrops: top.dropM > 25 && top.heightAboveM > 20,
    hilltopSeesFar: topV.openShare > 0.9,
    lowGroundBlockedEast: lowV.sectorShare[4] < lowV.sectorShare[12],
    losOverHillBlocked: lineOfSight(hill, bl, bo, 5, ...offset(39.4, -77.4, 90, 1500), 0) === false,
    losOnFlat: lineOfSight(hill, bl, bo, 5, ...offset(bl, bo, 270, 2000), 0) === true,
    replaySameAsDirect: (() => { const m = d => ringMetrics(d, 39.4, -77.4, 300, 25); const pts = recordPoints(m); const r = m(replayDem(pts, pts.map(p => hill.sample(p[0], p[1])))); return Math.abs(r.dropM - top.dropM) < 1e-9 && r.steepShare === top.steepShare; })(),
    addressForms: parcelAddressForms('9702 Mount Tabor Road, Middletown, MD 21769').exact === '9702 MOUNT TABOR RD' && parcelAddressForms('0 Mountain Church Rd') === null && parcelAddressForms('Jesse Smith Rd, Frederick') === null,
    maskFill: m.has(39.32, -77.48) && !m.has(39.4, -77.4) && !m.has(39.6, -77.4),
    slopeFacesEast: dirName(slopeAt(hill, ...offset(39.4, -77.4, 90, 300)).faces) === 'E',
  };
  console.log(checks, { top });
  process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
} else if (process.argv.includes('--offline')) {
  const e = readJson('data/enriched.json', null); if (!e) throw new Error('No data/enriched.json to work from.');
  finish(e.places);
  fs.writeFileSync(path.join(ROOT, 'data/enriched.json'), JSON.stringify(e, null, 1));
  console.log('fit scores:', Object.values(e.places).filter(r => r.fit).length);
} else {
  main().catch(e => { console.error(e); process.exit(1); });
}
