#!/usr/bin/env node
// Applies research findings to the data through the rules in scripts/rules/. The research step gathers. This script decides.
//   node scripts/apply.mjs --due             lists what to check today, as JSON
//   node scripts/apply.mjs findings.json     applies a findings file, then does the housekeeping
//   node scripts/apply.mjs --sweep           housekeeping only: county map changes, built out, stalled, next check dates
//   add --dry-run to see the result without writing anything
// The findings file format is in docs/FINDINGS.md.
import fs from 'node:fs';
import { readTable, writeTable, readJson, writeJson, logChange, today } from './lib/store.mjs';
import { createEngine, newState } from './rules/engine.mjs';

const args = process.argv.slice(2); const dry = args.includes('--dry-run'); const file = args.find(a => !a.startsWith('--'));
const NEW_COLS = ['Conflicts', 'Next check'];
const load = f => { const t = readTable(f); for (const c of NEW_COLS) if (f !== 'plans.csv' && !t.header.includes(c)) { t.header.push(c); t.rows.forEach(r => (r[c] = '')); } return t; };
const leads = load('leads.csv'), listings = load('listings.csv'), plans = load('plans.csv');
const state = readJson('rules-state.json', newState()), settings = readJson('settings.json', {}), alerts = readJson('alerts.json', []);
const enriched = readJson('enriched.json', { places: {} }).places || {};
const engine = createEngine({ leads, listings, plans, state, settings, enriched, alerts, history: readJson('pipeline-history.json', {}), changelog: readTable('changelog.csv').rows, today: today() });

if (args.includes('--due')) {
  engine.sweep();
  console.log(JSON.stringify(engine.due(), null, 1));
} else if (file || args.includes('--sweep')) {
  const before = { leads: leads.rows.length, listings: listings.rows.length, plans: plans.rows.length };
  if (file) { const j = JSON.parse(fs.readFileSync(file, 'utf8')); engine.apply(Array.isArray(j) ? j : j.findings || []); engine.markDone(j.did); }
  const out = engine.sweep();
  if (leads.rows.length < before.leads || listings.rows.length < before.listings || plans.rows.length < before.plans) throw new Error('Row count dropped. Nothing written.');
  if (!dry) {
    writeTable('leads.csv', leads.header, leads.rows); writeTable('listings.csv', listings.header, listings.rows); writeTable('plans.csv', plans.header, plans.rows);
    writeJson('rules-state.json', state); writeJson('alerts.json', alerts);
    if (out.settingsChanged) fs.writeFileSync(new URL('../data/settings.json', import.meta.url), JSON.stringify(settings, null, 2) + '\n');
    if (out.events.length) writeJson('events.json', [...readJson('events.json', []), ...out.events]);
    for (const c of out.changes) logChange(c);
  }
  const { changes, events, settingsChanged, ...report } = out;
  console.log(JSON.stringify({ written: !dry, changes: changes.map(c => `${c.ID} ${c.Name}: ${c['What changed']} "${c.From}" to "${c.To}"`), ...report, alertEventsQueued: events.length }, null, 1));
  if (out.errors.length) process.exitCode = 2;
} else {
  console.log('Usage: node scripts/apply.mjs --due | findings.json | --sweep  [--dry-run]. See docs/FINDINGS.md.');
  process.exit(1);
}
