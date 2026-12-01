import test from 'node:test'; import assert from 'node:assert/strict';
import { isCompanyName, companyOnly } from './names.mjs';
test('company names are kept', () => { for (const n of ['NVR INC', 'Lennar Homes of Maryland LLC', 'Oakdale Investments LLC', 'DRB Group Mid-Atlantic', 'Frederick County Board of Education']) assert.ok(isCompanyName(n), n); });
test('names of people are dropped', () => { for (const n of ['SMITH JOHN A & MARY B', 'Jane Doe', 'DOE JOHN TRUSTEE', 'Smith Family Trust', 'The Jones Living Trust LLC', '']) assert.ok(!isCompanyName(n), n); });
test('companyOnly blanks a personal name', () => { assert.equal(companyOnly('SMITH JOHN'), ''); assert.equal(companyOnly(' NVR Inc '), 'NVR Inc'); });
