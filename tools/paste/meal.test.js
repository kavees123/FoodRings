// Integration tests for locally reading nutrition text into draft foods.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../../app/src/main/assets');
global.window={};
for(const part of ['nutrient-text','paste-serving','paste-tables','paste-meal'])require(path.join(dir,part+'.js'));
const {read,flag}=window.PasteMeal;
let cases=0;
function parse(t,mode,want){
 const r=read(t);
 assert.equal(r.mode,mode,t);
 assert.equal(r.rows.length,want.length,t);
 want.forEach((row,i)=>{
  for(const [k,v] of Object.entries(row))assert.equal(r.rows[i].food[k],v,t+' row '+i+' '+k);
 });
 cases++;
 return r;
}
const single=(t,obj)=>parse(t,'single',[obj]).rows[0];
const guide='Greek yogurt, 175 g\nCalories 130 kcal\nProtein 17 g · Carbs 8 g · Fat 3 g\nSodium 50 mg';
const yogurt=single(guide,{name:'Greek yogurt',grams:175,kcal:130,protein:17,carbs:8,fat:3,sodium:50,fibre:undefined});
assert.equal(flag(yogurt.food),'');
const implausible=single('Breakfast\nCalories: 210 kcal\nCarbs: 129 g',{kcal:210,carbs:129});
assert.match(flag(implausible.food),/carbs/);
assert.equal(implausible.food.carbs,129);
assert.match(flag({kcal:210,grams:10,protein:12,fat:4}),/weight/);
single('Protein: 20 g | Sodium: 0.75 g',{kcal:undefined,protein:20,sodium:750});
single('Yogurt\nCalories 200\nCalories from Fat: 90 kcal\nCarbs 23 g\nProtein 11 g\nBased on a 2,000 calorie diet',{name:'Yogurt',kcal:200,protein:11,carbs:23});
single('Salmon\nEnergy (kJ) 1220\nEnergy (kcal) 293\nFat 16g\nProtein 24g',{kcal:293,fat:16,protein:24});
single('Greek yogurt\nEnergy: 820kJ\nCalories: 195\nCarbs: 24g',{kcal:195,carbs:24});
single('Here’s the nutrition breakdown for **2 eggs and a slice of toast** (approx.):\n\n- **Calories**: 240 kcal\n- **Protein**: 14 g\n- **Carbs**: 19 g\n- **Fat**: 12 g',{name:'2 eggs and a slice of toast',kcal:240,protein:14,carbs:19,fat:12});
single('Meal: sweet potato\nCalories: 115\nFat: 1g\nCholesterol: 0 mg\nVitamin D: 2 mcg\nSodium: 1 g',{name:'sweet potato',kcal:115,cholesterol:0,vitaminD:2,sodium:1000});
single('Coffee (1 cup, 250 mL)\nCalories 3 kcal\nCarbs 0g\nProtein 0.3 g\nFat 0g',{name:'Coffee',grams:250,measure:'mL',carbs:0,protein:0.3,fat:0});
single('```json\n{"name":"Spicy tofu","grams":155,"nutrition":{"calories":220,"protein_g":16,"carbs_g":12.5,"fat_g":12.7,"sodium_mg":340}}\n```',{name:'Spicy tofu',grams:155,kcal:220,protein:16,carbs:12.5,sodium:340});
parse('Plain yogurt\nNutrient\tPer 100 g\tPer serving (200 g)\nCalories\t70\t140\nCarbs\t6 g\t12 g\nProtein\t8 g\t16 g','options',[{name:'Plain yogurt',grams:100,kcal:70,carbs:6},{name:'Plain yogurt',grams:200,kcal:140,carbs:12}]);
parse('Plain yogurt\nPer 100g: 67 calories, 4.6g protein, 3.4g fat, 3.8g carbs.\nPer 175g serving: 117 calories, 8g protein, 6g fat, 6.7g carbs.','options',[{name:'Plain yogurt',grams:100,kcal:67},{name:'Plain yogurt',grams:175,kcal:117}]);
for(const text of [
 'Chicken — 300 kcal, 36g protein, 0g carbs, 16g fat\nRice — 195 kcal, 4g protein, 42g carbs, 0.5g fat\nTotal: 495 kcal, 40g protein, 42g carbs, 16.5g fat',
 'Food,Calories,Protein (g),Carbs (g),Fat (g)\nChicken,300,36,0,16\nRice,195,4,42,0.5\nTotal,495,40,42,16.5',
 '| Food | Calories | Carbs |\n|---|---|---|\n| Chicken | 300 | 0g |\n| Rice | 195 | 42g |\n| Total | 495 | 42g |'
]){
 const menu=parse(text,'items',[{name:'Chicken',kcal:300,carbs:0},{name:'Rice',kcal:195,carbs:42},{name:'Meal total',kcal:495,carbs:42}]);
 assert.deepEqual(menu.rows.map(r=>r.total),[false,false,true]);
}
const uncertain=single('Chicken curry\nCalories 540–650 kcal\nProtein 20 g',{kcal:undefined,protein:20});
assert.ok(uncertain.warnings.length);
const labels=fs.readFileSync(path.join(dir,'app.js'),'utf8').split('const info={')[1].split('};')[0];
const fields=Array.from(labels.matchAll(/(\w+):'([^']+)'/g));
const full=single(fields.map(([,k,label],i)=>label+': '+(i+1)).join('\n'),Object.fromEntries(fields.map(([,k],i)=>[k,i+1])));
assert.equal(full.valueCount,33);
for(const text of ['','No numbers here','a'.repeat(12001),('Protein 4g\n').repeat(451),JSON.stringify(Array.from({length:17},(_,i)=>({name:'Food '+i,kcal:10})))]) {
 const result=read(text);
 assert.ok(result.error);
 assert.deepEqual(result.rows,[]);
 cases++;
}
console.log('Meal paste integration cases passed:',cases);
