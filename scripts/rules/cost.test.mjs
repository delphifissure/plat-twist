import test from 'node:test'; import assert from 'node:assert/strict';
import { siteCost, serviceCategory, isPublic } from './cost.mjs';
const blank = { drivewayPerFt: null, well: null, septic: null, publicWaterTap: 7489, publicSewerTap: 9755, powerExtensionPerFt: null, clearingPerWoodedAcre: null, countyImpactFeeSingleFamily: 20111 };
test('service categories are read from the county codes', () => { assert.equal(serviceCategory('W-1'), '1'); assert.equal(serviceCategory('S-3 Dev'), '3'); assert.equal(serviceCategory('NPS'), 'NPS'); assert.equal(serviceCategory('PS'), 'PS'); assert.equal(serviceCategory(''), 'NPS'); assert.equal(serviceCategory(null), 'NPS'); });
test('public service means connected or due within 3 years', () => { assert.ok(isPublic('W-1')); assert.ok(isPublic('S-3')); assert.ok(!isPublic('W-4')); assert.ok(!isPublic('S-5')); assert.ok(!isPublic('PS')); assert.ok(!isPublic('NPS')); });
test('a site on public water and sewer adds the impact fee and both connection fees', () => {
  const c = siteCost({ waterType: 'W-1', sewerType: 'S-1', roadFt: 80, canopyPct: 0, acres: 0.2 }, blank);
  assert.equal(c.total, 20111 + 7489 + 9755); assert.equal(c.items.length, 3); assert.ok(!c.complete); assert.ok(c.missing.some(m => m.startsWith('Driveway')));
});
test('a rural site lists well and septic as not included while those inputs are blank', () => {
  const c = siteCost({ waterType: null, sewerType: 'NPS', roadFt: 400, canopyPct: 50, acres: 30 }, blank);
  assert.equal(c.total, 20111); assert.deepEqual(c.missing.slice(0, 2), ['Well', 'Septic system']); assert.ok(c.missing.includes('Clearing trees for a one-acre house site'));
});
test('every input filled in gives a complete estimate', () => {
  const c = siteCost({ waterType: 'NPS', sewerType: 'NPS', roadFt: 400, canopyPct: 50, acres: 30 }, { ...blank, drivewayPerFt: 30, well: 10000, septic: 20000, powerExtensionPerFt: 25, clearingPerWoodedAcre: 6000 });
  assert.ok(c.complete); assert.equal(c.total, 20111 + 10000 + 20000 + 12000 + 10000 + 3000);
});
test('a blank input is never counted as zero', () => assert.equal(siteCost({ waterType: 'W-1', sewerType: 'S-1', roadFt: 50 }, { ...blank, publicWaterTap: null }).items.some(i => /water/.test(i.label)), false));
