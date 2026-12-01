// Checks on the data files themselves. These run in the "Enrich data" Action before anything is rebuilt.
import test from 'node:test'; import assert from 'node:assert/strict';
import { readTable, readJson } from './lib/store.mjs';
import { STAGES } from './rules/stage.mjs';
import { DEFAULT_DAYS } from './rules/schedule.mjs';

const leads = readTable('leads.csv'), listings = readTable('listings.csv'), plans = readTable('plans.csv');
const link = v => String(v).split(';;').every(s => /^[^|]+\|https?:\/\/\S+$/.test(s.trim()));
test('no row was deleted: IDs run from 1 with no gaps', () => {
  leads.rows.forEach((r, i) => assert.equal(r['Lead ID'], 'L-' + String(i + 1).padStart(3, '0')));
  listings.rows.forEach((r, i) => assert.equal(r['Listing ID'], 'FL-' + String(i + 1).padStart(3, '0')));
});
test('every place has a known stage', () => { const known = new Set([...STAGES.map(s => s.stage), 'Stalled', 'Builder only']); for (const r of leads.rows) assert.ok(known.has(r['Stage']), `${r['Lead ID']} has stage "${r['Stage']}"`); });
test('every listing has a known status', () => { for (const r of listings.rows) assert.ok(r['Status'] in DEFAULT_DAYS, `${r['Listing ID']} has status "${r['Status']}"`); });
test('every place, listing and plan has a source link', () => {
  for (const r of leads.rows) assert.ok(link(r['Source']) || r['Stage'] === 'Builder only' && link(r['Builder website']), `${r['Lead ID']} has no source link`);
  for (const r of listings.rows) assert.ok(link(r['Sources']), `${r['Listing ID']} has no source link`);
  for (const r of plans.rows) assert.ok(link(r['Source']), `${r['Builder']} ${r['Plan']} has no source link`);
});
test('no source points at the Maryland SDAT site', () => { for (const t of [leads, listings, plans]) for (const r of t.rows) assert.ok(!/sdat\.dat\.maryland\.gov/i.test(Object.values(r).join(' '))); });
test('the settings the rules read are present', () => { const s = readJson('settings.json', {}); for (const k of ['rules', 'criteria', 'alerts', 'timing', 'view', 'score']) assert.ok(s[k], k); assert.ok(s.criteria.ceilingPrice > s.criteria.targetPrice); });
