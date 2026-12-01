import test from 'node:test'; import assert from 'node:assert/strict';
import { worthAlert } from './alert.mjs';
const cfg = { minFit: 60, highViewScore: 70 };
test('sales opening at a good fit is an alert', () => assert.ok(worthAlert({ type: 'sales open' }, { fit: 75, viewScore: 50 }, cfg).alert));
test('a builder being named and a price drop are alerts', () => { assert.ok(worthAlert({ type: 'builder named' }, { fit: 60 }, cfg).alert); assert.ok(worthAlert({ type: 'price drop' }, { fit: 90 }, cfg).alert); });
test('a poor fit is never an alert', () => assert.ok(!worthAlert({ type: 'sales open' }, { fit: 59, viewScore: 99 }, cfg).alert));
test('a new place needs a high view score', () => { assert.ok(worthAlert({ type: 'new place' }, { fit: 80, viewScore: 70 }, cfg).alert); assert.ok(!worthAlert({ type: 'new place' }, { fit: 80, viewScore: 69 }, cfg).alert); assert.ok(!worthAlert({ type: 'new place' }, { fit: 80, viewScore: null }, cfg).alert); });
test('other events are not alerts', () => assert.ok(!worthAlert({ type: 'stage changed' }, { fit: 100, viewScore: 100 }, cfg).alert));
