import test from 'node:test'; import assert from 'node:assert/strict';
import { mailKey, careOfCompany, findEntity, inferBuilder, moreConfident } from './builder.mjs';
const entities = [
  { Entity: 'Elm Street Communities Inc', Role: 'developer', Builder: '', 'Name match': 'ELM STREET', 'Mailing address key': '1355 BEVERLY RD|22101' },
  { Entity: 'NVR Inc', Role: 'builder', Builder: 'NVHomes or Ryan Homes', 'Name match': 'NVR', 'Mailing address key': '' },
];
test('mailing addresses compare equal across spellings of the suite', () => {
  const k = '1355 BEVERLY RD|22101';
  assert.equal(mailKey(['1355 BEVERLY RD', 'STE 240'], '22101'), k); assert.equal(mailKey(['1355 BEVERLY RD STE 240', null], '22101'), k);
  assert.equal(mailKey(['C/O ELM STREET COMMUNITIES INC', '1355 BEVERLY RD #240'], '22101-1234'), k); assert.equal(mailKey(['C/O 126 WEST THIRD ST'], '21701'), '126 WEST THIRD ST|21701');
  assert.equal(mailKey(['PO BOX 12'], '21701'), '');
});
test('a care-of line gives a company and never a person', () => {
  assert.equal(careOfCompany(['C/O ELM STREET COMMUNITIES INC', '1355 BEVERLY RD #240']), 'ELM STREET COMMUNITIES INC');
  assert.equal(careOfCompany(['C/O JOHN SMITH', '5724 INDUSTRY LN']), ''); assert.equal(careOfCompany(['C/O 126 WEST THIRD ST']), ''); assert.equal(careOfCompany(['10865 PLEASANT WALK RD']), '');
});
test('an owner is found by company name, then by office address', () => {
  assert.equal(findEntity({ company: 'ELM STREET COMMUNITIES INC', key: '' }, entities).entity, 'Elm Street Communities Inc');
  assert.equal(findEntity({ company: '', key: '1355 BEVERLY RD|22101' }, entities).role, 'developer');
  assert.equal(findEntity({ company: 'OAK LAND HOLDINGS LLC', key: '' }, entities).entity, 'Oak Land Holdings LLC');
  assert.equal(findEntity({ company: '', key: '15433 OAK ORCHARD RD|21776' }, entities), null);
});
test('land owned by a builder gives that builder with high confidence', () => { const r = inferBuilder(findEntity({ company: 'NVR INC' }, entities)); assert.equal(r.name, 'NVHomes or Ryan Homes'); assert.equal(r.confidence, 'High'); });
test('land owned by a developer points to the builders at its other places, with medium confidence', () => {
  const r = inferBuilder(findEntity({ key: '1355 BEVERLY RD|22101' }, entities), [{ name: 'Westridge', builder: 'NVHomes and Ryan Homes' }, { name: 'Creekside', builder: 'NVHomes' }]);
  assert.equal(r.name, 'NVHomes or Ryan Homes'); assert.equal(r.confidence, 'Medium'); assert.match(r.basis, /Westridge and Creekside/); assert.match(r.basis, /No record names a builder/);
});
test('a developer with no other tracked places gives no guess', () => assert.equal(inferBuilder(findEntity({ key: '1355 BEVERLY RD|22101' }, entities), []), null));
test('no known owner gives no guess', () => assert.equal(inferBuilder(null, [{ name: 'X', builder: 'Y' }]), null));
test('confidence is ordered', () => { assert.ok(moreConfident('High', 'Medium')); assert.ok(moreConfident('Low', '')); assert.ok(!moreConfident('Medium', 'Medium')); });
