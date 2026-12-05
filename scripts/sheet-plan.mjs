#!/usr/bin/env node
// Works out what the data sheet should hold and what has to change to get there.
//   node scripts/sheet-plan.mjs            prints the cell writes needed, as JSON edits for the sheet
//   node scripts/sheet-plan.mjs --commit   records that those writes were made
//   node scripts/sheet-plan.mjs --csv      writes the full tables to sheet-out/ (used once, to load a fresh sheet)
// The first two columns of Leads and Future listings (My status, My notes) belong to people.
// This script fills them only when it adds a row, and never changes them afterwards.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readTable, readJson, writeJson } from './lib/store.mjs';

const SITE = 'https://homecomings.vercel.app';
const leads = readTable('leads.csv').rows, listings = readTable('listings.csv').rows, plans = readTable('plans.csv');
const E = readJson('enriched.json', { places: {} }).places || {}, human = readJson('human.json', {});
const urls = v => (v || '').split(';;').map(s => s.trim()).filter(Boolean).map(s => (s.includes('|') ? s.slice(s.lastIndexOf('|') + 1).trim() : s)).join(' ');
const n = v => (v === '' || v == null || Number.isNaN(Number(v)) ? '' : Number(v));
const known = b => b && !/^Not |^Your/.test(b);

const terrainCols = t => ({
  'View score': t?.score ?? '', 'View type': t ? t.viewTypes.join(', ') : '', 'Elevation ft': t?.elevFt ?? '', 'Height above surroundings ft': t?.heightAboveFt ?? '',
  'Drop-off ft': t?.dropFt ?? '', 'Drop-off direction': t?.dropDir ?? '', 'Open view %': t?.openPct ?? '', 'Protected land in view %': t?.protectedPct ?? '',
  'Landmarks in line of sight': t ? t.landmarks.map(l => `${l.name} ${l.distMi} mi ${l.dir}`).join('; ') : '', 'Planned projects in view': t ? t.pipelineInView.join('; ') : '',
});

function leadRow(l) {
  const e = E[l['Lead ID']] || {}, h = human[l['Lead ID']] || {};
  return {
    'My status': h.status || 'To look into', 'My notes': h.notes || '',
    'Lead ID': l['Lead ID'], 'Name': l['Name'], 'Kind': l['Kind'], 'Stage': l['Stage'], 'Stage date': l['Stage date'], 'Next milestone': l['Next milestone'], 'Area': l['Area'],
    'Builder': l['Builder'], 'Likely builder': l['Likely builder'] ? `${l['Likely builder']} (${l['Likely builder confidence'].toLowerCase()} confidence)` : '',
    'Price low': n(l['Price low']), 'Price high': n(l['Price high']), 'Est. price low': e.price?.low ?? '', 'Est. price high': e.price?.high ?? '',
    'Est. first sales from': e.timing?.start ?? '', 'Est. first sales to': e.timing?.end ?? '',
    'Approved units': n(l['Approved units']), 'Built or permitted': n(l['Built or permitted']), 'Single-family left': n(l['Single-family left']),
    ...terrainCols(e.terrain), 'Latitude': e.lat ?? '', 'Longitude': e.lon ?? '', 'Location basis': e.precision ?? '',
    'Price and stage': l['Price and stage'], 'Views': l['Views'], 'Next step': l['Next step'], 'Builder website': urls(l['Builder website']), 'Sales contact': l['Sales contact'], 'Source': urls(l['Source']),
    'County file and plan numbers': l['County file and plan numbers'], 'Tax account IDs': l['Tax account IDs'], 'Tax map': l['Tax map'], 'Parcels': l['Parcels'],
    'Landowner or developer': l['Landowner or developer'], 'Last checked': l['Last checked'], 'Site page': l['Stage'] === 'Builder only' ? '' : `${SITE}/place/${l['Lead ID']}`,
  };
}

