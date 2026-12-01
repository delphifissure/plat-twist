import test from 'node:test'; import assert from 'node:assert/strict';
import { parseMarks, toggleMark } from './marks-core.mjs';
test('a mark is set, switched and cleared', () => {
  let m = toggleMark({}, 'L-001', 'fav'); assert.deepEqual(m, { 'L-001': 'fav' });
  m = toggleMark(m, 'L-001', 'out'); assert.deepEqual(m, { 'L-001': 'out' });
  m = toggleMark(m, 'L-001', 'out'); assert.deepEqual(m, {});
});
test('toggling does not change the object it was given', () => { const a = { 'L-001': 'fav' }; toggleMark(a, 'L-001', 'fav'); assert.deepEqual(a, { 'L-001': 'fav' }); });
test('bad stored text gives no marks', () => { for (const t of [null, '', 'not json', '[1,2]', '"x"', 'null']) assert.deepEqual(parseMarks(t), {}); });
test('unknown values are dropped', () => assert.deepEqual(parseMarks('{"L-001":"fav","L-002":"maybe","L-003":"out"}'), { 'L-001': 'fav', 'L-003': 'out' }));
