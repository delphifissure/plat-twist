import test from 'node:test'; import assert from 'node:assert/strict';
import { indexRow, matchExisting } from './match.mjs';
import { fileNumbers, taxAccounts, streetAddress, namesSimilar } from './text.mjs';

const rows = [
  indexRow({ id: 'L-011', files: 'S-1167; PP276644; SP277237 (townhouses);S-1167;Casey', accounts: '09-242341', addresses: ['6102 Green Valley Rd, New Market, MD 21774'], name: 'Cherry Run (Casey PUD)', lat: 39.40, lon: -77.28 }),
  indexRow({ id: 'L-006', files: 'Pipeline FR30 (Summers Farm)', name: 'Summervale (Summers Farm)', lat: 39.45, lon: -77.45 }),
  indexRow({ id: 'L-045', addresses: ['Mountain Church Rd, Middletown, MD 21769'], name: '0 Mountain Church Rd' }),
];
test('text helpers read file numbers, accounts and addresses', () => {
  assert.deepEqual(fileNumbers('S-1167; PP276644 (expired); Pipeline FR30 (Plat 13)'), ['S1167', 'PP276644', 'FR30']);
  assert.deepEqual(fileNumbers('R-14-04; pipeline R1404'), ['R1404']);
  assert.deepEqual(taxAccounts('09-242341; 1113301247'), ['09242341', '13301247']);
  assert.equal(streetAddress('8785 Helleber Spring Circle, Frederick, MD 21701'), '8785 HELLEBER SPRING CIR');
  assert.equal(streetAddress('0 Mountain Church Rd, Middletown'), '');
  assert.equal(streetAddress('Jesse Smith Rd, Frederick, MD'), '');
});
test('county file number matches first', () => assert.deepEqual(matchExisting({ fileNumbers: ['pp-276644'], name: 'Something else' }, rows), { id: 'L-011', how: 'county file number' }));
test('tax account matches when no file number does', () => assert.equal(matchExisting({ taxAccounts: ['09242341'] }, rows).how, 'tax account'));
test('street address matches after spelling is tidied', () => assert.equal(matchExisting({ address: '6102 Green Valley Road, New Market MD' }, rows).how, 'street address'));
test('a similar name matches only within 300 m', () => {
  assert.equal(matchExisting({ name: 'Summers Farm', lat: 39.4505, lon: -77.4505 }, rows).id, 'L-006');
  assert.equal(matchExisting({ name: 'Summers Farm', lat: 39.47, lon: -77.45 }, rows), null);
});
test('the same name matches with no location', () => assert.equal(matchExisting({ name: 'Cherry Run' }, rows).how, 'same name'));
test('something new matches nothing', () => assert.equal(matchExisting({ name: 'Oak Hollow', fileNumbers: ['S-9999'], address: '1 Nowhere Ln' }, rows), null));
test('a street with no house number is not an address match', () => assert.equal(matchExisting({ address: 'Mountain Church Rd, Middletown, MD' }, rows), null));
test('an ID that does not exist matches nothing', () => assert.equal(matchExisting({ id: 'L-999' }, rows), null));
test('name similarity ignores filler words', () => { assert.ok(namesSimilar('The Ridges at Long Branch', 'Ridges Long Branch')); assert.ok(!namesSimilar('Mill Creek', 'Mill Pond Estates')); });