const LISTING_COLS = readTable('listings.csv').header.filter(c => !['Conflicts', 'Next check'].includes(c)); // these two are for the service, not the sheet
function listingRow(f) {
  const e = E[f['Listing ID']] || {}, t = e.terrain, h = human[f['Listing ID']] || {};
  const r = { 'My status': h.status || 'To look into', 'My notes': h.notes || '', ...f };
  Object.assign(r, {
    'Latitude': f['Latitude'] || (e.lat ?? ''), 'Longitude': f['Longitude'] || (e.lon ?? ''), 'Ground elevation ft': t?.elevFt ?? '', 'Height above surroundings ft': t?.heightAboveFt ?? '',
    'Lot slope %': t?.slopePct ?? '', 'Lot faces': t?.faces ?? '', 'Drop-off within ring ft': t?.dropFt ?? '', 'Downslope grade toward view %': t?.gradePct ?? '',
    'View type': f['View type'] || (t ? t.viewTypes.join(', ') : ''), 'View feature': f['View feature'] || (t ? t.landmarks.map(l => l.name).join(', ') : ''),
    'Open viewshed %': t?.openPct ?? '', 'Protected land in view %': t?.protectedPct ?? '', 'Pipeline projects in view': t ? t.pipelineInView.join('; ') : '', 'View longevity score': t?.score ?? '',
    'Plan page': urls(f['Plan page']), 'Sources': urls(f['Sources']), 'Location basis': e.precision ?? '', 'Site page': `${SITE}/place/${f['Listing ID']}`,
  });
  for (const k of ['Listed price', 'Plan base price', 'Home sq ft', 'Lot acres']) r[k] = n(r[k]);
  return r;
}
// One predicted row for each place that is not selling yet.
function predictedRow(l) {
  const e = E[l['Lead ID']] || {}, t = e.terrain; if (!e.timing) return null;
  const id = 'FP-' + l['Lead ID'].slice(2), h = human[id] || {};
  const r = Object.fromEntries(LISTING_COLS.map(c => [c, '']));
  Object.assign(r, {
    'My status': h.status || 'To look into', 'My notes': h.notes || '', 'Listing ID': id, 'Subdivision or lead': l['Name'], 'Lot or homesite': n(l['Single-family left']) !== '' ? `${l['Single-family left']} single-family lots, not yet released` : 'Lots not yet released',
    'Status': 'Predicted', 'Confidence': ['Coming soon', 'Plat filed', 'Site work started'].includes(l['Stage']) ? 'Medium' : 'Low',
    'Price covers': 'Home and lot', 'Projected price low': n(l['Price low']) || (e.price?.low ?? ''), 'Projected price high': n(l['Price high']) || (e.price?.high ?? ''),
    'Builder': known(l['Builder']) ? l['Builder'] : l['Likely builder'] || '', 'Builder basis': known(l['Builder']) ? 'Announced' : l['Likely builder'] ? 'Developer history' : '',
    'Plan page': urls(l['Builder website']), 'Estimated release': e.timing.start, 'Timing basis': e.timing.basis, 'Tax account ID': l['Tax account IDs'],
    'Latitude': e.lat ?? '', 'Longitude': e.lon ?? '', 'Ground elevation ft': t?.elevFt ?? '', 'Height above surroundings ft': t?.heightAboveFt ?? '', 'Lot slope %': t?.slopePct ?? '', 'Lot faces': t?.faces ?? '',
    'Drop-off within ring ft': t?.dropFt ?? '', 'Downslope grade toward view %': t?.gradePct ?? '', 'View type': t ? t.viewTypes.join(', ') : '', 'View feature': t ? t.landmarks.map(x => x.name).join(', ') : '',
    'Open viewshed %': t?.openPct ?? '', 'Protected land in view %': t?.protectedPct ?? '', 'Pipeline projects in view': t ? t.pipelineInView.join('; ') : '', 'View longevity score': t?.score ?? '',
    'View notes': /^Not stated\.?$/.test(l['Views']) ? '' : l['Views'], 'Sources': urls(l['Source']), 'Last updated': l['Last checked'], 'Location basis': e.precision ?? '', 'Site page': `${SITE}/place/${l['Lead ID']}`,
  });
  return r;
}

