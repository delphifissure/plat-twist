import test from 'node:test'; import assert from 'node:assert/strict';
import { recordPipeline, timingSamples, calibrate } from './timing.mjs';
const feat = (id, lots, permits) => ({ attrs: { SUBDIVID: id, Subdivision: 'X', B_RecordedLots: lots, C_DevelopedOrPermittedUnits: permits } });
test('first lots and first permits are dated only when the change is seen', () => {
  const h = recordPipeline({}, [feat('S-1', 0, 0), feat('S-2', 40, 12)], '2026-12-01');
  recordPipeline(h, [feat('S-1', 30, 0), feat('S-2', 40, 20)], '2027-03-01'); recordPipeline(h, [feat('S-1', 30, 4)], '2027-09-01'); recordPipeline(h, [feat('S-1', 30, 9)], '2027-10-01');
  assert.equal(h['S-1'].firstRecorded, '2027-03-01'); assert.equal(h['S-1'].firstPermit, '2027-09-01');
  assert.equal(h['S-2'].firstPermit, null); // already had permits when first seen, so the date is not known
});
test('samples count months from entering a stage to the first permit', () => {
  const leads = [{ 'Lead ID': 'L-001', 'County file and plan numbers': 'S-100', 'Pipeline match': '', Stage: 'Selling', 'Stage date': '2027-10-01' }];
  const log = [{ ID: 'L-001', 'What changed': 'Stage', To: 'Plat filed', Date: '2027-03-01' }, { ID: 'L-001', 'What changed': 'Builder', To: 'X', Date: '2027-01-01' }];
  assert.deepEqual(timingSamples(leads, { 'S-100': { firstPermit: '2027-09-01' } }, log), { 'Plat filed': [6] });
  assert.deepEqual(timingSamples(leads, { 'S-100': { firstPermit: null } }, log), {});
});
test('too few samples keep the guess', () => assert.deepEqual(calibrate([6, 18], [5, 7, 9]), { range: [6, 18], measured: false, n: 3 }));
test('enough samples give the middle half of what was measured', () => { const c = calibrate([6, 18], [4, 5, 6, 7, 8, 9, 10, 11, 30]); assert.ok(c.measured); assert.deepEqual(c.range, [6, 10]); assert.equal(c.n, 9); });
test('a measured range is never zero wide', () => assert.deepEqual(calibrate([6, 18], Array(8).fill(7)).range, [7, 8]));
