#!/usr/bin/env node
// Command-line helper for changing the data. Every change is written to data/changelog.csv.
//   node scripts/data.mjs set L-012 "Stage" "Plat filed" --source "County filings Dec 2026|https://..."
//   node scripts/data.mjs add leads '{"Name":"...","Kind":"Proposed","Stage":"Proposed","Source":"Label|https://..."}'
//   node scripts/data.mjs add listings '{"Subdivision or lead":"Rosehaven","Address":"...","Status":"Listed"}'
//   node scripts/data.mjs add plans '{"Builder":"...","Community":"...","Lead name":"...","Plan":"..."}'
//   node scripts/data.mjs human '{"L-012":{"status":"Visited","notes":"Loved the ridge"}}'
//   node scripts/data.mjs setting score.dropOff 20
//   node scripts/data.mjs runlog '{"Checked":"...","Changes":"...","Problems":"..."}'
//   node scripts/data.mjs alerts-clear
import { readTable, writeTable, readJson, writeJson, logChange, fileFor, today } from './lib/store.mjs';

const [cmd, ...args] = process.argv.slice(2);
const flag = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : ''; };

if (cmd === 'set') {
  const [id, col, value] = args; const [file, idCol, nameCol] = fileFor(id);
  const t = readTable(file); const row = t.rows.find(r => r[idCol] === id);
  if (!row) throw new Error('No row ' + id); if (!t.header.includes(col)) throw new Error(`No column "${col}" in ${file}. Columns: ${t.header.join(', ')}`);
  const old = row[col]; if (old === value) { console.log('unchanged'); process.exit(0); }
  row[col] = value; const stamp = file === 'leads.csv' ? 'Last checked' : 'Last updated'; row[stamp] = today();
  writeTable(file, t.header, t.rows);
  logChange({ ID: id, Name: row[nameCol] || row['Subdivision or lead'] || '', 'What changed': col, From: old, To: value, Source: flag('source') });
  console.log(`${id} ${col}: "${old}" -> "${value}"`);
} else if (cmd === 'add') {
  const [kind, json] = args; const data = JSON.parse(json);
  const file = { leads: 'leads.csv', listings: 'listings.csv', plans: 'plans.csv' }[kind]; if (!file) throw new Error('add leads|listings|plans');
  const t = readTable(file); const bad = Object.keys(data).filter(k => !t.header.includes(k)); if (bad.length) throw new Error('Unknown columns: ' + bad.join(', '));
  let id = '';
  if (kind !== 'plans') {
    const [idCol, pre] = kind === 'leads' ? ['Lead ID', 'L-'] : ['Listing ID', 'FL-'];
    id = pre + String(Math.max(0, ...t.rows.map(r => Number(r[idCol].slice(pre.length)))) + 1).padStart(3, '0');
    data[idCol] = id; data[kind === 'leads' ? 'Last checked' : 'Last updated'] = today();
    if (kind === 'leads') data['Status'] = data['Status'] || 'To look into';
  } else data['Checked'] = today();
  t.rows.push(data); writeTable(file, t.header, t.rows);
  const name = data['Name'] || data['Address'] || data['Subdivision or lead'] || `${data['Builder']} ${data['Plan']}`;
  logChange({ ID: id, Name: name, 'What changed': `New ${kind === 'leads' ? 'place' : kind === 'listings' ? 'home or lot' : 'builder plan'}`, From: '', To: name, Source: data['Source'] || data['Sources'] || '' });
  console.log('added', id || name);
} else if (cmd === 'human') {
  const cur = readJson('human.json', {}); const next = { ...cur, ...JSON.parse(args[0]) }; writeJson('human.json', next); console.log(Object.keys(next).length, 'entries');
} else if (cmd === 'setting') {
  const [key, raw] = args; const s = readJson('settings.json', {}); const parts = key.split('.'); let o = s; for (const k of parts.slice(0, -1)) o = o[k];
  const last = parts[parts.length - 1]; if (!(last in o)) throw new Error('No setting ' + key);
  const value = raw === '' || raw === 'null' ? null : Number(raw); if (o[last] === value) { console.log('unchanged'); process.exit(0); }
  logChange({ ID: '', Name: 'Model settings', 'What changed': key, From: o[last] ?? '', To: value ?? '', Source: flag('source') || 'Model settings sheet' });
  o[last] = value; writeJson('settings.json', s); console.log(key, '=', value);
} else if (cmd === 'runlog') {
  const t = readTable('runlog.csv'); const head = ['Date', 'Kind', 'Checked', 'Changes', 'Problems'];
  t.rows.push({ Date: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC', Kind: 'Daily', ...JSON.parse(args[0]) }); writeTable('runlog.csv', head, t.rows); console.log('logged');
} else if (cmd === 'alerts-clear') {
  writeJson('alerts.json', []); console.log('cleared');
} else { console.log('Commands: set, add, human, setting, runlog, alerts-clear. See the top of scripts/data.mjs.'); process.exit(1); }