const listingHeader = ['My status', 'My notes', ...LISTING_COLS, 'Location basis', 'Site page'];
const leadRows = leads.map(leadRow);
const tables = {
  'Leads': { key: 'Lead ID', human: 2, header: Object.keys(leadRows[0]), rows: leadRows },
  'Future listings': { key: 'Listing ID', human: 2, header: listingHeader, rows: [...listings.map(listingRow), ...leads.map(predictedRow).filter(Boolean)] },
  'Plans': { key: null, human: 0, header: plans.header, rows: plans.rows.map(r => ({ ...r, Source: urls(r['Source']), Beds: n(r['Beds']), Baths: n(r['Baths']), Garage: n(r['Garage']), 'Sq ft': n(r['Sq ft']), 'From price': n(r['From price']) })) },
  'Change log': { key: null, human: 0, ...(t => ({ header: t.header, rows: t.rows.map(r => ({ ...r, Source: urls(r['Source']) })) }))(readTable('changelog.csv')) },
  'Run log': { key: null, human: 0, ...(t => ({ header: t.header, rows: t.rows }))(readTable('runlog.csv')) },
};

const colName = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
const cell = v => (v === '' || v == null ? null : v);
const desired = Object.fromEntries(Object.entries(tables).map(([name, t]) => [name, { header: t.header, rows: t.rows.map(r => t.header.map(h => r[h] ?? '')) }]));

if (process.argv.includes('--csv')) {
  const esc = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  fs.mkdirSync(path.join(ROOT, 'sheet-out'), { recursive: true });
  for (const [name, t] of Object.entries(desired)) fs.writeFileSync(path.join(ROOT, 'sheet-out', name.replace(/ /g, '-') + '.csv'), [t.header, ...t.rows].map(r => r.map(esc).join(',')).join('\n') + '\n');
  console.log(Object.entries(desired).map(([k, t]) => `${k}: ${t.rows.length} rows x ${t.header.length} columns`).join('\n'));
} else if (process.argv.includes('--commit')) {
  writeJson('sheet-snapshot.json', desired); console.log('snapshot saved');
} else {
  const snap = readJson('sheet-snapshot.json', {}); const edits = []; const notes = [];
  for (const [name, t] of Object.entries(tables)) {
    const want = desired[name], have = snap[name] || { header: [], rows: [] };
    if (JSON.stringify(want.header) !== JSON.stringify(have.header)) { notes.push(`${name}: the columns changed. Rewrite the header row and every row.`); edits.push({ kind: 'writeCells', sheet: name, topLeft: 'A1', rows: [want.header] }); have.rows = []; }
    const keyIdx = t.key ? want.header.indexOf(t.key) : -1;
    const haveByKey = keyIdx >= 0 ? new Map(have.rows.map((r, i) => [r[keyIdx], i])) : null;
    want.rows.forEach((row, i) => {
      const at = haveByKey ? haveByKey.get(row[keyIdx]) : i < have.rows.length ? i : undefined;
      if (at !== undefined && at !== i) notes.push(`${name}: row order differs for ${row[keyIdx]}. Stop and report this.`);
      const old = at !== undefined ? have.rows[at] : null;
      if (!old) edits.push({ kind: 'writeCells', sheet: name, topLeft: `A${i + 2}`, rows: [row.map(cell)] });
      else if (JSON.stringify(row.slice(t.human)) !== JSON.stringify(old.slice(t.human))) edits.push({ kind: 'writeCells', sheet: name, topLeft: `${colName(t.human)}${i + 2}`, rows: [row.slice(t.human).map(cell)] });
    });
  }
  console.log(JSON.stringify({ editCount: edits.length, notes, edits }));
}
