'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const assets=path.join(__dirname,'../../app/src/main/assets');
global.window=global;
require(path.join(assets,'foods.js'));require(path.join(assets,'broad.js'));
for(const [label,expected] of [
 ['Köttbullar',/meatballs/i],['Kottbullar',/meatballs/i],['Gulyás',/stew/i],
 ['Bún bò Huế',/noodles/i],['Goi cuon',/rice paper/i],['Bánh xèo',/crepe/i],
 ['Char siu',/pork/i],['Thịt kho tàu',/pork/i],['Doro wot',/chicken/i],
 ['Hoppin’ John',/beans/i],['Birria',/stew/i],['Jollof',/rice/i],
 ['Majboos',/rice pilaf/i],['Machbous',/biryani/i],['Lamprais',/curry/i],
 ['SRI LANKAN KOTHTHU ROTI',/kottu/i],['Chicken biriyani',/biryani/i],['Shish taouk',/kabob/i],
 ['Chikken',/chicken/i],['Nutter butter protein and yogurt',/whey/i],
 ['Hainanese chicken rice',/rice/i],['chicken sharwama',/shawarma/i],
 ['Masala dosa',/dosa/i],['Kimbap',/sushi/i],['Loaded fries',/poutine/i],['Kabsa',/pilaf/i]
])assert(Broad.search(label).some(f=>expected.test(f.name)),label);
for(const [label,expected] of [
 ['Attiéké',/cassava/i],['Fufu',/plantain/i],['Ful medames',/fava/i],
 ['Kibbeh',/bulgur/i],['Karnıyarık',/eggplant/i],['Cơm tấm',/rice/i],
 ['Takoyaki',/octopus/i],['Rasmalai',/paneer/i],['Haleem',/lentils/i],
 ['Feijoada brasileira',/black beans/i]
]) {
  const choices=Broad.search(label);
  assert(choices.some(f=>expected.test(f.name)),label);
  assert(choices.every(f=>f.matchNote.startsWith('Ingredient')),label);
}
for(const label of [null,'','__/','/m/0abc','/g/12gsd','xzzzzz','a plate of food','unknown dish','spicy homemade'])assert.deepEqual(Broad.search(label),[],label);
assert(Broad.search('Veggie biryani').every(f=>!f.name.includes('Chicken')));
assert(!Broad.search('fried egg').some(f=>f.name.includes('fries')));
assert(!Broad.search('paneer butter masala').some(f=>f.name.includes('Spaghetti')));
assert.equal(Broad.search('kabsa',1).length,1);
assert.equal(Broad.search('kabsa',0).length,0);
assert(Broad.search('idli').every(f=>f.matchNote.includes('Ingredient')));
const changed=Broad.search('majboos')[0];changed.kcal=-1;
assert(Broad.search('majboos')[0].kcal>0);
const labels=fs.readFileSync(path.join(assets,'offline/dishes.txt'),'utf8').trim().split(/\r?\n/).slice(1);
let resolved=0,related=0,component=0,opaque=0;
for(const label of labels) {
  if(/^\/(g|m)\//.test(label)){opaque++;continue;}
  if(Foods.resolve(label)){resolved++;continue;}
  const suggestions=Broad.search(label);
  if(!suggestions.length)continue;
  if(suggestions.every(x=>x.matchNote.startsWith('Ingredient')))component++;else related++;
  assert(suggestions.length<=8);
  assert.equal(suggestions.length,new Set(suggestions.map(f=>f.name)).size);
  for(const f of suggestions){
    assert(f.estimated&&f.matchNote&&f.name&&f.source&&f.unit&&f.grams>0&&Number.isFinite(f.kcal)&&f.kcal>=0);
  }
}
console.log({labels:labels.length,opaque,resolved,related,component,total:resolved+related+component});
assert(related>950 && component>300);
assert(resolved+related+component>=1600);
