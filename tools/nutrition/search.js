/* Generated from public data by tools/nutrition/build.py. See tools/nutrition/README.md. */
(function () {
'use strict';
const keys=/*KEYS*/[], rows=/*ROWS*/[], menus=/*MENUS*/[], featured=/*FEATURED*/0;
const norm = s => String(s||'').normalize('NFD').toLowerCase().replace(/[\u0300-\u036f’'.]/g,'')
    .replace(/\b(?:protin|protien|protine|proten|proteien)\b/g,'protein').replace(/yoghurt/g,'yogurt').replace(/[^a-z0-9]+/g,' ').trim()
    .replace(/([a-z]{2,}[^sui ])s\b/g,'$1');
const restaurants=()=>[...new Set(menus.map(m=>m.restaurant))];
const entries=rows.map((r,i)=>{
  const labels=[norm(r[1]),...r[4].split('|').map(norm).filter(Boolean)];
  return {r,labels,boost:i<featured||r[0]===0,text:' '+labels.join(' ')};
});
menus.forEach(m=>{
  const brand=norm(m.restaurant), name=norm(m.name);
  let labels=[name,brand+' '+name,brand.replace(' canada','')+' '+name];
  if(name.includes('mcnugget')) labels.push('mcnugget '+name.split(' ').pop(),'chicken nugget '+name.split(' ').pop());
  if(name.includes('frie')) labels.push('medium fries','medium french fries');
  entries.push({m,labels,brand,text:' '+brand+' '+labels.join(' ')});
});
const round=(x,d=100)=>Math.round(x*d)/d;
function scale(f, grams, unit) {
  grams=Number(grams);
  if(!Number.isFinite(grams)||grams<=0||!(f.grams>0))return {...f};
  const v={...f,grams:round(grams),unit:unit||round(grams)+' g'};
  keys.forEach(k=>{if(Number.isFinite(f[k]))v[k]=round(f[k]*grams/f.grams,1000);});
  return v;
}
function serving(e) {
  if(e.m)return {...e.m};
  const [id,name,unit,grams]=e.r;
  const v={name,unit,grams,source:id>0?'USDA FNDDS':id<0?'Health Canada · CNF 2015':'Recipe estimate · USDA / CNF'};
  if(id>0)v.url='https://fdc.nal.usda.gov/food-details/'+id+'/nutrients';
  if(id<0){
    v.url='https://food-nutrition.canada.ca/cnf-fce/';
    v.foodCode=-id;
  }
  keys.forEach((k,j)=>{let x=e.r[j+6];if(x!=null)v[k]=round(x*grams/100,1000);});
  return v;
}
function ranked(text,limit,restaurant,strict=false) {
  const q=norm(text), brand=norm(restaurant), terms=q.split(' ').filter(t=>t&&t!=='of'&&t!=='and');
  if(!q&&strict)return [];
  const result=[];
  for(const e of entries){
    if(brand&&(!e.brand||!e.brand.includes(brand)))continue;
    const exact=e.labels.includes(q);
    if(strict&&!exact&&(!terms.length||terms.some(t=>!e.text.includes(' '+t+' ')&&!e.text.endsWith(' '+t))))continue;
    if(!exact&&terms.some(t=>!e.text.includes(' '+t)))continue;
    let score=(e.boost?60:0)+(exact?300:0)+(e.labels[0]===q?10:0);
    if(q){
      if(e.labels.some(s=>s.startsWith(q)))score+=35;
      if(e.brand&&q.includes(e.brand.split(' ')[0]))score+=150;
      if(e.m&&!brand&&!q.includes(e.brand.split(' ')[0])&&!exact)score-=20;
      if(!exact)score-=e.labels[0].length/3;
    }
    result.push({e,score});
    if(!q&&result.length>=limit)break;
  }
  return result.sort((a,b)=>b.score-a.score).slice(0,limit).map(t=>t.e);
}
function quantity(s) {
  s=String(s||'').trim().toLowerCase().replace(/½/g,' 1/2').replace(/¼/g,' 1/4').replace(/¾/g,' 3/4').replace(/⅓/g,' 1/3').replace(/⅔/g,' 2/3').trim()
    .replace(/^(?:a|an|one)\s+/,'1 ').replace(/^two\s+/,'2 ').replace(/^three\s+/,'3 ').replace(/^half (?:an? )?/,'1/2 ');
  // Avoid interpreting the fat percentage or a named menu portion as a count.
  if(/^\d+\s*%/.test(s))return {s};
  const nuggets=s.match(/^(\d+)\s+(?:piece[s]? )?(?:chicken )?mc?nuggets?$/);
  if(nuggets)return {s:'Chicken McNuggets '+nuggets[1]};
  const suffix=s.match(/^(.+?)\s+(\d+(?:\.\d+)?\s*(?:kg|g|grams?|ml|oz|lbs?|cups?|tbsp|tsp))$/);
  if(suffix)s=suffix[2]+' '+suffix[1];
  const m=s.match(/^((?:\d+\s+)?\d+\/\d+|\d*\.?\d+)\s*(?:(kg|kilograms?|g|grams?|ml|millilit(?:er|re)s?|l|lit(?:er|re)s?|oz|ounces?|lbs?|pounds?|cups?|c|tablespoons?|tbsp|teaspoons?|tsp|slices?|pieces?|scoops?|servings?|bowls?|x)\b\s*)?(?:of\s+)?(.+)$/);
  if(!m)return {s};
  let amount=m[1].split(/\s+/).reduce((acc,item)=>{const [a,b=1]=item.split('/');return acc+a/b;},0);
  let u=m[2]||'';
  return {s:m[3].trim().replace(/^(?:medium|large|small)\s+/,''),amount,u};
}
function portion(e,{amount:n,u}) {
  const f=serving(e);
  if(n==null)return f;
  if(!(n>0&&n<100000))return null;
  if(/^kg|^kilogram/.test(u))return scale(f,n*1000);
  if(/^g/.test(u))return scale(f,n);
  if(/^oz|^ounce/.test(u))return scale(f,n*28.349523,n+' oz');
  if(/^lb|^pound/.test(u))return scale(f,n*453.59237,n+' lb');
  if(/^(?:c|t|m|l)/.test(u)){
    let cup=e.r&&e.r[5];
    if(/^1 cup/.test(f.unit))cup=f.grams;
    else if(f.unit==='1/2 cup')cup=2*f.grams;
    else if(f.unit.includes('tbsp'))cup=f.grams*16/parseFloat(f.unit);
    const ml=/^m/.test(u)?n:/^l/.test(u)?n*1000:/^c/.test(u)?n*240:/^ts|^tea/.test(u)?n*5:n*15;
    if(!cup)return null;
    return scale(f,cup*ml/240,round(n)+' '+u);
  }
  if(f.name==='Almonds'&&!u)return scale(f,1.2*n);
  if(f.name==='Strawberries'&&!u)return scale(f,12*n);
  if(f.name==='Blueberries'&&!u)return scale(f,2*n);
  if(f.name==='Grapes'&&!u)return scale(f,5*n);
  return n===1 ? f : scale(f,n*f.grams,round(n)+' × '+f.unit);
}
function search(query,limit=20,restaurant=''){
  const parsed=quantity(query);
  let found=ranked(parsed.s,limit,restaurant);
  if(!found.length&&parsed.amount!=null)return ranked(query,limit,restaurant).map(serving);
  return found.map(e=>portion(e,parsed)||serving(e));
}
function resolve(query,restaurant=''){
  const p=quantity(query);
  const hit=ranked(p.s,1,restaurant,true)[0];
  return hit ? portion(hit,p) : null;
}
function split(query,restaurant=''){
  const foods=[],missing=[];
  const named=String(query||'').trim();
  if(/^(?:(?:subway|mcdonald'?s)(?: canada)? )?(?:steak & cheese|bourbon bbq steak & cheddar|smashed avocado & turkey|peanut butter and jelly sandwich)$/i.test(named)) {
    const item=resolve(named,restaurant);
    if(item)return {foods:[item],missing};
  }
  for(let part of String(query||'').split(/\s*(?:[,;+\n]|\band\b|&)\s*/i)){
    part=part.trim();
    if(!part)continue;
    const f=resolve(part,restaurant);
    if(f)foods.push(f);else missing.push(part);
  }
  return {foods,missing};
}
function parse(query,restaurant=''){return split(query,restaurant).foods;}
window.Foods={search,resolve,parse,split,scale,restaurants,count:entries.length};
})();
