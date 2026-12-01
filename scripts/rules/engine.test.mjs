import test from 'node:test'; import assert from 'node:assert/strict';
import { createEngine, newState } from './engine.mjs';

const LH = ['Lead ID', 'Name', 'Status', 'Kind', 'Area', 'Builder', 'Builder website', 'Price and stage', 'Views', 'Source', 'Stage', 'Stage date', 'County file and plan numbers', 'Tax account IDs', 'Latitude', 'Longitude', 'Approved units', 'Built or permitted', 'Landowner or developer', 'Likely builder', 'Likely builder confidence', 'Likely builder basis', 'Last checked', 'Location query', 'Pipeline match', 'Town', 'Price low', 'Price high', 'Conflicts', 'Next check'];
const FH = ['Listing ID', 'Subdivision or lead', 'Address', 'Status', 'Confidence', 'Listed price', 'Price covers', 'Tax account ID', 'Sources', 'Last updated', 'Conflicts', 'Next check'];
const PH = ['Builder', 'Community', 'Lead name', 'Plan', 'Home type', 'Sq ft', 'From price', 'Source', 'Checked'];
const row = (h, o) => Object.fromEntries(h.map(k => [k, o[k] ?? '']));
const settings = { rules: { priceChangeHoldPct: 25, missesBeforeOffMarket: 2, stalledAfterMonths: 24, confirmationsToAccept: 2 }, criteria: { smallSubdivisionMaxLots: 25 }, alerts: { priceDropPct: 2 } };
function world(today = '2026-12-01', alerts = []) {
  const leads = { header: LH, rows: [
    row(LH, { 'Lead ID': 'L-001', Name: 'Gordon Mill (Blentlinger PUD)', Kind: 'Approved, not selling', Builder: 'Not announced', Stage: 'Preliminary plan approved', 'Stage date': '2025-04-12', 'County file and plan numbers': 'S-1170; PP257753', 'Approved units': '610', 'Built or permitted': '0', 'Last checked': '2026-11-12', Source: 'County|https://www.frederickcountymd.gov/x', Town: 'New Market' }),
    row(LH, { 'Lead ID': 'L-002', Name: 'Quail Run', Kind: 'Approved, not selling', Builder: 'Ryan Homes', Stage: 'Coming soon', 'Price low': '790000', 'Last checked': '2026-11-12', Source: 'Zillow|https://www.zillow.com/x', Town: 'Myersville', 'Approved units': '110', 'Built or permitted': '0' }),
  ] };
  const listings = { header: FH, rows: [row(FH, { 'Listing ID': 'FL-001', 'Subdivision or lead': 'Rosehaven', Address: '8785 Helleber Spring Cir, Frederick, MD 21701', Status: 'Listed', 'Listed price': '1000000', Sources: 'Zillow|https://www.zillow.com/y', 'Last updated': '2026-11-12' })] };
  const plans = { header: PH, rows: [row(PH, { Builder: 'Wormald Homes', Community: 'Rosehaven', 'Lead name': 'Rosehaven', Plan: 'The Emerson', 'From price': '779900' })] };
  const state = newState();
  return { leads, listings, plans, state, alerts, engine: createEngine({ leads, listings, plans, state, settings, alerts, today }) };
}
const county = (date = '2026-11-20') => ({ label: 'County staff report', url: 'https://www.frederickcountymd.gov/doc', date });
const zillow = (date = '2026-12-01') => ({ label: 'Zillow', url: 'https://www.zillow.com/z', date });
const news = () => ({ label: 'News', url: 'https://www.fredericknewspost.com/a', date: '2026-12-01' });
const builder = () => ({ label: 'Builder page', url: 'https://www.drbhomes.com/x', kind: 'builder', date: '2026-12-01' });

