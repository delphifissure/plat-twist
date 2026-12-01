// Decision: is this new or already tracked?
// Match by county file number, then tax account, then street address, then a similar name within 300 m.
import { fileNumbers, taxAccounts, streetAddress, namesSimilar, namesEqual, distMeters } from './text.mjs';

// rows: [{ id, files, accounts, address, name, lat, lon }]. Use indexRow to build them.
export function indexRow({ id, files = '', accounts = '', addresses = [], name = '', lat = null, lon = null }) {
  return { id, files: fileNumbers(files), accounts: taxAccounts(accounts), addresses: addresses.map(streetAddress).filter(Boolean), name, lat, lon };
}
export function matchExisting(finding, rows, { nameMatchMeters = 300 } = {}) {
  if (finding.id) { const r = rows.find(x => x.id === finding.id); return r ? { id: r.id, how: 'ID given' } : null; }
  const f = indexRow({ files: finding.fileNumbers ?? [], accounts: finding.taxAccounts ?? [], addresses: [finding.address ?? ''], name: finding.name ?? '', lat: finding.lat ?? null, lon: finding.lon ?? null });
  const by = (how, test) => { const r = rows.find(test); return r ? { id: r.id, how } : null; };
  return (f.files.length && by('county file number', r => r.files.some(x => f.files.includes(x))))
    || (f.accounts.length && by('tax account', r => r.accounts.some(x => f.accounts.includes(x))))
    || (f.addresses.length && by('street address', r => r.addresses.includes(f.addresses[0])))
    || (f.name && f.lat != null && by(`similar name within ${nameMatchMeters} m`, r => r.lat != null && namesSimilar(r.name, f.name) && distMeters(r.lat, r.lon, f.lat, f.lon) <= nameMatchMeters))
    // With no location on one side, only an identical name counts.
    || (f.name && by('same name', r => (r.lat == null || f.lat == null) && namesEqual(r.name, f.name)))
    || null;
}
