const assert=require('node:assert/strict');
global.window=global;
require('../../app/src/main/assets/foods.js');
const db=window.Foods;
const entries=db.search('',db.count);
assert.equal(entries.length,db.count);
for(const f of entries) {
  assert.ok(f.name&&f.unit&&f.source&&Number.isFinite(f.grams)&&f.grams>0&&Number.isFinite(f.kcal)&&f.kcal>=0,JSON.stringify(f));
}
const meal=db.parse('2 eggs and 1 cup rice');
assert.deepEqual(meal.map(x=>x.grams),[100,158]);
assert.equal(meal[0].kcal,143);
assert.equal(meal[0].protein,12.4);
assert.equal(meal[1].kcal,203.82);
assert.equal(db.resolve('rice 100g').kcal,129);
assert.equal(db.resolve('½ cup Greek yogurt').grams,122.5);
assert.equal(db.resolve('1 1/2 cups rice').grams,237);
assert.equal(db.resolve('2 tbsp peanut butter').grams,32);
assert.equal(db.resolve('2 slices of toast').grams,50);
assert.equal(db.resolve('1 scoop whey protein powder').grams,30);
assert.equal(db.resolve('2% milk').grams,244);
assert.equal(db.resolve('30g protein powder').foodCode,7231);
assert.equal(db.resolve('Nutter Butter protein').name,'Whey protein powder (generic)');
assert.equal(db.parse('Nutter Butter protein and yogurt').length,2);
assert.equal(db.parse('nutter butter protin and yogurt').length,2);
assert.equal(db.parse('1 scoop whey protein and 250ml milk')[1].grams,254.17);
assert.deepEqual(db.split('pizza and zzUnknown').missing,['zzUnknown']);
assert.deepEqual(db.restaurants(),[],'Public edition excludes commercial menu snapshots');
assert.equal(db.scale(meal[0],50).protein,6.2);
assert.equal(db.resolve('pizza').unit,'1 slice');
for(const q of ['Pizza','Fried chicken','Chicken curry','Neapolitan pizza','Pancake','Kottu','Biryani','Fried rice','White rice','Hamburger','French fries','Spaghetti','Ice cream','Eggs Benedict','cheeseburger','salad','poutine','dal','chana masala','chicken tikka masala','Butter chicken']) {
  assert(db.resolve(q)?.kcal>0,q);
}
console.log('Nutrition checks passed on '+db.count+' entries.');
