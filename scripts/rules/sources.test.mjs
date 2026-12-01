import test from 'node:test'; import assert from 'node:assert/strict';
import { sourceKind, pickWinner, conflictNote } from './sources.mjs';
test('the kind of source comes from the web address', () => {
  assert.equal(sourceKind('https://www.frederickcountymd.gov/DocumentCenter/View/1'), 'county');
  assert.equal(sourceKind('https://fcgis.frederickcountymd.gov/x', 'news'), 'county');
  assert.equal(sourceKind('https://www.zillow.com/homedetails/1', 'builder'), 'listing');
  assert.equal(sourceKind('https://www.fredericknewspost.com/a', 'county'), 'news');
  assert.equal(sourceKind('https://www.drbhomes.com/x', 'builder'), 'builder');
  assert.equal(sourceKind('https://someblog.example/x'), 'news');
  assert.equal(sourceKind('https://sdat.dat.maryland.gov/RealProperty/'), 'forbidden');
  assert.equal(sourceKind('not a url'), null);
});
const c = (value, kind, date) => ({ value, kind, date });
test('county beats builder, builder beats listing, listing beats news', () => {
  assert.equal(pickWinner(c('A', 'builder', '2026-12-01'), c('B', 'county', '2026-01-01')), 'incoming');
  assert.equal(pickWinner(c('A', 'builder', '2026-01-01'), c('B', 'listing', '2026-12-01')), 'current');
  assert.equal(pickWinner(c('A', 'news', '2026-12-01'), c('B', 'listing', '2026-01-01')), 'incoming');
});
test('within a tier the newest wins', () => {
  assert.equal(pickWinner(c('A', 'listing', '2026-11-01'), c('B', 'listing', '2026-12-01')), 'incoming');
  assert.equal(pickWinner(c('A', 'listing', '2026-12-01'), c('B', 'listing', '2026-11-01')), 'current');
});
test('any value beats a blank or "Not announced"', () => {
  assert.equal(pickWinner(c('Not announced', 'county', '2026-12-01'), c('DRB Homes', 'news', '2026-01-01')), 'incoming');
  assert.equal(pickWinner(c('DRB Homes', 'news', '2026-01-01'), c('Not found', 'county', '2026-12-01')), 'current');
});
test('equal values are the same', () => assert.equal(pickWinner(c('A', 'news', ''), c('A', 'county', '2026-12-01')), 'same'));
test('the losing value is described in plain words', () => assert.equal(conflictNote('Builder', c('X Homes', 'news', '2026-12-01'), c('Y Homes', 'county', '2026-11-01')), 'Builder: "X Homes" from news 2026-12-01 lost to "Y Homes" from county record 2026-11-01'));
