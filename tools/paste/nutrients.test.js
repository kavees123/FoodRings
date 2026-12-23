// Run with node tools/paste/nutrients.test.js from the FoodRings project root.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const assets=path.resolve(__dirname,'../../app/src/main/assets');
global.window={};
require(path.join(assets,'nutrient-text.js'));
const {read,key}=window.NutrientText;
let checks=0;
function check(text,expected,warning=false) {
 const {values,warnings}=read(text);
 assert.deepEqual(values,expected,text);
 assert.equal(!!warnings.length,warning,text+' '+warnings.join(' '));
 checks++;
}
// Check every app field against the current labels without executing app.js.
const info=fs.readFileSync(path.join(assets,'app.js'),'utf8').split('const info={')[1].split('};')[0];
const fields=Array.from(info.matchAll(/(\w+):'([^']+)'/g));
assert.equal(fields.length,33);
for(const [,k,label] of fields) {
 assert.equal(key(label),k,label);
 check(label+': 2.5',{[k]:2.5});
}
for(const [header,k] of Object.entries({'Calories (kcal)':'kcal','Total Carb.':'carbs','Protéines / Protein':'protein',
 'Fat (g)':'fat','Sat. fat (g)':'satFat','Vit. C (mg)':'vitaminC','Énergie [kJ]':'kcal','Fibre / Fibres (g)':'fibre',
 'Sugars / Sucres':'sugar','Iron / Fer (mg)':'iron','Vitamine D (µg)':'vitaminD','Serving size':null,'Amount':null,
 '% Daily Value':null,'Fat & Carbs':null,'__proto__':null,'Net Carbs':null}))assert.equal(key(header),k,header);
check('420 kcal | P 30g | C 50g | F 11g',{kcal:420,protein:30,carbs:50,fat:11});
check('**A typical bowl** contains about 450 calories, 25 grams of protein, 33 g of carbs and 8g of fat.',{kcal:450,protein:25,carbs:33,fat:8});
check('• **Calories**: ~320 kcal\n- **Protein:** ≈25 g\n* Total Carb.: 21 g\n• Fat - 10 g',{kcal:320,protein:25,carbs:21,fat:10});
check('Protein .5g | Sodium 1,250 mg | Calcium 1 200 mg',{protein:0.5,sodium:1250,calcium:1200});
check('Calories / Calories 200 Lipides / Fat 12 g 16 % saturés / Saturated 2 g + trans / Trans 0 g 10 % Glucides / Carbohydrate 14 g Fibres / Fibre 0 g Sucres / Sugars 1 g Protéines / Protein 7 g',
 {kcal:200,fat:12,satFat:2,transFat:0,carbs:14,fibre:0,sugar:1,protein:7});
check('Pour 100 g : Énergie 836,8 kJ, Protéines 12,5 g, Lipides 1,8 g, Sucres ajoutés 0 g, Fer 1 mg',{kcal:200,protein:12.5,fat:1.8,addedSugar:0,iron:1});
check('Total Fat 8 g 12% Saturated Fat 1.5 g 8% Trans Fat 0 g Cholesterol 0 mg 0% Sodium 160 mg 7% Total Carbohydrate 37 g 13% Dietary Fiber 4 g 14% Total Sugars 12 g Includes 10 g Added Sugars 20% Protein 3 g',
 {fat:8,satFat:1.5,transFat:0,cholesterol:0,sodium:160,carbs:37,fibre:4,sugar:12,addedSugar:10,protein:3});
check('Protein 10 g / 20% DV | Iron 12% | Calcium 30 % VQ',{protein:10});
check('Vitamin B12 0.004 mg, Vitamin A 350 μg RAE, Vitamin D 0.01 mg, Zinc 2500 mcg, sodium 0.75 g',{vitaminB12:4,vitaminA:350,vitaminD:10,zinc:2.5,sodium:750});
check('Calories (kcal): 350\nProtein (mg): 12500\nSodium (g): 0.6',{kcal:350,protein:12.5,sodium:600});
check('Energy: 800 kJ / 190 kcal',{kcal:190});
check('Energy (kJ) 836.8',{kcal:200});
check('Calories 200\nCalories from Fat: 90 kcal\nBased on a 2,000 calorie diet',{kcal:200});
check('**Nutrition Facts**\n1 serving per container\nServing size 1 cup (200g)\nAmount per serving\nCalories 240\n% Daily Value*\nTotal Fat 10g 13%\nSaturated Fat 1.5g 8%\nSodium 160mg 7%\nTotal Carbohydrate 36g 13%\nDietary Fiber 4g 14%\nTotal Sugars 4g\nIncludes 0g Added Sugars 0%\nProtein 4g\nCalcium 130mg 10%\n*The % Daily Value tells you how much a nutrient in a serving contributes to a daily diet. 2,000 calories a day is used for general nutrition advice.',
 {kcal:240,fat:10,satFat:1.5,sodium:160,carbs:36,fibre:4,sugar:4,addedSugar:0,protein:4,calcium:130});
check('Per 175g serving: 117 calories, 8g protein, 6g fat, 6.7g carbs.',{kcal:117,protein:8,fat:6,carbs:6.7});
for(const footer of ['2,000 calories a day is used for general nutrition advice.', '2,000 calories are used as a guide.',
  'Daily values based on 2,000 calories.', 'Reference intake of 2000 kcal', '2 000 calories par jour', 'Recommended 2,000 kcal/day',
  'Based on 2,000 calories per day.', 'Based on a 2,000 calorie diet.'])check('Calories 350\n'+footer,{kcal:350});
check('Protein 20g / 100g carbs 38g',{protein:20,carbs:38});
check('Protein (per 100 g): 3.4g',{protein:3.4});
check('Folate (μg DFE) 220',{folate:220});
check('Water: 0.5 L',{},true);
check('Protein 20g/100g, Salt 0.75g',{protein:20,sodium:300});
check('Salt 1 g, sodium 375 mg',{sodium:375});
check('Serving size: 100 g | Protein 23g',{protein:23});
check('Amount per serving 200 g Protein 23 g',{protein:23});
check('Serving size 30 g protein bar\nProtein per serving: 12 g',{protein:12});
check('Weight: 220g | Fat: 11g',{fat:11});
check('Net carbs 15g, Sugar alcohols 3g, Calories from fat: 90 kcal, Unsaturated fats 2 g',{});
check('Protein: n/a, Fat: 0g, Carbs: 10g, Iron: —',{fat:0,carbs:10});
check('Protein 0g, Protein 0 g',{protein:0});
check('Protein 10g, Protein 0g, Fat 2g',{fat:2},true);
check('20–30 g protein, 5 to 7 g fat, Calories: 250-320 kcal',{},true);
check('Protein: less than 1 g, Sugar <1 g, sodium ≥100 mg, Fat 2g',{fat:2},true);
check('Protein -2g, Vitamin A 400 IU',{},true);
check('Protein 20g+\nCalories 400',{kcal:400},true);
check(' '.repeat(12000)+'Protein 50g',{},true);
check('9'.repeat(12000),{},true);
check('\n'.repeat(12000),{});
console.log('Passed '+checks+' nutrient examples plus 33 app labels and header aliases.');
