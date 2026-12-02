import test from 'node:test'; import assert from 'node:assert/strict';
import { insideParcel, splitTrees, treesAgainstView } from './trees.mjs';
const square = [[[-77.401, 39.399], [-77.399, 39.399], [-77.399, 39.401], [-77.401, 39.401], [-77.401, 39.399]]];
const hole = [...square, [[-77.4005, 39.3995], [-77.3995, 39.3995], [-77.3995, 39.4005], [-77.4005, 39.4005], [-77.4005, 39.3995]]];
test('a point is inside or outside a parcel', () => { assert.ok(insideParcel(39.4, -77.4, square)); assert.ok(!insideParcel(39.4, -77.39, square)); assert.ok(!insideParcel(39.402, -77.4, square)); });
test('a hole in a parcel is outside it', () => { assert.ok(!insideParcel(39.4, -77.4, hole)); assert.ok(insideParcel(39.3992, -77.4008, hole)); });
const line = [{ lat: 39.4, lon: -77.4005, cover: 100 }, { lat: 39.4, lon: -77.3995, cover: 80 }, { lat: 39.4, lon: -77.398, cover: 60 }, { lat: 39.4, lon: -77.397, cover: 0 }];
test('trees on the parcel are counted as cleared, trees beyond are not', () => {
  const s = splitTrees(line, square); assert.equal(s.todayPct, 60); assert.equal(s.clearedPct, 15); assert.equal(s.onParcelPct, 50); assert.equal(treesAgainstView(s), 15);
});
test('with no parcel outline today\'s cover is used', () => { const s = splitTrees(line, null); assert.equal(s.clearedPct, null); assert.equal(treesAgainstView(s), 60); });
test('a wooded view beyond the parcel stays wooded', () => assert.equal(splitTrees([{ lat: 39.4, lon: -77.39, cover: 90 }], square).clearedPct, 90));
test('no canopy data gives no answer', () => { assert.equal(splitTrees([{ lat: 39.4, lon: -77.4, cover: NaN }], square), null); assert.equal(treesAgainstView(null), null); });
