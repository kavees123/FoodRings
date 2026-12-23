'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('../../app/src/main/assets/paste-serving.js');
const read=window.PasteServing.read;
let tests=0;
function check(text,expected){
  const actual=read(text);
  assert(Array.isArray(actual.warnings));
  for(const key of Object.keys(expected))assert.deepEqual(actual[key],expected[key],key+' in '+String(text).slice(0,110)+' got '+actual[key]);
  tests++;
}

check('Calories in 1 cup (245g) of Greek Yogurt',{name:'Greek Yogurt',grams:245,measure:'g',unit:'1 cup',warnings:[]});
check('Greek yogurt\nServing size: 1 cup (245 g)\nCalories 120\nProtein 8g',{name:'Greek yogurt',grams:245,unit:'1 cup'});
check('### Peanut Butter Protein Bar\n- **Serving Size:** 1 bar (47 g)\n- Calories: 200\n- Protein: 17 g',{name:'Peanut Butter Protein Bar',grams:47,unit:'1 bar'});
check('Nutrition Facts: Nutter Butter Protein and Yogurt\nServing Size: 1/2 cup',{name:'Nutter Butter Protein and Yogurt',unit:'1/2 cup',grams:null});
check('**Here’s a quick breakdown for one bowl of Chicken Biryani (about 350 g).** It has 30 g of protein.\n- Calories 520',{name:'Chicken Biryani',unit:'1 bowl',grams:350});
check('1 cup of Greek yogurt (245 g) contains 140 calories and 10 g protein.',{name:'Greek yogurt',unit:'1 cup',grams:245});
check('The estimated nutrition for a 200g portion of chicken breast is 250 calories and 30 g protein.',{name:'chicken breast',grams:200});
check('Food name: Greek yogurt, Serving Size: 170 g, Calories: 90',{name:'Greek yogurt',grams:170});
check('Here’s a rough estimate for **a serving of chicken biryani (about 350 g)**:\nCalories 650\nFat 20 g',{name:'chicken biryani',grams:350});
check('1.5 cups cooked basmati rice (about 240g): 310 kcal',{name:'cooked basmati rice',unit:'1.5 cups',grams:240});
check('Produit : Yogourt nature\nValeur nutritive\npour 3/4 tasse (175 g)\nProtéines 16 g',{name:'Yogourt nature',unit:'3/4 tasse',grams:175});
check('Pour une portion de 250 mL de Lait au chocolat, il y a 180 calories, 10 g de protéines.',{name:'Lait au chocolat',grams:250,measure:'mL'});
check('Boisson\nPortion de 1 verre (250 ml)',{name:'Boisson',unit:'1 verre',grams:250,measure:'mL'});
check('Jus de pomme\nPour 100 mL\nÉnergie : 45 kcal',{name:'Jus de pomme',unit:'100 mL',grams:100,measure:'mL'});
check('Riz\nPortion : 1,5 tasse (200 g)',{name:'Riz',unit:'1,5 tasse',grams:200});
check('Portion: 0,25 kg',{grams:250,measure:'g'});
check('Serving size\n1 cup\n(230 g)\nCalories 170',{unit:'1 cup',grams:230});
check('Cereal\nServing size: 1½ cups (75 g)',{name:'Cereal',unit:'1 1/2 cups',grams:75});
check('Serving size: ½ cup\nCalories 140',{unit:'1/2 cup',grams:null});
check('Serving size: 1 glass',{unit:'1 glass',grams:null});
check('Serving size: 4 ounces',{unit:'4 oz',grams:113.4,measure:'g'});
check('Serving size: 4 oz (113 g)',{unit:'4 oz',grams:113,warnings:[]});
check('Serving Size: 1 container (5.3 oz / 150 g)',{unit:'1 container',grams:150,warnings:[]});
check('Serving size: 8 fl. oz. (237 mL)',{unit:'8 fl oz',measure:'mL',grams:237});
check('Serving size: 8 fluid ounces',{unit:'8 fl oz',measure:'mL',grams:null});
check('Serving size: 0.5 L',{unit:'500 mL',measure:'mL',grams:500});
check('Salmon • 100g • 208 kcal',{name:'Salmon',grams:100});
check('Greek yogurt\nNet weight: 500g\nServing size: 200g',{name:'Greek yogurt',grams:200,warnings:[]});
for(const text of [
  'Granola\nServing size: 1 cup (40g)\nPer 100 g\nCalories: 430',
  'Granola\nNutrition per 100 g\nCalories 430\nServing size: 1 cup (40 g)'
]){
  check(text,{name:'Granola',grams:100,unit:'100 g'});
  assert(read(text).warnings.length>0);
}
check("Here’s the estimated nutrition for **a regular McDonald's Big Mac**:",{name:"regular McDonald's Big Mac"});
check("Here’s the estimated nutrition for **an apple**:",{name:'apple'});
check('This bowl of oatmeal contains approximately 350 calories, 50 grams of carbohydrates, 12 grams of protein, and 9 grams of fat.',{name:'oatmeal',unit:'1 bowl',grams:null});
check('Here’s the nutrition breakdown for **2 eggs and a slice of toast** (approx.):\n- Calories: 240 kcal',{name:'2 eggs and a slice of toast',unit:'',grams:null});
check('450 calories, 30 g protein, 50 g carbs, and 14 g fat for a 250g burrito',{name:'burrito',grams:250,unit:'250 g'});
for(const text of [
  null,'','2 servings per container','Serving size 0 g','Serving size 1/0 cup',
  'Protein 30 g, Carbs 18 g, Fat 10 g','Calories: 90\nProtein: 10 g\nCarbohydrates: 8 g',
  'This meal has a total protein content of 35 g, carbohydrate content of 45 g, and 16 g of fat.',
  'Protein\n18 g\nCarbohydrate\n38 g\nFat\n6 g',
  'Here are your estimated macros:\nCalories: 200\nProtein: 18g\nFat: 10g',
  'This is a rough estimate based on a typical restaurant serving. Calories: 350, Fat: 15 g.',
  '18 g de protéines, 20 g de glucides et 9 g de lipides','10 g of healthy fats',
  '3 g of trans fat','25 g of protein','10 g total carbohydrate',
  'Per serving: 25g protein, 13g fat','Protein content of 30g with only 2g of fat',
  'Per serving: 10 g of saturated fat','Per serving: 12g carbohydrate',
  '<script>alert("no")</script>\nCalories: 260','https://example.com/pie\nCalories: 260',
  'very long food description '.repeat(600)+'\nServing size: 10 g'
]) check(text,{name:'',grams:null});
console.log('PasteServing passed '+tests+' checks.');
