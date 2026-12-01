import test from 'node:test'; import assert from 'node:assert/strict';
import { priceChange, pinMove, rowCounts, confirmHeld } from './believable.mjs';
test('a price change up to 25% is believable', () => { assert.ok(priceChange(1000000, 1250000).ok); assert.ok(priceChange(1000000, 750000).ok); });
test('a price change over 25% is held back', () => { assert.ok(!priceChange(1000000, 1260000).ok); assert.ok(!priceChange('999900', '99990').ok); });
test('a first price is always believable', () => assert.ok(priceChange('', 900000).ok));
test('a pin move over 1 km is held back', () => { assert.ok(pinMove({ lat: 39.4, lon: -77.4 }, { lat: 39.405, lon: -77.4 }).ok); assert.ok(!pinMove({ lat: 39.4, lon: -77.4 }, { lat: 39.42, lon: -77.4 }).ok); });
test('a first pin is always believable', () => assert.ok(pinMove(null, { lat: 39.4, lon: -77.4 }).ok));
test('a drop in row counts is caught', () => { assert.deepEqual(rowCounts({ leads: 53, listings: 15 }, { leads: 52, listings: 16 }), { ok: false, dropped: ['leads'] }); assert.ok(rowCounts({ leads: 53 }, { leads: 54 }).ok); });
test('a held value is accepted when reported again on a later day', () => {
  const first = confirmHeld(undefined, 700000, '2026-12-01'); assert.equal(first.accept, false);
  assert.equal(confirmHeld(first.held, 700000, '2026-12-01').accept, false); // same day does not count twice
  assert.equal(confirmHeld(first.held, 705000, '2026-12-02').accept, true);
  assert.equal(confirmHeld(first.held, 900000, '2026-12-02').accept, false); // a different value starts over
});