test('a finding with no source is refused', () => { const w = world(); const out = w.engine.apply([{ kind: 'place', id: 'L-001', facts: { Builder: 'X' } }]); assert.equal(out.errors.length, 1); assert.equal(w.leads.rows[0].Builder, 'Not announced'); });
test('a source on the SDAT site is refused', () => { const w = world(); assert.match(w.engine.apply([{ kind: 'place', id: 'L-001', source: { label: 'SDAT', url: 'https://sdat.dat.maryland.gov/RealProperty/Pages/default.aspx' }, facts: {} }]).errors[0], /SDAT/); });
test('a known place is matched by file number and its stage moves forward', () => {
  const w = world(); const out = w.engine.apply([{ kind: 'place', fileNumbers: ['PP257753'], evidence: 'final plat filed', evidenceDate: '2026-11-18', source: county() }]);
  assert.equal(w.leads.rows[0].Stage, 'Plat filed'); assert.equal(w.leads.rows[0]['Stage date'], '2026-11-18'); assert.equal(w.leads.rows.length, 2);
  assert.equal(out.changes[0]['What changed'], 'Stage'); assert.equal(out.changes[0].Source, 'County staff report|https://www.frederickcountymd.gov/doc');
  assert.equal(w.leads.rows[0]['Last checked'], '2026-12-01');
});
test('news cannot move a place to plat filed', () => { const w = world(); const out = w.engine.apply([{ kind: 'place', id: 'L-001', evidence: 'final plat filed', source: news() }]); assert.equal(w.leads.rows[0].Stage, 'Preliminary plan approved'); assert.equal(out.notes.length, 1); });
test('a builder being named raises an event and is logged', () => {
  const w = world(); const out = w.engine.apply([{ kind: 'place', id: 'L-001', facts: { Builder: 'DRB Homes' }, source: news() }]);
  assert.equal(w.leads.rows[0].Builder, 'DRB Homes'); assert.deepEqual(out.events.map(e => e.type), ['builder named']);
});
test('a weaker source loses and the losing value is kept in Conflicts', () => {
  const w = world(); w.engine.apply([{ kind: 'place', id: 'L-001', facts: { Builder: 'DRB Homes' }, source: county() }]);
  const out = w.engine.apply([{ kind: 'place', id: 'L-001', facts: { Builder: 'Other Homes' }, source: news() }]);
  assert.equal(w.leads.rows[0].Builder, 'DRB Homes'); assert.match(w.leads.rows[0].Conflicts, /"Other Homes" from news .* lost to "DRB Homes" from county record/); assert.equal(out.conflicts.length, 1);
});
test('a stronger source wins and the replaced value is kept in Conflicts', () => {
  const w = world(); w.engine.apply([{ kind: 'place', id: 'L-002', facts: { 'Price low': '800000' }, source: builder() }]);
  assert.equal(w.leads.rows[1]['Price low'], '800000'); assert.match(w.leads.rows[1].Conflicts, /"790000" from listing site/);
});
test('a price change over 25% is held, then accepted when seen again on a later day', () => {
  const w = world(); let out = w.engine.apply([{ kind: 'listing', id: 'FL-001', facts: { 'Listed price': '700000' }, source: zillow('2026-12-01') }]);
  assert.equal(w.listings.rows[0]['Listed price'], '1000000'); assert.equal(out.held.length, 1);
  const e2 = createEngine({ ...w, settings, today: '2026-12-02' }); out = e2.apply([{ kind: 'listing', id: 'FL-001', facts: { 'Listed price': '700000' }, source: zillow('2026-12-02') }]);
  assert.equal(w.listings.rows[0]['Listed price'], '700000'); assert.deepEqual(out.events.map(e => e.type), ['price drop']);
});
test('a small price drop is applied and raises an event', () => { const w = world(); const out = w.engine.apply([{ kind: 'listing', address: '8785 Helleber Spring Circle, Frederick', facts: { 'Listed price': '950000' }, source: zillow() }]); assert.equal(w.listings.rows[0]['Listed price'], '950000'); assert.equal(out.events[0].type, 'price drop'); assert.equal(w.listings.rows.length, 1); });
test('a listing missing twice in a row goes off the market, and comes back when found', () => {
  const w = world(); w.engine.apply([{ kind: 'listing', id: 'FL-001', found: false, source: zillow() }]); assert.equal(w.listings.rows[0].Status, 'Listed');
  w.engine.apply([{ kind: 'listing', id: 'FL-001', found: false, source: zillow() }]); assert.equal(w.listings.rows[0].Status, 'Listed'); // the same day twice counts once
  const day2 = createEngine({ ...w, settings, today: '2026-12-02' }); day2.apply([{ kind: 'listing', id: 'FL-001', found: false, source: zillow() }]); assert.equal(w.listings.rows[0].Status, 'Off the market');
  day2.apply([{ kind: 'listing', id: 'FL-001', found: true, source: zillow() }]); assert.equal(w.listings.rows[0].Status, 'Listed');
});
test('a new place that passes the rules is added with a stage from its evidence', () => {
  const w = world(); const out = w.engine.apply([{ kind: 'place', name: 'Oak Hollow', fileNumbers: ['S-1200'], town: 'Middletown', county: 'Frederick', singleFamilyLots: 8, ageRestricted: false, townhomeOnly: false, evidence: 'preliminary plan filed', source: county(), facts: { 'Approved units': '8' } }]);
  const r = w.leads.rows[2]; assert.equal(r['Lead ID'], 'L-003'); assert.equal(r.Stage, 'Preliminary plan filed'); assert.equal(r.Kind, 'Small subdivision'); assert.equal(r['Pipeline match'], 'S-1200;Oak Hollow'); assert.equal(r.Status, 'To look into');
  assert.deepEqual(out.events.map(e => e.type), ['new place']); assert.equal(out.added.length, 1);
});
test('a new place that fails the rules is skipped with the reason, and not added', () => {
  const w = world(); const out = w.engine.apply([{ kind: 'place', name: 'Elder Grove', fileNumbers: ['S-1201'], county: 'Frederick', singleFamilyLots: 40, ageRestricted: true, townhomeOnly: false, evidence: 'proposal', source: news() }]);
  assert.equal(w.leads.rows.length, 2); assert.match(out.skipped[0], /age-restricted/); assert.equal(w.state.skipped[0].files[0], 'S1201');
});
test('a new place with no evidence is refused', () => { const w = world(); assert.equal(w.engine.apply([{ kind: 'place', name: 'Oak Hollow', county: 'Frederick', singleFamilyLots: 8, source: county() }]).errors.length, 1); assert.equal(w.leads.rows.length, 2); });
test('a personal name is not stored as the landowner', () => { const w = world(); const out = w.engine.apply([{ kind: 'place', id: 'L-001', facts: { 'Landowner or developer': 'SMITH JOHN A' }, source: county() }]); assert.equal(w.leads.rows[0]['Landowner or developer'], ''); assert.match(out.errors[0], /company names/); });
test('a finding cannot set the stage or the owners\' status directly', () => { const w = world(); const out = w.engine.apply([{ kind: 'place', id: 'L-001', facts: { Stage: 'Selling', Status: 'Visited' }, source: county() }]); assert.equal(out.errors.length, 2); assert.equal(w.leads.rows[0].Stage, 'Preliminary plan approved'); });
test('a new single-family listing is added, and a townhome is not', () => {
  const w = world(); const out = w.engine.apply([
    { kind: 'listing', address: '12 Ridge View Ct, Middletown, MD 21769', community: 'Ridge View', county: 'Frederick', singleFamily: true, lotOnly: true, facts: { 'Listed price': '350000' }, source: zillow() },
    { kind: 'listing', address: '99 Row St, Frederick, MD', county: 'Frederick', singleFamily: false, source: zillow() }]);
  assert.equal(w.listings.rows.length, 2); assert.equal(w.listings.rows[1]['Price covers'], 'Lot only'); assert.equal(out.skipped.length, 1);
});
test('a plan price is updated and a new plan is added', () => {
  const w = world(); w.engine.apply([{ kind: 'plan', builder: 'Wormald Homes', community: 'Rosehaven', plan: 'The Emerson', facts: { 'From price': '789900' }, source: builder() }, { kind: 'plan', builder: 'Wormald Homes', community: 'Rosehaven', plan: 'The Newone', facts: { 'From price': '900000', 'Sq ft': '4000' }, source: builder() }]);
  assert.equal(w.plans.rows[0]['From price'], '789900'); assert.equal(w.plans.rows.length, 2);
});
test('sweep marks a built-out place sold out and sets next check dates', () => {
  const w = world(); w.leads.rows[1]['Built or permitted'] = '110'; const out = w.engine.sweep();
  assert.equal(w.leads.rows[1].Stage, 'Sold out'); assert.equal(w.leads.rows[0]['Next check'], '2026-11-19'); assert.equal(w.listings.rows[0]['Next check'], '2026-11-13'); assert.equal(out.changes.length, 1);
});
test('sweep stalls a place after 24 months with no evidence, and not before', () => {
  const w = world('2027-04-11'); w.engine.sweep(); assert.equal(w.leads.rows[0].Stage, 'Preliminary plan approved');
  const later = createEngine({ ...w, settings, today: '2028-11-12' }); later.sweep(); assert.equal(w.leads.rows[0].Stage, 'Stalled');
});
test('sweep applies county map count changes to tracked places and drops the rest', () => {
  const alerts = [
    { date: '2026-12-01', kind: 'Built or permitted units changed on the county pipeline map', name: 'Blentlinger', id: 'S-1170', detail: '0 to 12' },
    { date: '2026-12-01', kind: 'Recorded lots changed on the county pipeline map', name: 'Blentlinger', id: 'S-1170', detail: 'blank to 40' },
    { date: '2026-12-01', kind: 'Approved units changed on the county pipeline map', name: 'Untracked', id: 'S-0001', detail: '10 to 12' },
    { date: '2026-12-01', kind: 'New project on the county pipeline map', name: 'Brand New', id: 'S-1300', detail: '50 approved units, NM' }];
  const w = world('2026-12-01', alerts); w.engine.sweep();
  assert.equal(w.leads.rows[0]['Built or permitted'], '12'); assert.equal(w.leads.rows[0].Stage, 'Plat filed'); assert.deepEqual(alerts.map(a => a.id), ['S-1300']);
  assert.equal(w.engine.due().research[0].fileNumber, 'S-1300');
});
test('a finding about a new county map project clears its alert, tracked or not', () => {
  const alerts = [{ date: '2026-12-01', kind: 'New project on the county pipeline map', name: 'Brand New', id: 'S-1300', detail: '' }];
  const w = world('2026-12-01', alerts); w.engine.apply([{ kind: 'place', name: 'Brand New', fileNumbers: ['S-1300'], county: 'Frederick', singleFamilyLots: 0, townhomeOnly: true, source: county() }]);
  assert.equal(alerts.length, 0); assert.equal(w.leads.rows.length, 2);
});
test('due lists rows whose next check has come, and a check with nothing new moves the date on', () => {
  const w = world(); w.engine.sweep(); assert.deepEqual(w.engine.due().check.map(x => x.id).sort(), ['FL-001', 'L-001', 'L-002']);
  w.engine.apply([{ kind: 'place', id: 'L-002', source: zillow() }, { kind: 'listing', id: 'FL-001', found: true, source: zillow() }]); w.engine.sweep();
  assert.deepEqual(w.engine.due().check.map(x => x.id), ['L-001']); assert.equal(w.leads.rows[1]['Next check'], '2026-12-02');
});
test('sweep records a company owner and guesses the builder from the developer\'s other places', () => {
  const w = world(); w.leads.rows[1].Builder = 'NVHomes and Ryan Homes';
  const own = { entity: 'Elm Street Communities Inc', role: 'developer', builder: '', basis: 'the parcel record is addressed in care of Elm Street Communities Inc', saleDate: '2026-02-10', salePrice: 11330000 };
  const e = createEngine({ ...w, settings, today: '2026-12-01', enriched: { 'L-001': { ownership: own }, 'L-002': { ownership: { ...own, saleDate: null, salePrice: null } } } }); const out = e.sweep();
  assert.match(w.leads.rows[0]['Landowner or developer'], /^Elm Street Communities Inc \(developer\).*2026-02-10 for \$11,330,000\.$/);
  assert.equal(w.leads.rows[0]['Likely builder'], 'NVHomes or Ryan Homes'); assert.equal(w.leads.rows[0]['Likely builder confidence'], 'Medium'); assert.equal(w.leads.rows[1]['Likely builder'], '');
  assert.equal(out.events.length, 0); const n = out.changes.length; e.sweep(); assert.equal(out.changes.length, n); // a second sweep changes nothing
});
test('a parcel with no company owner sets nothing', () => { const w = world(); createEngine({ ...w, settings, today: '2026-12-01', enriched: { 'L-001': { ownership: { saleDate: '2021-01-01', salePrice: 5 } } } }).sweep(); assert.equal(w.leads.rows[0]['Landowner or developer'], ''); });
test('sweep replaces a timing guess once eight projects have been measured', () => {
  const w = world(); const s = { ...settings, timing: { monthsToFirstSales: { 'Coming soon': [0, 6] } } };
  const rows = Array.from({ length: 8 }, (_, i) => row(LH, { 'Lead ID': `L-1${i}`, Name: `P${i}`, Stage: 'Selling', 'County file and plan numbers': `S-90${i}`, 'Last checked': '2026-11-30', Source: 'c|https://www.frederickcountymd.gov/x' }));
  w.leads.rows.push(...rows); const history = Object.fromEntries(rows.map((r, i) => [`S-90${i}`, { firstPermit: '2026-11-01' }]));
  const changelog = rows.map((r, i) => ({ ID: r['Lead ID'], 'What changed': 'Stage', To: 'Coming soon', Date: `2026-0${i % 4 + 3}-01` }));
  const out = createEngine({ ...w, settings: s, history, changelog, today: '2026-12-01' }).sweep();
  assert.deepEqual(s.timing.monthsToFirstSales['Coming soon'], [6, 7]); assert.equal(s.timing.measured['Coming soon'].projects, 8); assert.ok(out.settingsChanged);
});
test('the weekly and monthly search lists come due and are marked done', () => {
  const w = world(); assert.deepEqual(w.engine.due().discover.map(d => d.list), ['weekly', 'monthly']);
  w.engine.markDone(['weekly']); assert.deepEqual(w.engine.due().discover.map(d => d.list), ['monthly']);
  const later = createEngine({ ...w, settings, today: '2026-12-08' }); assert.deepEqual(later.due().discover.map(d => d.list), ['weekly', 'monthly']);
});
test('no finding ever removes a row', () => { const w = world(); w.engine.apply([{ kind: 'place', id: 'L-001', evidence: 'application withdrawn', source: county() }, { kind: 'listing', id: 'FL-001', found: false, source: zillow() }, { kind: 'listing', id: 'FL-001', found: false, source: zillow() }]); assert.equal(w.leads.rows.length, 2); assert.equal(w.listings.rows.length, 1); assert.equal(w.leads.rows[0].Stage, 'Stalled'); });
