// Decision: how long from each stage to the first homes?
// The starting numbers in data/settings.json are guesses. This replaces a guess with a measurement once enough tracked
// projects have gone from that stage to their first building permit on the county pipeline map.
// The county publishes no past editions of the pipeline, so the record starts when this service started watching it.
import { monthsBetween, isDate, fileNumbers, squash } from './text.mjs';

// Updates the record of when each county pipeline project first showed recorded lots and first showed permits.
// A date is written only when the change is seen happen. A project first seen with permits already has no date.
export function recordPipeline(history, features, today) {
  for (const f of features) {
    const id = f.attrs?.SUBDIVID; if (!id) continue;
    const lots = Number(f.attrs.B_RecordedLots) || 0, permits = Number(f.attrs.C_DevelopedOrPermittedUnits) || 0;
    const h = history[id];
    if (!h) { history[id] = { name: String(f.attrs.Subdivision || '').trim(), firstSeen: today, lotsAtFirstSeen: lots, permitsAtFirstSeen: permits, firstRecorded: null, firstPermit: null }; continue; }
    if (!h.firstRecorded && h.lotsAtFirstSeen === 0 && lots > 0) h.firstRecorded = today;
    if (!h.firstPermit && h.permitsAtFirstSeen === 0 && permits > 0) h.firstPermit = today;
  }
  return history;
}
// One sample per place and stage: months from the day it entered the stage to its first permit.
export function timingSamples(leads, history, changelog) {
  const out = {};
  for (const l of leads) {
    const ids = fileNumbers([l['County file and plan numbers'], l['Pipeline match']].join(';'));
    const h = Object.entries(history).find(([id]) => ids.includes(squash(id)))?.[1]; if (!h?.firstPermit) continue;
    const entered = {}; // stage -> first date it was entered
    for (const c of changelog) if (c.ID === l['Lead ID'] && c['What changed'] === 'Stage' && isDate(c.Date) && !entered[c.To]) entered[c.To] = c.Date;
    if (isDate(l['Stage date'])) entered[l['Stage']] = entered[l['Stage']] && entered[l['Stage']] < l['Stage date'] ? entered[l['Stage']] : l['Stage date'];
    for (const [stage, date] of Object.entries(entered)) if (date <= h.firstPermit) (out[stage] = out[stage] || []).push(monthsBetween(date, h.firstPermit));
  }
  return out;
}
const quantile = (sorted, q) => { const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo); };
// With enough samples the range is the middle half of what was measured. With too few the guess stays.
export function calibrate(guess, samples = [], minSamples = 8) {
  if (samples.length < minSamples) return { range: guess, measured: false, n: samples.length };
  const s = [...samples].sort((a, b) => a - b);
  return { range: [Math.round(quantile(s, 0.25)), Math.max(Math.round(quantile(s, 0.75)), Math.round(quantile(s, 0.25)) + 1)], measured: true, n: s.length };
}
