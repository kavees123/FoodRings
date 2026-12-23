'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = path.join(__dirname, '../../app/src/main/assets/world.js');
assert(fs.statSync(file).size < 4e6);
const source = fs.readFileSync(file, 'utf8');
const ctx = {window:{}};
// Inspect the generated data and aliases only within the test sandbox.
vm.runInNewContext(source.replace('window.WorldFoods={','window.WorldFoods={rows,aliases,keys,'),ctx);
const {count, rows, keys, aliases, search, resolve} = ctx.window.WorldFoods;
assert.equal(count, 2620);
assert.equal(keys.length,29);
for (const [code,name,...values] of rows) {
  const f = resolve(name);
  assert.equal(f?.name, name);
  assert(f.source.endsWith(code));
  assert.equal(f.grams,100);
  assert.equal(f.unit,'100 g');
  assert.equal(values.length,keys.length);
  for (const k of ['kcal','protein','carbs','fat']) assert(Number.isFinite(f[k]),name);
  for (let i=0;i<values.length;i++) {
    const value = values[i];
    if (value===null) assert(!(keys[i] in f));
    else {
      assert(Number.isFinite(value)&&value>=0,name);
      assert(Math.abs(f[keys[i]]-value) <= 0.00000051);
    }
  }
}
let n=0;
for(const [code,terms] of Object.entries(aliases)) {
  for(const alias of terms.split('|')) {
    assert(resolve(alias)?.source.endsWith(code),alias);
    assert(search(alias,1)[0]?.source.endsWith(code),alias);
    n++;
  }
}
const biryani = resolve('chicken biryani');
assert.equal(biryani.kcal,163);
assert.equal(biryani.protein,8.5);
assert.equal(biryani.carbs,16.6);
assert.equal(biryani.fat,7.4);
assert.equal(biryani.fibre,1.2);
assert.equal(biryani.sugar,0.9);
assert.equal(biryani.sodium,263);
assert.equal(biryani.vitaminB5,0.58);
assert.equal(resolve('0.25 kg chicken biryani').kcal,407.5);
assert.equal(search('chicken biryani 250 g')[0].protein,21.25);
assert.equal(resolve('callaloo & okra').kcal,73);
assert.equal(resolve('aloo gobi').kcal,60);
assert.equal(resolve('chicken korma').kcal,127);
assert(!('fibre' in resolve('Ackee, canned, drained')));
assert.equal(search('bhaji',3).length,3);
assert.equal(search('bhaji',0).length,0);
assert.equal(search('biryani')[0].grams,100);
for(const query of [null,' ','zzzzzzzz','2 cups chicken korma','0 g chicken biryani','goat biryani']) {
  assert.equal(search(query).length,0);
  assert.equal(resolve(query),null);
}
assert.equal(resolve('biryani'),null);
assert.equal(resolve('curry'),null);
assert.equal(resolve('chicken tikka'),null);
assert.equal(resolve('aloo gobi').estimated,true);
biryani.kcal=404;
assert.equal(resolve('chicken biryani').kcal,163);
console.log('Verified '+count+' foods and '+n+' alternate names');
