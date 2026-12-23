'use strict';
const assert = require('node:assert/strict');
global.window = {};
require('../../app/src/main/assets/moremenus.js');
assert.deepEqual(window.MoreMenus, [], 'Public runtime must not include commercial menu snapshots');
require('../public/fixtures/menus.js');
const entries = window.MoreMenus;
const seen = new Set();
const counts = {};
const textKeys = ['restaurant','name','unit','source','url','asOf'];
for (const item of entries) {
  const key = item.restaurant + ' / ' + item.name;
  assert(!seen.has(key.toLowerCase()), key);
  seen.add(key.toLowerCase());
  counts[item.restaurant] = (counts[item.restaurant] || 0) + 1;
  for (const k of textKeys) assert(item[k]?.trim(), key + ' ' + k);
  assert.equal(item.asOf, '2026-01-01');
  assert.equal(new URL(item.url).protocol, 'https:');
  for (const k of ['kcal','protein','carbs','fat','sodium']) assert(k in item, key + ' ' + k);
  for (const [k, value] of Object.entries(item)) {
    if (!textKeys.includes(k)) assert(Number.isFinite(value) && value >= 0, key + ' ' + k);
  }
  if (/slice|ml/.test(item.unit) || (item.restaurant === 'Chipotle Canada' && item.unit === '1 piece')) assert(!('grams' in item), key);
  else assert(item.grams > 0, key);
  const energy = 4 * (item.protein + item.carbs) + 9 * item.fat;
  assert(Math.abs(item.kcal - energy) <= Math.max(30, item.kcal * .15), key);
}
assert.equal(entries.length, 9);
assert.equal(Object.keys(counts).length, 9);
assert(entries.every(e=>e.source==='Synthetic test fixture'&&e.restaurant.startsWith('Example Kitchen')));
console.log('Passed public empty menu and ' + entries.length + ' synthetic menu fixtures');
