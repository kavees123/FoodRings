/* Local nutrition text reader for one portion or one table column. */
(function(root) {
'use strict';
const labels = {
 kcal:'calories|calorie|energy|energie|kcal|kcals|cal|cals|kj|kilojoules|kilojoule|kilocalories|kilocalorie|valeur energetique|energy value|caloric value|calorie count',
 protein:'protein|proteins|proteine|proteines|prot|proteine totale|proteines totales|p',
 carbs:'carbs|carb|carbohydrates|carbohydrate|carbohydr|glucides|glucide|glucides totaux|hydrates de carbone|c',
 fat:'fat|fats|lipides|lipide|gras|matieres grasses|matiere grasse|lipides totaux|f',
 fibre:'fibre|fiber|fibers|fibres|dietary fibre|dietary fiber|fibres alimentaires|fibre alimentaire',
 sugar:'sugar|sugars|sucre|sucres|sucres totaux',
 sodium:'sodium|na|salt|sel',
 satFat:'satfat|sat fat|sat fats|saturated|saturates|saturated fat|saturated fats|saturated fatty acids|satures|sature|gras satures|acides gras satures|lipides satures',
 transFat:'transfat|trans|trans fat|trans fats|trans fatty acids|gras trans|acides gras trans|lipides trans',
 monoFat:'monofat|mono fat|monounsaturates|monounsaturated fat|monounsaturated fats|monounsaturated|mono unsaturated fat|mono unsaturated|monounsaturated fatty acids|gras monoinsatures|monoinsatures|mono insatures|acides gras monoinsatures',
 polyFat:'polyfat|poly fat|polyunsaturates|polyunsaturated fat|polyunsaturated fats|polyunsaturated|poly unsaturated fat|poly unsaturated|polyunsaturated fatty acids|gras polyinsatures|polyinsatures|poly insatures|acides gras polyinsatures',
 addedSugar:'addedsugar|added sugar|added sugars|sucre ajoute|sucres ajoutes|includes added sugars',
 cholesterol:'cholesterol|cholest|chol',
 potassium:'potassium', calcium:'calcium', iron:'iron|fer', magnesium:'magnesium',
 phosphorus:'phosphorus|phosphore|phosphorous', zinc:'zinc',
 vitaminA:'vitamin a|vitamine a|vit a|vitamina',
 vitaminB1:'vitamin b1|vitamine b1|vit b1|vitaminb1|thiamin|thiamine|b1',
 vitaminB2:'vitamin b2|vitamine b2|vit b2|vitaminb2|riboflavin|riboflavine|b2',
 vitaminB3:'vitamin b3|vitamine b3|vit b3|vitaminb3|niacin|niacine|b3',
 vitaminB5:'vitamin b5|vitamine b5|vit b5|vitaminb5|pantothenic acid|acide pantothenique|b5',
 vitaminB6:'vitamin b6|vitamine b6|vit b6|vitaminb6|pyridoxine|b6',
 vitaminB12:'vitamin b12|vitamine b12|vit b12|vitaminb12|cobalamin|cobalamine|b12',
 vitaminC:'vitamin c|vitamine c|vit c|vitaminc|ascorbic acid|acide ascorbique',
 vitaminD:'vitamin d|vitamine d|vit d|vitamind', vitaminE:'vitamin e|vitamine e|vit e|vitaminee',
 vitaminK:'vitamin k|vitamine k|vit k|vitamink',
 folate:'folate|folates|vitamin b9|vitamine b9|b9|folic acid|acide folique',
 caffeine:'caffeine|cafeine', water:'water|eau'
};
const targets={};
const grams='protein carbs fat fibre sugar satFat transFat monoFat polyFat addedSugar water'.split(' ');
const micro='vitaminA vitaminB12 vitaminD vitaminK folate'.split(' ');
const aliases=new Map();
for(const k of Object.keys(labels)){
 targets[k]=k==='kcal'?'kcal':grams.includes(k)?'g':micro.includes(k)?'ug':'mg';
 for(const name of labels[k].split('|')) aliases.set(name,k);
}
const units={g:'g',gram:'g',grams:'g',gramme:'g',grammes:'g',mg:'mg',milligrams:'mg',milligram:'mg',milligrammes:'mg',milligramme:'mg',mcg:'ug',ug:'ug',micrograms:'ug',microgram:'ug',microgrammes:'ug',microgramme:'ug',kcal:'kcal',kcals:'kcal',cal:'kcal',cals:'kcal',calorie:'kcal',calories:'kcal',kilocalories:'kcal',kilocalorie:'kcal',kj:'kj',kilojoules:'kj',kilojoule:'kj',iu:'iu',ui:'iu',ml:'ml',oz:'oz',kg:'kg'};
for(const name of ['l','liters','liter','litre','litres','milliliter','milliliters','millilitre','millilitres','ounces','ounce','lb','lbs','pound','pounds','tbsp','tsp'])units[name]='unsupported';
const unitOf=word=>Object.prototype.hasOwnProperty.call(units,word)?units[word]:null;
function normalize(input){
 return String(input??'').slice(0,12000).normalize('NFKD').toLowerCase()
  .replace(/[\u0300-\u036f]/g,'').replace(/[μµ]/g,'u').replace(/[\u200b-\u200f\ufeff]/g,'')
  .replace(/\r\n?/g,'\n').replace(/[*_~#\x60]/g,' ').replace(/[ \t]+/g,' ')
  .replace(/(?:\bvit|\bcarb|\bsat|\bprot|\bchol)\.(?!\d)/g,m=>m.slice(0,-1))
  .replace(/\bb[ -](1[2]?|2|3|5|6|9)\b/g,'b$1')
  .replace(/([a-z])-([a-z])/g,'$1 $2').replace(/\bsat(?:urated)?\s*fat\b/g,'sat fat')
  .replace(/([a-z])\s*\.\s*([a-z])/g,'$1 $2');
}
function key(label){
 let s=normalize(String(label??'').slice(0,200)).replace(/\b(?:per serving|per portion|par portion|per 100 ?(?:g|ml)|pour 100 ?(?:g|ml))\b/g,' ')
  .replace(/[\[\]():./,|•;-]/g,' ').replace(/\b(?:total|totals|totale|totales|totaux|amount|teneur|en|of|dont|which|in|dfe|rae|ne)\b/g,' ')
  .replace(/\s+/g,' ').trim();
 if(!s||/%|\bdv\b/.test(s))return null;
 if(aliases.has(s))return aliases.get(s);
 const words=s.split(' ').filter(x=>!unitOf(x)||unitOf(x)==='kj'||unitOf(x)==='kcal');
 let result=null;
 for(let i=0;i<words.length;){
  let k=null,n=Math.min(4,words.length-i);
  for(;n>0;n--){k=aliases.get(words.slice(i,i+n).join(' '));if(k)break}
  if(!k||result&&result!==k)return null;
  result=k;i+=n;
 }
 return result;
}
const numeral=/^(?:\d|[.,]\d)/;
const isLabel=t=>t&&t.key;
const isAmount=t=>t&&t.n!==undefined;
const energyUnit=u=>u==='kcal'||u==='kj';
const saltName=s=>s==='salt'||s==='sel';
const factor={g:1000000,mg:1000,ug:1};
function number(s){
 if(s.length>18)return NaN;
 if(s.includes(',')&&s.includes('.')){
  if(/^\d{1,3}(?:,\d{3})+\.\d+$/.test(s))s=s.replace(/,/g,'');
  else if(/^\d{1,3}(?:\.\d{3})+,\d+$/.test(s))s=s.replace(/\./g,'').replace(',','.');
  else return NaN;
 }else if(/^[1-9]\d{0,2}(?:,\d{3})+$/.test(s))s=s.replace(/,/g,'');
 else s=s.replace(',','.');
 return Number(s);
}
const badPrefix=new Set(['<','>','≤','≥','-','/','between','under','over','less','moins','plus','up','negative','±','−','⁄']);
const serving=new Set(['per','pour','par','serving','portion','size','taille','each','serves','portions','servings','scoop','for','weight','mass','poids','cup','cups']);
const separators=new Set([':', '=', '≈','~','around','about','approx','approximately','environ','roughly','is','contains','provides','est','de','of','dont','|','→']);
function tokenize(text,warn){
 // Match bounded terms, never free-form regular expressions from input.
 const s=normalize(text)
  .replace(/\b(?:calories from fat|from fat|fat calories|calories provenant des lipides)\b/g,' energyother ')
  .replace(/\b(?:net (?:carbs?|carbohydrates?)|glucides nets?|sugar alcohols?|soluble fib(?:re|er)|insoluble fib(?:re|er)|unsaturated fats?|omega [36] fats?|daily value|valeur quotidienne|protein (?:bars?|powders?|shakes?|drinks?|cookies?|yogurts?|yoghurts?))\b/g,' skip ')
  .replace(/(?:\b(?:per|pour|par)\b|\/) *100 *(?:g|ml)\b/g,' ')
  .replace(/\b(?:per serving|par portion|per portion|per meal)\b/g,' perportion ')
  .replace(/\( *(perportion)? *\)/g,' $1 ')
  .replace(/\b(?:dfe|rae|ne)\b/g,' ')
  .replace(/\b(?:in total|of which|total|totale|totaux|totales|amount of)\b/g,' ')
  .replace(/\b(?:less than|more than|greater than|fewer than|moins de|plus de|up to|at least|at most)\b/g,' < ')
  .replace(/[\u2012-\u2015]/g,'-').replace(/^ *[-•▪] +/gm,'').replace(/ - /g,' – ')
  .replace(/\b(?:approx|env)\./g,'about')
  .replace(/(\d) (\d{3})(?= (?:mg|mcg|ug|kcal|kj|calories)\b)/g,'$1$2')
  .replace(/\b(?:zero|none)\b/g,'0');
 const raw=s.match(/\d+(?:[.,]\d+)*|[.,]\d+|b(?:12|[123569])\b|[a-z]+|[^\s]|\n/g)||[];
 const out=[];
 for(let i=0;i<raw.length;){
  let word=raw[i],next=raw[i+1],prev=raw[i-1];
  if(numeral.test(word)){
   let unit=unitOf(next);
   if(next==='%'||next==='dv'||next==='vq'){out.push({raw:'%'});i+=2;continue}
   if(energyUnit(unit)&&raw[i+2]===':')unit=null;
   let j=i+(unit?2:1);
   const a={n:number(word),unit};
   const gap=prev===':'||prev==='='||prev==='de'?2:1;
   const lead=raw[i-gap];
   // Daily-intake boilerplate must not replace the energy of the food.
   const daily=energyUnit(unit)&&(['diet','daily','quotidiennes'].includes(raw[j])||
      ['a','per','par','/'].includes(raw[j])&&['day','jour'].includes(raw[j+1])||
      ['are','is'].includes(raw[j])&&raw[j+1]==='used'||
      /(?:based (?:on|upon)|reference intake|diet of|daily intake|recommended intake)(?: of)?(?: a)?$/.test(raw.slice(Math.max(i-4,0),i).join(' ')));
   if(!energyUnit(unit)&&(serving.has(lead)||lead==='perportion'&&!isLabel(out[out.length-gap-1]))||
      lead==='energyother'||daily||['servings','portions','cups','cup','scoops','scoop'].includes(raw[j])){
    out.push({raw:'portion'});i=j;continue;
   }
   if(badPrefix.has(prev)&&prev!=='/')a.invalid=true;
   const slash=raw[j]==='/'&&(energyUnit(unit)&&energyUnit(unitOf(raw[j+2]))||raw[j+1]==='100'&&['g','ml'].includes(raw[j+2])||raw[j+2]==='%');
   if(['-','–','to','a','±','⁄','/','~'].includes(raw[j])&&numeral.test(raw[j+1]||'')&&!slash){
    a.invalid=true;
    j+=2;
    if(unitOf(raw[j])){a.unit=unitOf(raw[j]);j++}
   }
   if(raw[j]==='+'&&!aliases.has(raw[j+1])&&!['sat','added','dietary','vitamin'].includes(raw[j+1]))a.invalid=true;
   if(!Number.isFinite(a.n)||a.n<0||a.n>1000000)a.invalid=true;
   if(a.invalid)warn('A range, inequality or unclear amount needs review.');
   out.push(a);i=j;continue;
  }
  if(!/^[a-z]/.test(word)){out.push({raw:word});i++;continue}
  let k,label,n;
  for(n=Math.min(4,raw.length-i);n>0;n--){
   label=raw.slice(i,i+n).join(' ');k=aliases.get(label);if(k)break;
  }
  if(!k){out.push({raw:word});i++;continue}
  let j=i+n;
  let unit=unitOf(label);
  if(raw[j]==='('||raw[j]==='['){
   const sub=unitOf(raw[j+1]);
   if(sub&&[']',')'].includes(raw[j+2])){unit=sub;j+=3}
  }else if(unitOf(raw[j])&&(!energyUnit(unitOf(raw[j]))||k==='kcal')){
   unit=unitOf(raw[j]);j++;
  }
  const token={key:k,label,unit,salt:saltName(label)};
  const last=out[out.length-1],before=out[out.length-2];
  // A bilingual or repeated header describes a single measurement.
  const pair=isLabel(last)?last:(last&&['/','|','(', '·'].includes(last.raw)?before:null);
  if(pair&&pair.key===k&&pair.salt===token.salt){
   pair.unit=unit||pair.unit;
   if(pair===before)out.pop();
   if(raw[j]===')')j++;
  }else out.push(token);
  i=j;
 }
 return out;
}
function read(input){
 const values={},warnings=[],issues=new Set(),observed=new Map(),blocked=new Set();
 const warn=s=>issues.add(s);
 if(String(input??'').length>12000)warn('Only the first 12,000 characters were read.');
 const list=tokenize(input,warn);
 function record(token,a){
  const k=token.key;
  if(a.invalid||a.used)return;
  a.used=true;
  const to=targets[k],from=a.unit||token.unit||(token.salt?'g':to);
  let v=a.n,rank=2;
  if(to==='kcal'&&energyUnit(from)){
   if(from==='kj'){v/=4.184;rank=1}
  }else if(to!=='kcal'&&factor[from]){
   v*=factor[from]/factor[to];
   if(token.salt){v/=2.5;rank=1}
  }else{
   warn('A value uses incompatible or unsupported units. Check the label.');return;
  }
  if(!Number.isFinite(v)||v>1000000){warn('An amount is out of range. Check the label.');return}
  v=Math.round(v*1000000)/1000000;
  const prior=observed.get(k);
  if(prior&&rank===prior.rank&&v!==prior.v){
   blocked.add(k);delete values[k];
   warn('Different amounts are listed for '+labels[k].split('|')[0]+'. Confirm the portion.');return;
  }
  if(prior&&rank<=prior.rank)return;
  if(prior)blocked.delete(k);
  observed.set(k,{rank,v});
  if(!blocked.has(k))values[k]=v;
 }
 function neighbor(i,direction){
  let j=i+direction,explicit=false;
  for(let count=0;count<6;count++,j+=direction){
   const t=list[j];if(!t)break;
   if(isAmount(t))return {amount:t,explicit};
   if(t.raw===':'||t.raw==='=')explicit=true;
   if(t.raw==='\n'&&direction===1&&count<3)continue;
   if(t.raw==='('&&direction===1)continue;
   if((t.raw==='–'||t.raw==='perportion')&&direction===1)continue;
   if(!separators.has(t.raw))break;
  }
  return null;
 }
 for(let i=0;i<list.length;i++){
  const t=list[i];
  if(!isLabel(t))continue;
  const prev=neighbor(i,-1),next=neighbor(i,1);
  const compatible=a=>!a.used&&!a.invalid&&(!a.unit||energyUnit(a.unit)===(t.key==='kcal'));
  const left=prev&&compatible(prev.amount)&&prev.amount;
  const right=next&&compatible(next.amount)&&next.amount;
  if(right&&next.explicit)record(t,right);
  else if(left&&left.unit)record(t,left);
  else if(right)record(t,right);
  else if(left&&!prev.explicit)record(t,left);
 }
 // A stand-alone energy unit also identifies calories (e.g. “420 kcal”).
 for(const a of list)if(isAmount(a)&&energyUnit(a.unit))record({key:'kcal'},a);
 warnings.push(...issues);
 return {values,warnings};
}
root.NutrientText={key,read};
})(window);
