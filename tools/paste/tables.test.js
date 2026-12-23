'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('../../app/src/main/assets/nutrient-text.js');
require('../../app/src/main/assets/paste-tables.js');
let count=0;
function same(actual,expected){assert.deepEqual(actual,expected);count++}
function read(raw,mode='single',size=1){
 const t=PasteTables.read(raw);
 assert.ok(t,raw);
 same(t.mode,mode);
 same(t.rows.length,size);
 assert.ok(Array.isArray(t.warnings));
 return t.rows;
}
const values=r=>NutrientText.read(r.text).values;
const item=read('| Food | Serving size (g) | Calories (kcal) | Protein (g) | Carb (g) | Fat (g) | Sodium (mg) | %DV |\n'+
 '| :--- | --- | ---: | ---: | ---: | ---: | ---: | ---: |\n'+
 '| Greek yogurt | 175 | 135 | 19 | 9 | 2.5 | 80 | 5% |')[0];
same(item.name,'Greek yogurt');
same(item.basis,'175 g');
same(item.total,false);
same(values(item),{kcal:135,protein:19,carbs:9,fat:2.5,sodium:80});
same(item.text.includes('%'),false);
const multi=read('Food\tQuantity\tCalories\tProtein (g)\tCarbs (g)\tFat (g)\n'+
  'Rice\t1 cup\t210\t4\t46\t1\nChicken\t120 g\t180\t35\t0\t4\n**Meal total**\t\t390\t39\t46\t5', 'items',3);
same(multi.map(m=>m.name),['Rice','Chicken','Meal total']);
same(multi.map(m=>m.total),[false,false,true]);
same(values(multi[2]),{kcal:390,protein:39,carbs:46,fat:5});
const across=read('| Nutrient | Eggs | Toast | Total |\n|--|--|--|--|\n|Energy|140 kcal|90 kcal|230 kcal|\n|Fat (g)|10|1|11|', 'items',3);
same(across[1].name,'Toast');
same(values(across[1]),{kcal:90,fat:1});
same(across[2].total,true);
const serving=read('Serving size: 40 g\nNutrient\tPer 100 g\tPer serving\t% Daily Value*\n'+
 'Energy (kJ/kcal)\t1000 / 239\t400 / 96\t7%\nProtein (g)\t25\t10\t20%\nSodium (g)\t0.3\t0.12\t8%', 'options',2);
same(serving.map(r=>r.basis),['Per 100 g','Serving size: 40 g']);
same(values(serving[0]),{kcal:239,protein:25,sodium:300});
same(values(serving[1]),{kcal:96,protein:10,sodium:120});
same(serving[0].text.includes('1000 kJ'),true);
const rows=read('Portion;Energy (kJ);Protein (g);Fat (g)\n100 g;418.4;6,2;2\n200 g;836.8;12,4;4','options',2);
same(rows[0].basis,'100 g');
same(values(rows[1]),{kcal:200,protein:12.4,fat:4});
const excel=read('Food,Calories,Protein (g),Salt (g)\n"Rice, cooked",180,4,0.5')[0];
same(excel.name,'Rice, cooked');
same(values(excel),{kcal:180,protein:4,sodium:200});
const combo=read('Nutrient | Amount per serving | %DV\nCalories | 205 | 9%\nProtein | 12 g (24% DV) | 24%\nTotal Fat | 5g 7% | 7%')[0];
same(combo.name,'');
same(combo.basis,'Amount per serving');
same(values(combo),{kcal:205,protein:12,fat:5});
const units=read('Nutrient\tUnit\tValue\t% DV\nEnergy\tkcal\t240\t12\nProtein\tg\t10\t20\nSalt\tmg\t250\t3')[0];
same(values(units),{kcal:240,protein:10,sodium:100});
same(values(read('Calories\t235\t12%\nFat\t8 g\t10%\nProtein\t10 g\t20%')[0]),{kcal:235,fat:8,protein:10});
same(values(read('Énergie;850 kJ / 203 kcal\nProtéines;21,5 g\nGlucides;22 g')[0]),{kcal:203,protein:21.5,carbs:22});
same(read('Name  Calories  Carbs (g)\nOats  180  23')[0].name,'Oats');
same(read('Food | Calories | Protein\nOats (100 g) | 390 | 17g\nOats (50 g) | 195 | 8.5g','options',2).map(r=>r.basis),['100 g','50 g']);
same(read('Per 100g\tPer serving\nCalories\t100\t50\nProtein\t20 g\t10 g','options',2).map(r=>r.basis),['Per 100g','Per serving']);
same(read('Food\tCalories\tProtein\n2% milk\t130\t9g')[0].name,'2% milk');
same(read('Food | Calories | Protein\nCottage cheese 2% | 240 | 22g\nEggs | 144 | 12g','items',2)[0].name,'Cottage cheese 2%');
same(read('Food | Amount | Calories | Protein\nMilk | 250 ml | 100 | 20g\nTotal | 250ml | 100 | 20g','items',2)[1].total,true);
for(const bad of [null,24,'','No table here','Meal: 270 kcal, 14 g protein\nFat: 8 g, Carbs: 37 g',
  'Part | Count\nPlate | 5','Calories\t200\t100\nFat\t3g\t1.5g','Nutrient|% DV\nProtein|15%\nFat|10%',
  'Food,Calories,Protein\nSoup,1,200,14','x'.repeat(12001)])same(PasteTables.read(bad),null);
console.log('Table checks passed:',count);
