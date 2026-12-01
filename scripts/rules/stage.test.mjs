import test from 'node:test'; import assert from 'node:assert/strict';
import { nextStage, EVIDENCE, STAGES } from './stage.mjs';
test('every kind of evidence leads to a known stage', () => { for (const e of Object.values(EVIDENCE)) assert.ok(e.stage === 'Stalled' || STAGES.some(s => s.stage === e.stage)); });
test('evidence moves a stage forward', () => assert.equal(nextStage('Preliminary plan filed', 'preliminary plan approved', 'county').stage, 'Preliminary plan approved'));
test('a stage can skip ahead', () => assert.equal(nextStage('Rezoned or annexed', 'sales open', 'builder').stage, 'Selling'));
test('a stage never moves back on ordinary evidence', () => assert.equal(nextStage('Plat filed', 'preliminary plan filed', 'county').stage, null));
test('the same stage is no change', () => assert.equal(nextStage('Plat filed', 'final plat recorded', 'county').reason, 'Already at this stage.'));
test('expiry or withdrawal in a county record stalls it', () => {
  assert.equal(nextStage('Preliminary plan approved', 'plan expired', 'county').stage, 'Stalled');
  assert.equal(nextStage('Preliminary plan filed', 'application withdrawn', 'county').stage, 'Stalled');
});
test('news cannot prove a plat or an expiry', () => {
  assert.equal(nextStage('Preliminary plan approved', 'final plat filed', 'news').stage, null);
  assert.equal(nextStage('Preliminary plan approved', 'plan expired', 'news').stage, null);
});
test('a listing site cannot prove a county approval, but can prove sales', () => {
  assert.equal(nextStage('Proposed', 'preliminary plan approved', 'listing').stage, null);
  assert.equal(nextStage('Coming soon', 'sales open', 'listing').stage, 'Selling');
});
test('a stalled place comes back on any new evidence', () => assert.equal(nextStage('Stalled', 'preliminary plan filed', 'county').stage, 'Preliminary plan filed'));
test('"Approved, stage unknown" can become the more exact approved stage', () => assert.equal(nextStage('Approved, stage unknown', 'preliminary plan approved', 'county').stage, 'Preliminary plan approved'));
test('unknown evidence is refused with the list of names', () => assert.match(nextStage('Proposed', 'a rumour', 'news').reason, /not a known kind of evidence/));
test('a new place takes the stage its evidence proves', () => assert.equal(nextStage('', 'proposal', 'news').stage, 'Proposed'));
test('builder rows have no stage', () => assert.equal(nextStage('Builder only', 'sales open', 'builder').stage, null));
