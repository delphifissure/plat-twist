// Applies research findings to the data through the rules. Pure: it changes the tables it is given and returns what it did.
// scripts/apply.mjs reads the files, calls this, and writes the files and the change log.
import { indexRow, matchExisting } from './match.mjs';
import { shouldTrack } from './track.mjs';
import { sourceKind, pickWinner, conflictNote, TIER_LABEL } from './sources.mjs';
import { nextStage, EVIDENCE } from './stage.mjs';
import { listingAfterCheck, isBuiltOut, isStalled } from './alive.mjs';
import { priceChange, confirmHeld } from './believable.mjs';
import { nextCheck, isDue, checkEveryDays } from './schedule.mjs';
import { isCompanyName } from './names.mjs';
import { fileNumbers, isBlank, isDate, squash } from './text.mjs';
import { inferBuilder, moreConfident } from './builder.mjs';
import { timingSamples, calibrate } from './timing.mjs';

const RULE_SOURCE = 'Plat Twist rules|https://github.com/delphifissure/plat-twist/tree/main/scripts/rules';
const PIPELINE_SOURCE = 'Frederick County pipeline map|https://fcgis.frederickcountymd.gov/server_pub/rest/services/PlanningAndPermitting/ResidentialDevelopmentPipeline/MapServer';
const PARCEL_SOURCE = 'MD iMAP Maryland Property Data|https://mdgeodata.md.gov/imap/rest/services/PlanningCadastre/MD_PropertyData/MapServer/0';
const T = {
  place: { file: 'leads', idCol: 'Lead ID', prefix: 'L-', nameCol: 'Name', stamp: 'Last checked', stageCol: 'Stage', sourceCol: 'Source' },
  listing: { file: 'listings', idCol: 'Listing ID', prefix: 'FL-', nameCol: 'Address', stamp: 'Last updated', stageCol: 'Status', sourceCol: 'Sources' },
};
const PROTECTED = new Set(['Lead ID', 'Listing ID', 'Stage', 'Stage date', 'Conflicts', 'Next check', 'Last checked', 'Last updated', 'Likely builder', 'Likely builder confidence', 'Likely builder basis']);
const NUMERIC = new Set(['Price low', 'Price high', 'Listed price', 'Plan base price', 'Projected price low', 'Projected price high', 'Approved units', 'Built or permitted', 'Single-family left', 'Home sq ft', 'Lot acres', 'Latitude', 'Longitude', 'From price', 'Sq ft', 'Beds', 'Baths', 'Garage']);
const PRICE = new Set(['Price low', 'Price high', 'Listed price', 'Plan base price', 'From price']);
const LINKS = new Set(['Builder website', 'Plan page', '3D tour or images', 'Source', 'Sources']);
const LISTING_STATUS = ['Listed', 'Pending', 'Sold'];
const isLink = v => String(v).split(';;').every(s => /^[^|]+\|https?:\/\/\S+$/.test(s.trim()));

export function newState() { return { prov: {}, misses: {}, missDate: {}, held: {}, lastEvidence: {}, discovery: {}, skipped: [] }; }

