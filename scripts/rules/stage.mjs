// Decision: what stage is it in?
// Each stage needs a named piece of evidence from a source that can prove it.
// Stages only move forward, unless a county record shows the plan expired or was withdrawn.
export const STAGES = [
  { stage: 'Proposed', rank: 0 }, { stage: 'Rezoned or annexed', rank: 1 }, { stage: 'Preliminary plan filed', rank: 2 },
  { stage: 'Preliminary plan approved', rank: 3 }, { stage: 'Approved, stage unknown', rank: 3 }, { stage: 'Plat filed', rank: 4 },
  { stage: 'Site work started', rank: 5 }, { stage: 'Coming soon', rank: 6 }, { stage: 'Selling', rank: 7 }, { stage: 'Lot listed', rank: 7 }, { stage: 'Sold out', rank: 8 },
];
export const EVIDENCE = {
  'proposal': { stage: 'Proposed', from: ['county', 'builder', 'listing', 'news'] },
  'rezoning approved': { stage: 'Rezoned or annexed', from: ['county', 'news'] },
  'annexation approved': { stage: 'Rezoned or annexed', from: ['county', 'news'] },
  'preliminary plan filed': { stage: 'Preliminary plan filed', from: ['county'] },
  'preliminary plan approved': { stage: 'Preliminary plan approved', from: ['county'] },
  'listed as approved': { stage: 'Approved, stage unknown', from: ['county'] },
  'final plat filed': { stage: 'Plat filed', from: ['county'] },
  'final plat recorded': { stage: 'Plat filed', from: ['county'] },
  'site work': { stage: 'Site work started', from: ['county', 'builder', 'news'] },
  'interest list': { stage: 'Coming soon', from: ['builder', 'listing'] },
  'sales open': { stage: 'Selling', from: ['builder', 'listing'] },
  'lot listed': { stage: 'Lot listed', from: ['builder', 'listing'] },
  'sold out': { stage: 'Sold out', from: ['county', 'builder', 'listing'] },
  'plan expired': { stage: 'Stalled', from: ['county'], back: true },
  'application withdrawn': { stage: 'Stalled', from: ['county'], back: true },
};
const rank = s => STAGES.find(x => x.stage === s)?.rank;

// Returns { stage, reason } when the stage should change, or { stage: null, reason } when it should not.
export function nextStage(current, evidence, sourceKind) {
  const e = EVIDENCE[evidence];
  if (!e) return { stage: null, reason: `"${evidence}" is not a known kind of evidence. Use one of: ${Object.keys(EVIDENCE).join(', ')}.` };
  if (!e.from.includes(sourceKind)) return { stage: null, reason: `"${evidence}" needs a ${e.from.join(' or ')} source. This source is ${sourceKind}.` };
  if (current === 'Builder only') return { stage: null, reason: 'Builder rows have no stage.' };
  if (e.stage === current) return { stage: null, reason: 'Already at this stage.' };
  if (e.back) return { stage: 'Stalled', reason: `County record shows: ${evidence}.` };
  if (!current || current === 'Stalled') return { stage: e.stage, reason: `Evidence: ${evidence}.` };
  const from = rank(current), to = rank(e.stage);
  if (from == null) return { stage: null, reason: `Current stage "${current}" is not one the rules know.` };
  if (to > from || (to === from && current === 'Approved, stage unknown')) return { stage: e.stage, reason: `Evidence: ${evidence}.` };
  return { stage: null, reason: `Stages only move forward. It stays at "${current}".` };
}
