// Reads and writes the CSV data files, and records every change in data/changelog.csv.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './csv.mjs';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const p = f => path.join(ROOT, 'data', f);
const esc = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
export const today = () => new Date().toISOString().slice(0, 10);

export function readTable(file) {
  if (!fs.existsSync(p(file))) return { header: [], rows: [] };
  const text = fs.readFileSync(p(file), 'utf8');
  const header = parseCsvHeader(text);
  return { header, rows: parseCsv(text) };
}
function parseCsvHeader(text) { const first = text.split('\n')[0]; return parseCsv(first + '\n' + first + '\n').length ? Object.keys(parseCsv(first + '\n' + first + '\n')[0]) : []; }
export function writeTable(file, header, rows) {
  fs.writeFileSync(p(file), [header, ...rows.map(r => header.map(h => r[h] ?? ''))].map(r => r.map(esc).join(',')).join('\n') + '\n');
}
export function readJson(file, fallback) { return fs.existsSync(p(file)) ? JSON.parse(fs.readFileSync(p(file), 'utf8')) : fallback; }
export function writeJson(file, value) { fs.writeFileSync(p(file), JSON.stringify(value, null, 1) + '\n'); }

const LOG_HEAD = ['Date', 'ID', 'Name', 'What changed', 'From', 'To', 'Source'];
export function logChange(entry) {
  const t = readTable('changelog.csv');
  t.rows.push({ Date: today(), ...entry });
  writeTable('changelog.csv', LOG_HEAD, t.rows);
}
export const FILES = { L: ['leads.csv', 'Lead ID', 'Name'], FL: ['listings.csv', 'Listing ID', 'Address'] };
export function fileFor(id) { const k = id.startsWith('FL-') ? 'FL' : id.startsWith('L-') ? 'L' : null; if (!k) throw new Error('Unknown ID ' + id); return FILES[k]; }
