// Decision: who is the likely builder, judged from parcel ownership?
// The MD iMAP Maryland Property Data has no owner name field. It has the owner's mailing address, which sometimes
// carries a "care of" company name, and the last sale date and price. Company names are kept. Names of people never are.
import { norm } from './text.mjs';
import { isCompanyName } from './names.mjs';

const UNIT = /\b(STE|SUITE|UNIT|APT|FL|FLOOR|RM|ROOM|BLDG)\b.*$/;
// "1355 BEVERLY RD STE 240" and "1355 Beverly Rd #240" with zip 22101 both give "1355 BEVERLY RD|22101".
export function mailKey(lines, zip) {
  const line = (lines || []).map(l => String(l ?? '').replace(/^\s*C\/O\s+/i, '').replace(/#.*$/, '')).find(l => /^\s*\d+\s+\S/.test(l));
  const z = String(zip ?? '').replace(/\D/g, '').slice(0, 5);
  return line && z.length === 5 ? `${norm(line).replace(UNIT, '').trim()}|${z}` : '';
}
// The company on a "C/O" line, or ''. A person's name gives ''.
export function careOfCompany(lines) {
  for (const l of lines || []) { const m = /^\s*C\/O\s+(.+)$/i.exec(String(l ?? '')); if (m && !/^\d/.test(m[1]) && isCompanyName(m[1])) return m[1].trim().replace(/\s+/g, ' '); }
  return '';
}
const title = s => s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\b(Llc|Lp|Llp|Nvr|Drb)\b/g, m => m.toUpperCase());
// entities: rows of data/builder-entities.csv. Returns { entity, role, builder, basis } or null.
export function findEntity({ company, key }, entities) {
  const byName = company && entities.find(e => e['Name match'] && (' ' + norm(company) + ' ').includes(' ' + norm(e['Name match']) + ' '));
  if (byName) return { entity: byName['Entity'], role: byName['Role'], builder: byName['Builder'], basis: `the parcel record is addressed in care of ${title(company)}` };
  const byAddr = key && entities.find(e => e['Mailing address key'] === key);
  if (byAddr) return { entity: byAddr['Entity'], role: byAddr['Role'], builder: byAddr['Builder'], basis: `the owner's mailing address on the parcel record is the office of ${byAddr['Entity']}` };
  if (company) return { entity: title(company), role: 'company', builder: '', basis: `the parcel record is addressed in care of ${title(company)}` };
  return null;
}
const RANK = { '': 0, Low: 1, Medium: 2, High: 3 };
export const moreConfident = (a, b) => (RANK[a] ?? 0) > (RANK[b] ?? 0);

// owner: result of findEntity. peers: other tracked places with the same owner, [{ name, builder }], where a builder is announced.
export function inferBuilder(owner, peers = []) {
  if (!owner) return null;
  if (owner.role === 'builder' && owner.builder) return { name: owner.builder, confidence: 'High', basis: `In the MD iMAP property data, ${owner.basis}. That company builds as ${owner.builder}.` };
  const builders = [...new Set(peers.flatMap(p => String(p.builder).split(/\s+(?:and|or)\s+|,\s*/)).map(s => s.trim()).filter(Boolean))].sort();
  if (!builders.length) return null;
  const where = [...new Set(peers.map(p => p.name))].join(' and ');
  return { name: builders.join(' or '), confidence: builders.length > 2 ? 'Low' : 'Medium', basis: `In the MD iMAP property data, ${owner.basis}. The same company holds land at ${where}, where ${builders.join(' and ')} ${builders.length > 1 ? 'sell' : 'sells'} homes. A developer often sells lots to the same builders. No record names a builder here yet.` };
}
