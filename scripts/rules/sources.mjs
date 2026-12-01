// Decision: which source wins?
// County record, then builder page, then listing site, then news. Within a tier the newest wins.
import { isBlank } from './text.mjs';

export const TIER = { county: 1, builder: 2, listing: 3, news: 4 };
export const TIER_LABEL = { county: 'county record', builder: 'builder page', listing: 'listing site', news: 'news' };
const COUNTY = /(^|\.)(frederickcountymd\.gov|cityoffrederickmd\.gov|md\.gov|maryland\.gov|mdcourts\.gov|plats\.net|brunswickmd\.gov|thurmont\.com|townofnewmarket\.org|middletown\.md\.us|myersville\.org|walkersvillemd\.gov|emmitsburgmd\.gov)$/;
const LISTING = /(^|\.)(zillow\.com|redfin\.com|realtor\.com|newhomesource\.com|homes\.com|trulia\.com|brightmls\.com|landwatch\.com|land\.com|landsearch\.com|movoto\.com|compass\.com|longandfoster\.com|coldwellbanker\.com|remax\.com|kw\.com|livabl\.com|buzzbuzzhome\.com)$/;
const NEWS = /(^|\.)(fredericknewspost\.com|wfmd\.com|dcnewsnow\.com|thefrederickextra\.com|bizjournals\.com|washingtonpost\.com|baltimoresun\.com|patch\.com|facebook\.com|reddit\.com|x\.com|twitter\.com|nextdoor\.com|wikipedia\.org)$/;
const FORBIDDEN = /(^|\.)sdat\.dat\.maryland\.gov$/;

// The kind of a source is decided from its web address, not from what the researcher says.
// A site that is not a known county, listing or news site counts as a builder page only when the researcher says so.
export function sourceKind(url, stated) {
  let host; try { host = new URL(url).hostname.toLowerCase().replace(/^www2?\./, ''); } catch { return null; }
  if (FORBIDDEN.test(host)) return 'forbidden';
  if (COUNTY.test(host)) return 'county';
  if (LISTING.test(host)) return 'listing';
  if (NEWS.test(host)) return 'news';
  return stated === 'builder' ? 'builder' : 'news';
}
// current and incoming: { value, kind, date }. Returns 'incoming', 'current' or 'same'.
export function pickWinner(current, incoming) {
  if (String(current.value ?? '').trim() === String(incoming.value ?? '').trim()) return 'same';
  if (isBlank(incoming.value)) return 'current';
  if (isBlank(current.value)) return 'incoming';
  const a = TIER[current.kind] ?? 5, b = TIER[incoming.kind] ?? 5;
  if (b !== a) return b < a ? 'incoming' : 'current';
  return String(incoming.date) >= String(current.date ?? '') ? 'incoming' : 'current';
}
export function conflictNote(column, loser, winner) {
  return `${column}: "${loser.value}" from ${TIER_LABEL[loser.kind] ?? 'an earlier source'}${loser.date ? ' ' + loser.date : ''} lost to "${winner.value}" from ${TIER_LABEL[winner.kind] ?? 'an earlier source'}${winner.date ? ' ' + winner.date : ''}`;
}
