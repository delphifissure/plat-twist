import test from 'node:test'; import assert from 'node:assert/strict';
import { nextCheck, isDue, checkEveryDays } from './schedule.mjs';
test('close to selling is checked every day', () => { for (const s of ['Listed', 'Pending', 'Coming soon', 'Plat filed', 'Site work started']) assert.equal(checkEveryDays(s), 1); });
test('approved is checked every week', () => { for (const s of ['Preliminary plan approved', 'Approved, stage unknown', 'Selling']) assert.equal(checkEveryDays(s), 7); });
test('early proposals are checked every month', () => { for (const s of ['Proposed', 'Rezoned or annexed', 'Preliminary plan filed']) assert.equal(checkEveryDays(s), 30); });
test('the next check date is the last check plus the interval', () => { assert.equal(nextCheck('Selling', '2026-12-01'), '2026-12-08'); assert.equal(nextCheck('Proposed', '2026-12-15'), '2027-01-14'); });
test('settings can change an interval', () => assert.equal(nextCheck('Selling', '2026-12-01', { Selling: 3 }), '2026-12-04'));
test('a row is due on or after its date, or when it has none', () => { assert.ok(isDue('2026-12-01', '2026-12-01')); assert.ok(!isDue('2026-12-02', '2026-12-01')); assert.ok(isDue('', '2026-12-01')); });