export function createEngine({ leads, listings, plans, state, settings, enriched = {}, alerts = [], history = {}, changelog = [], today }) {
  const R = settings.rules || {};
  const out = { changes: [], added: [], held: [], conflicts: [], skipped: [], errors: [], events: [], notes: [], checked: 0 };
  const tables = { leads, listings, plans };
  for (const k of ['prov', 'misses', 'missDate', 'held', 'lastEvidence', 'discovery']) state[k] = state[k] || {};
  state.skipped = state.skipped || [];
  const log = (id, name, what, from, to, source) => out.changes.push({ Date: today, ID: id, Name: name, 'What changed': what, From: from ?? '', To: to ?? '', Source: source });
  const pin = id => { const e = enriched[id]; return e && e.lat != null && !/approximate|not pinpointed/i.test(e.precision || '') ? e : {}; };
  const leadIndex = () => leads.rows.filter(r => r['Stage'] !== 'Builder only').map(r => indexRow({ id: r['Lead ID'], files: [r['County file and plan numbers'], r['Pipeline match']].join(';'), accounts: r['Tax account IDs'], addresses: [r['Location query']], name: r['Name'], lat: pin(r['Lead ID']).lat ?? null, lon: pin(r['Lead ID']).lon ?? null }));
  const listingIndex = () => listings.rows.map(r => indexRow({ id: r['Listing ID'], accounts: r['Tax account ID'], addresses: [r['Address']], name: r['Address'] || `${r['Subdivision or lead']} ${r['Lot or homesite']}`, lat: pin(r['Listing ID']).lat ?? null, lon: pin(r['Listing ID']).lon ?? null }));
  const nameOf = (t, row) => row[t.nameCol] || row['Subdivision or lead'] || '';

  function readSource(f) {
    const s = f.source || {};
    if (!s.label || !s.url || /\|/.test(s.label)) return { error: 'It needs a source with a label and a url.' };
    const kind = sourceKind(s.url, s.kind);
    if (!kind) return { error: `The source url "${s.url}" is not a web address.` };
    if (kind === 'forbidden') return { error: 'The source is the Maryland SDAT site. Automated lookups there are not allowed.' };
    const date = s.date || today;
    if (!isDate(date) || date > today) return { error: `The source date "${s.date}" is not a past date in the form YYYY-MM-DD.` };
    return { kind, date, link: `${s.label}|${s.url}`, url: s.url };
  }
  // The source a value already in the table came from. Old rows have no record, so it is read from the row's own source link.
  function provOf(t, row, col) {
    const id = row[t.idCol];
    if (state.prov[id]?.[col]) return state.prov[id][col];
    const first = String(row[t.sourceCol] || '').split(';;')[0]; const url = first.includes('|') ? first.slice(first.lastIndexOf('|') + 1).trim() : '';
    return { kind: sourceKind(url, 'builder') || 'news', date: row[t.stamp] || '' };
  }
  function checkValue(table, col, value) {
    if (!table.header.includes(col)) return `There is no column "${col}".`;
    if (PROTECTED.has(col)) return `"${col}" is set by the rules, not by a finding.`;
    if (table === leads && col === 'Status') return '"Status" on a place belongs to the owners.';
    if (NUMERIC.has(col) && value !== '' && !(Number(value) >= 0 || (col === 'Longitude' && Number.isFinite(Number(value))))) return `"${col}" must be a number. Got "${value}".`;
    if (LINKS.has(col) && value !== '' && !isLink(value)) return `"${col}" must be in the form Label|https://url.`;
    if (col === 'Landowner or developer' && value !== '' && !isCompanyName(value)) return 'Only company names are kept in "Landowner or developer". This repository is public.';
    if (table === listings && col === 'Status' && !LISTING_STATUS.includes(value)) return `A listing status must be one of ${LISTING_STATUS.join(', ')}.`;
    return null;
  }
  function addConflict(row, note) {
    const list = String(row['Conflicts'] || '').split(';;').map(s => s.trim()).filter(Boolean);
    if (!list.includes(note)) list.push(note);
    row['Conflicts'] = list.slice(-5).join(' ;; ');
  }
  // One fact through the source rule and the believable rule. Returns true when the table changed.
  function setFact(kindKey, row, col, raw, src) {
    const t = T[kindKey], table = tables[t.file], id = row[t.idCol], name = nameOf(t, row);
    const value = String(raw ?? '').trim();
    const bad = checkValue(table, col, value);
    if (bad) { out.errors.push(`${id} ${col}: ${bad}`); return false; }
    const cur = { value: row[col] ?? '', ...provOf(t, row, col) }, inc = { value, kind: src.kind, date: src.date };
    const who = pickWinner(cur, inc);
    const remember = () => { (state.prov[id] = state.prov[id] || {})[col] = { kind: src.kind, date: src.date, url: src.url }; };
    if (who === 'same') { if (pickWinner({ ...cur, value: '\u0000' }, inc) === 'incoming') remember(); return false; }
    if (who === 'current') {
      if (!isBlank(value)) { const note = conflictNote(col, inc, cur); addConflict(row, note); out.conflicts.push(`${id} ${note}`); }
      return false;
    }
    if (PRICE.has(col)) {
      const c = priceChange(cur.value, value, R.priceChangeHoldPct);
      if (!c.ok) {
        const h = confirmHeld(state.held[id]?.[col], value, src.date, R.confirmationsToAccept);
        if (!h.accept) {
          (state.held[id] = state.held[id] || {})[col] = h.held;
          out.held.push(`${id} ${name}: ${col} ${cur.value} to ${value} is a ${c.pct}% change. Kept ${cur.value}. It will be accepted if reported again on a later day.`);
          return false;
        }
      }
      if (state.held[id]) delete state.held[id][col];
      const drop = Number(cur.value) > 0 && Number(value) > 0 ? (Number(cur.value) - Number(value)) / Number(cur.value) * 100 : 0;
      if ((col === 'Listed price' || col === 'Price low') && drop >= (settings.alerts?.priceDropPct ?? 2)) out.events.push({ date: today, id, type: 'price drop', detail: `${col} fell from $${Number(cur.value).toLocaleString('en-US')} to $${Number(value).toLocaleString('en-US')}.` });
    }
    if (col === 'Builder' && isBlank(cur.value) && !isBlank(value)) out.events.push({ date: today, id, type: 'builder named', detail: `Builder named: ${value}.` });
    if (!isBlank(cur.value) && cur.kind !== inc.kind) addConflict(row, conflictNote(col, cur, inc));
    row[col] = value; remember();
    log(id, name, col, cur.value, value, src.link);
    return true;
  }
  function setStage(row, stage, date, reason, source) {
    const id = row['Lead ID'], old = row['Stage'];
    row['Stage'] = stage; row['Stage date'] = date;
    log(id, row['Name'], 'Stage', old, stage, source);
    if (stage === 'Selling' && ['Approved, not selling', 'Proposed'].includes(row['Kind'])) row['Kind'] = 'Selling now';
    if (stage === 'Selling' || stage === 'Lot listed') out.events.push({ date: today, id, type: 'sales open', detail: 'Sales are open.' });
    if (stage === 'Coming soon') out.events.push({ date: today, id, type: 'sales open', detail: 'An interest list or coming soon page is up.' });
    out.notes.push(`${id} ${row['Name']}: stage "${old || 'none'}" to "${stage}". ${reason}`);
  }
  const nextId = (t, table) => t.prefix + String(Math.max(0, ...table.rows.map(r => Number(String(r[t.idCol]).slice(t.prefix.length)) || 0)) + 1).padStart(3, '0');
  const clearAlertsFor = files => { const set = new Set(fileNumbers(files)); for (let i = alerts.length - 1; i >= 0; i--) if (alerts[i].id && set.has(squash(alerts[i].id))) alerts.splice(i, 1); };
  const touchEvidence = (id, date) => { if (!state.lastEvidence[id] || date > state.lastEvidence[id]) state.lastEvidence[id] = date; };

  function applyPlace(f, src) {
    const t = T.place; let m = matchExisting(f, leadIndex(), R);
    if (f.id && !m) return out.errors.push(`${f.id}: no such place.`);
    let row;
    if (!m) {
      const keep = shouldTrack(f);
      const label = f.name || (f.fileNumbers || []).join(', ') || f.address || 'Unnamed finding';
      if (!keep.track) {
        out.skipped.push(`${label}: not tracked. ${keep.reason}`);
        state.skipped.push({ date: today, name: label, files: fileNumbers(f.fileNumbers ?? []), reason: keep.reason }); state.skipped = state.skipped.slice(-200);
        clearAlertsFor(f.fileNumbers ?? []); return;
      }
      if (!f.name) return out.errors.push(`${label}: a new place needs a name.`);
      const st = f.evidence ? nextStage('', f.evidence, src.kind) : { stage: null, reason: `A new place needs evidence. Use one of: ${Object.keys(EVIDENCE).join(', ')}.` };
      if (!st.stage || st.stage === 'Stalled') return out.errors.push(`${label}: ${st.stage ? 'A new place cannot start as stalled.' : st.reason}`);
      const lots = Number(f.facts?.['Approved units'] ?? f.singleFamilyLots);
      const kind = st.stage === 'Lot listed' ? 'Lot for sale' : lots <= (settings.criteria?.smallSubdivisionMaxLots ?? 25) ? 'Small subdivision' : st.stage === 'Selling' ? 'Selling now' : ['Proposed', 'Rezoned or annexed'].includes(st.stage) ? 'Proposed' : 'Approved, not selling';
      row = Object.fromEntries(leads.header.map(h => [h, '']));
      Object.assign(row, {
        'Lead ID': nextId(t, leads), 'Name': f.name, 'Status': 'To look into', 'Kind': kind, 'Area': f.town || '', 'Town': f.town || '', 'Builder': 'Not announced', 'Views': 'Not stated', 'Source': src.link,
        'Stage': st.stage, 'Stage date': f.evidenceDate || src.date, 'County file and plan numbers': (f.fileNumbers || []).join('; '), 'Tax account IDs': (f.taxAccounts || []).join('; '),
        'Location query': f.address || '', 'Pipeline match': [...(f.fileNumbers || []), f.name.replace(/\([^)]*\)/g, '').trim()].join(';'),
        'Latitude': f.lat ?? '', 'Longitude': f.lon ?? '', 'Last checked': today,
      });
      leads.rows.push(row); out.added.push(`${row['Lead ID']} ${f.name} (${st.stage}). ${keep.reason}`);
      log(row['Lead ID'], f.name, 'New place', '', f.name, src.link);
      out.events.push({ date: today, id: row['Lead ID'], type: st.stage === 'Selling' || st.stage === 'Lot listed' ? 'sales open' : 'new place', detail: `New place at stage "${st.stage}".` });
      touchEvidence(row['Lead ID'], src.date);
      for (const [col, v] of Object.entries(f.facts || {})) setFact('place', row, col, v, src);
    } else {
      row = leads.rows.find(r => r['Lead ID'] === m.id); let changed = false;
      for (const [col, v] of Object.entries(f.facts || {})) changed = setFact('place', row, col, v, src) || changed;
      // Identifiers found later are added, never replaced.
      const have = new Set(fileNumbers(row['County file and plan numbers'])); const extra = (f.fileNumbers || []).filter(x => !have.has(squash(x)));
      if (extra.length) { const old = row['County file and plan numbers']; row['County file and plan numbers'] = [old, ...extra].filter(Boolean).join('; '); log(m.id, row['Name'], 'County file and plan numbers', old, row['County file and plan numbers'], src.link); changed = true; }
      if (f.evidence) {
        const st = nextStage(row['Stage'], f.evidence, src.kind);
        if (st.stage) { setStage(row, st.stage, f.evidenceDate || src.date, st.reason, src.link); changed = true; }
        else if (st.reason === 'Already at this stage.') changed = true;
        else out.notes.push(`${m.id} ${row['Name']}: ${st.reason}`);
      }
      if (changed) touchEvidence(m.id, f.evidenceDate || src.date);
      row['Last checked'] = today;
    }
    clearAlertsFor([row['County file and plan numbers'], ...(f.fileNumbers || [])].join(';'));
    out.checked++;
  }
  function applyListing(f, src) {
    const t = T.listing; const m = matchExisting({ ...f, name: f.address || '' }, listingIndex(), R);
    if (f.id && !m) return out.errors.push(`${f.id}: no such listing.`);
    const found = f.found !== false;
    if (!m) {
      if (!found) return;
      const label = f.address || f.community || 'Unnamed listing';
      const keep = shouldTrack({ ...f, singleFamilyLots: f.singleFamily === true ? 1 : f.singleFamily === false ? 0 : null });
      if (!keep.track) { out.skipped.push(`${label}: not tracked. ${keep.track === false && /lots is not stated/.test(keep.reason) ? 'It is not stated to be a single-family home or lot.' : keep.reason}`); return; }
      if (!f.community && !f.address) return out.errors.push('A new listing needs an address or a community.');
      const row = Object.fromEntries(listings.header.map(h => [h, '']));
      Object.assign(row, { 'Listing ID': nextId(t, listings), 'Subdivision or lead': f.community || String(f.address).split(',')[0], 'Address': f.address || '', 'Status': 'Listed', 'Confidence': 'High', 'Price covers': f.lotOnly ? 'Lot only' : 'Home and lot', 'Tax account ID': (f.taxAccounts || []).join('; '), 'Sources': src.link, 'Last updated': today });
      listings.rows.push(row); out.added.push(`${row['Listing ID']} ${label}`);
      log(row['Listing ID'], label, 'New home or lot', '', label, src.link);
      out.events.push({ date: today, id: row['Listing ID'], type: 'new place', detail: 'New home or lot for sale.' });
      for (const [col, v] of Object.entries(f.facts || {})) setFact('listing', row, col, v, src);
      out.checked++; return;
    }
    const row = listings.rows.find(r => r['Listing ID'] === m.id), id = m.id;
    // A second miss on the same day is the same check run twice, so it does not count.
    const repeat = !found && state.missDate[id] === today;
    const after = repeat ? { misses: state.misses[id], status: row['Status'] } : listingAfterCheck(row['Status'], state.misses[id], found, R.missesBeforeOffMarket);
    state.misses[id] = after.misses; if (!found) state.missDate[id] = today; else delete state.missDate[id];
    if (after.status !== row['Status']) { log(id, nameOf(t, row), 'Status', row['Status'], after.status, found ? src.link : RULE_SOURCE); out.notes.push(`${id} ${nameOf(t, row)}: ${after.status === 'Off the market' ? `not found on ${after.misses} checks in a row, so it is off the market` : 'found again, so it is listed again'}.`); row['Status'] = after.status; }
    if (found) for (const [col, v] of Object.entries(f.facts || {})) setFact('listing', row, col, v, src);
    row['Last updated'] = today; out.checked++;
  }
  function applyPlan(f, src) {
    const key = r => [r['Builder'], r['Community'], r['Plan']].map(squash).join('|');
    const want = { 'Builder': f.builder, 'Community': f.community, 'Plan': f.plan };
    if (!f.builder || !f.community || !f.plan) return out.errors.push('A plan needs builder, community and plan.');
    let row = plans.rows.find(r => key(r) === key(want)); const label = `${f.builder} ${f.plan} at ${f.community}`;
    if (!row) {
      row = Object.fromEntries(plans.header.map(h => [h, ''])); Object.assign(row, want, { 'Lead name': f.leadName || f.community, 'Home type': 'Single-family', 'Source': src.link });
      plans.rows.push(row); out.added.push(`Plan: ${label}`); log('', label, 'New builder plan', '', label, src.link);
    }
    for (const [col, raw] of Object.entries(f.facts || {})) {
      const value = String(raw ?? '').trim(); const bad = checkValue(plans, col, value);
      if (bad) { out.errors.push(`${label} ${col}: ${bad}`); continue; }
      if (row[col] === value) continue;
      if (PRICE.has(col)) {
        const c = priceChange(row[col], value, R.priceChangeHoldPct); const hid = 'plan:' + key(want);
        if (!c.ok) { const h = confirmHeld(state.held[hid]?.[col], value, src.date, R.confirmationsToAccept); if (!h.accept) { (state.held[hid] = state.held[hid] || {})[col] = h.held; out.held.push(`${label}: ${col} ${row[col]} to ${value} is a ${c.pct}% change. Kept ${row[col]}.`); continue; } }
        if (state.held[hid]) delete state.held[hid][col];
      }
      log('', label, col, row[col], value, src.link); row[col] = value;
    }
    row['Checked'] = today; out.checked++;
  }

  // Wider searches for places not tracked yet. Weekly and monthly, counted from when each was last done.
  const DISCOVER = {
    weekly: { days: 7, tasks: [
      'New single-family construction and lot listings in Frederick County up to the ceiling price in data/settings.json, especially ones that mention views.',
      'Frederick County Planning Commission agenda and staff reports for the newest meeting.',
      'City of Frederick Planning Commission agenda for the newest meeting.',
      'Each builder in data/plans.csv: plan list and starting prices at its community. Report changes as plan findings.'] },
    monthly: { days: 30, tasks: [
      'Frederick County "Development Review Projects" monthly list. Report every preliminary plan, final plat, combined plat or agricultural cluster plan that creates single-family lots.',
      'A newer edition of the county Residential Development Pipeline document.',
      'Town news for New Market, Middletown, Myersville, Thurmont, Walkersville and Brunswick.'] },
  };
  function markDone(names) { for (const n of names || []) if (DISCOVER[n]) state.discovery[n] = today; else out.errors.push(`"${n}" is not a search list. Use weekly or monthly.`); }

  function apply(findings) {
    findings.forEach((f, i) => {
      const where = `Finding ${i + 1}`;
      try {
        if (!['place', 'listing', 'plan'].includes(f.kind)) return out.errors.push(`${where}: kind must be place, listing or plan.`);
        const src = readSource(f); if (src.error) return out.errors.push(`${where} (${f.name || f.address || f.id || f.plan || f.kind}): ${src.error}`);
        ({ place: applyPlace, listing: applyListing, plan: applyPlan })[f.kind](f, src);
      } catch (e) { out.errors.push(`${where}: ${e.message}`); }
    });
    return out;
  }

  // Housekeeping that needs no research: county map changes, built out, stalled, and the next check date.
  function sweep() {
    const byFile = new Map(); for (const r of leads.rows) for (const n of fileNumbers([r['County file and plan numbers'], r['Pipeline match']].join(';'))) byFile.set(n, r);
    const COL = { 'Approved units changed on the county pipeline map': 'Approved units', 'Built or permitted units changed on the county pipeline map': 'Built or permitted' };
    for (let i = alerts.length - 1; i >= 0; i--) {
      const a = alerts[i]; const row = a.id ? byFile.get(squash(a.id)) : null; const m = /^(.*) to (.*)$/.exec(a.detail || '');
      const src = { kind: 'county', date: a.date || today, link: PIPELINE_SOURCE, url: PIPELINE_SOURCE.split('|')[1] };
      if (/changed on the county pipeline map$/.test(a.kind)) {
        if (row && m && COL[a.kind] && m[2] !== 'blank') { if (setFact('place', row, COL[a.kind], m[2], src)) touchEvidence(row['Lead ID'], src.date); }
        else if (row && m && /^Recorded lots/.test(a.kind) && !(Number(m[1]) > 0) && Number(m[2]) > 0) { const st = nextStage(row['Stage'], 'final plat recorded', 'county'); if (st.stage) setStage(row, st.stage, src.date, `The county pipeline map now shows ${m[2]} recorded lots.`, PIPELINE_SOURCE); touchEvidence(row['Lead ID'], src.date); }
        alerts.splice(i, 1); // a count change on a project that is not tracked needs no action
      } else if (/^Project removed/.test(a.kind) && !row) alerts.splice(i, 1);
      else if (/^New project/.test(a.kind) && (row || state.skipped.some(s => s.files.includes(squash(a.id || '-'))))) alerts.splice(i, 1);
    }
    // Ownership read from parcel records by scripts/enrich.mjs. Company names only.
    const owned = leads.rows.map(r => ({ r, own: enriched[r['Lead ID']]?.ownership })).filter(x => x.own?.entity);
    for (const { r, own } of owned) {
      const id = r['Lead ID']; const src = { kind: 'county', date: today, link: PARCEL_SOURCE, url: PARCEL_SOURCE.split('|')[1] };
      const sale = own.saleDate ? ` The parcel last changed hands on ${own.saleDate}${own.salePrice ? ' for $' + own.salePrice.toLocaleString('en-US') : ''}.` : '';
      const role = own.role === 'builder' ? 'builder' : own.role === 'developer' ? 'developer' : 'company';
      if (!String(r['Landowner or developer']).startsWith(own.entity) && setFact('place', r, 'Landowner or developer', `${own.entity} (${role}). In the MD iMAP property data, ${own.basis}.${sale}`, src)) touchEvidence(id, own.saleDate && own.saleDate > (state.lastEvidence[id] || '') ? own.saleDate : state.lastEvidence[id] || today);
      if (!isBlank(r['Builder'])) continue;
      const peers = owned.filter(x => x.r !== r && x.own.entity === own.entity && !isBlank(x.r['Builder'])).map(x => ({ name: x.r['Name'], builder: x.r['Builder'] }));
      const guess = inferBuilder(own, peers);
      if (!guess || guess.name === r['Likely builder'] || !(isBlank(r['Likely builder']) || moreConfident(guess.confidence, r['Likely builder confidence']))) continue;
      log(id, r['Name'], 'Likely builder', r['Likely builder'], `${guess.name} (${guess.confidence.toLowerCase()} confidence)`, PARCEL_SOURCE);
      Object.assign(r, { 'Likely builder': guess.name, 'Likely builder confidence': guess.confidence, 'Likely builder basis': guess.basis });
      if (guess.confidence === 'High') out.events.push({ date: today, id, type: 'builder named', detail: `The land is held by ${own.entity}, which builds as ${guess.name}.` });
      out.notes.push(`${id} ${r['Name']}: likely builder ${guess.name}, ${guess.confidence.toLowerCase()} confidence.`);
    }
    for (const r of leads.rows) {
      const id = r['Lead ID']; if (r['Stage'] === 'Builder only') { r['Next check'] = ''; continue; }
      if (!state.lastEvidence[id]) state.lastEvidence[id] = [r['Stage date'], r['Last checked']].filter(isDate).sort().pop() || today;
      if (!['Sold out', 'Stalled'].includes(r['Stage']) && isBuiltOut(r['Approved units'], r['Built or permitted'])) setStage(r, 'Sold out', today, `Built or permitted homes (${r['Built or permitted']}) equal approved homes (${r['Approved units']}).`, RULE_SOURCE);
      else if (isStalled(r['Stage'], state.lastEvidence[id], today, R.stalledAfterMonths)) setStage(r, 'Stalled', today, `No new evidence since ${state.lastEvidence[id]}.`, RULE_SOURCE);
      r['Next check'] = nextCheck(r['Stage'], r['Last checked'] || today, R.checkEveryDays);
    }
    // Timing: replace a guessed range with a measured one once enough projects have reached their first permit.
    const lag = settings.timing?.monthsToFirstSales || {}; const samples = timingSamples(leads.rows, history, [...changelog, ...out.changes]);
    for (const [stage, guess] of Object.entries(lag)) {
      const c = calibrate(guess, samples[stage], R.timingMinSamples);
      if (!c.measured || (c.range[0] === guess[0] && c.range[1] === guess[1])) continue;
      log('', 'Model settings', `timing.monthsToFirstSales.${stage}`, guess.join(' to '), c.range.join(' to '), RULE_SOURCE);
      lag[stage] = c.range; (settings.timing.measured = settings.timing.measured || {})[stage] = { projects: c.n, asOf: today }; out.settingsChanged = true;
      out.notes.push(`Timing for "${stage}" is now measured from ${c.n} projects: ${c.range.join(' to ')} months.`);
    }
    for (const r of listings.rows) r['Next check'] = nextCheck(r['Status'], r['Last updated'] || today, R.checkEveryDays);
    return out;
  }

  // What the research step should look at today. The rules choose; the researcher only gathers.
  function due() {
    const ASK = {
      'Listed': 'Is it still for sale, and at what price? Report found true or false.', 'Pending': 'Did it sell or come back? Report found true or false and the status.',
      'Coming soon': 'Have sales opened? Are prices or plans published?', 'Plat filed': 'Is a builder named? Any interest list or site work?', 'Site work started': 'Is a builder named? Any interest list or coming soon page?',
      'Selling': 'Current price range, homes left, and any new phase.', 'Lot listed': 'Is the lot still for sale, and at what price?',
      'Preliminary plan approved': 'Any final plat filed or builder named?', 'Approved, stage unknown': 'Any plan, plat or builder news?',
      'Proposed': 'Any county filing, hearing or decision?', 'Rezoned or annexed': 'Any preliminary plan filed?', 'Preliminary plan filed': 'Any hearing, approval, expiry or withdrawal?',
      'Sold out': 'Any new phase or resale of lots?', 'Stalled': 'Any new filing or news?', 'Off the market': 'Is it listed again?', 'Sold': 'No action unless it is listed again.',
    };
    const items = [];
    const push = (t, r) => { const stage = r[t.stageCol]; if (stage === 'Builder only' || !isDue(r['Next check'], today)) return;
      const every = checkEveryDays(stage, R.checkEveryDays), late = (Date.parse(today) - Date.parse(r['Next check'] || today)) / 86400000;
      items.push({ id: r[t.idCol], kind: t === T.place ? 'place' : 'listing', name: nameOf(t, r), stage, ask: ASK[stage] || 'Anything new?', lastChecked: r[t.stamp], sources: r[t.sourceCol], _rank: late / every + (enriched[r[t.idCol]]?.fit?.score ?? 0) / 100 }); };
    for (const r of listings.rows) push(T.listing, r);
    for (const r of leads.rows) push(T.place, r);
    items.sort((a, b) => b._rank - a._rank);
    const limit = R.maxChecksPerRun ?? 25;
    const discover = Object.entries(DISCOVER).filter(([n, d]) => !state.discovery[n] || (Date.parse(today) - Date.parse(state.discovery[n])) / 86400000 >= d.days).map(([n, d]) => ({ list: n, lastDone: state.discovery[n] || 'never', tasks: d.tasks }));
    return {
      discover,
      research: alerts.filter(a => /^New project|^Project removed/.test(a.kind)).map(a => ({ name: a.name, fileNumber: a.id, ask: /^New/.test(a.kind) ? 'New on the county pipeline map. Report it as a place finding with its file number, county, singleFamilyLots, ageRestricted and townhomeOnly.' : 'Removed from the county pipeline map. Check if it is built out and report evidence "sold out" if so.', detail: a.detail })),
      check: items.slice(0, limit).map(({ _rank, ...x }) => x), waiting: Math.max(0, items.length - limit),
    };
  }
  return { apply, sweep, due, markDone, out };
}
