/* Plain text only. The UI displays and validates a draft before the diary is touched. */
(function(w){
'use strict';
const tidy=s=>String(s||'').replace(/^[\s#>*•·\-–—|\d.)]+|[\s:*|.–—-]+$/g,'').replace(/[*_`]/g,'').trim();
const isTotal=s=>/^(?:(?:grand|combined|meal|estimated|overall|daily|approximate)\s+)*(?:totals?|whole meal|entire meal|total du repas)(?:\b|$)/i.test(tidy(s));
const title=s=>String(s||'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,125);
const LIMIT=12000, MAX=16;
const issue=message=>({error:message,rows:[],warnings:[]});
const numbers=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const hasEnergy=s=>/\d/.test(s)&&/(?:\b(?:calories?|kcals?|energy|cal)\b|énergie|\d\s*kcals?\b)/i.test(s)&&!/(?:daily value|diet of|recommended|apport quotidien|diet is based|general nutrition advice)/i.test(s);
function jsonRows(t){
 if(!/^[{[]/.test(t))return null;
 let data;
 try{data=JSON.parse(t)}catch{return null}
 if(!data||typeof data!=='object')return null;
 const records=Array.isArray(data)?data:(Array.isArray(data.items)?data.items:[data]);
 const rows=[];
 for(const r of records.slice(0,MAX+1)){
  if(!r||typeof r!=='object')continue;
  let text=[];
  const name=[r.name,r.food,r.title].find(v=>typeof v==='string')||'';
  for(const fields of [r,r.nutrition,r.nutrients,r.macros]){
   if(!fields||typeof fields!=='object')continue;
   for(const [k,v] of Object.entries(fields)){
    if((typeof v!=='number'&&typeof v!=='string')||String(v).length>55)continue;
    const label=k.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/(.*)\s+(mcg|mg|kg|g|µg|kcal|kj)$/i,'$1 ($2)');
    if(w.NutrientText.key(label))text.push(label+': '+v);
   }
  }
  const basis=typeof r.serving==='string'?r.serving:numbers(r.grams)?r.grams+' g':'';
  if(text.length)rows.push({name,text:text.join('\n'),basis,total:isTotal(name)});
 }
 return rows.length?{rows,mode:rows.length>1?'items':'single',warnings:[]}:null;
}
function sections(text){
 const lines=text.split('\n').map(s=>s.trim()).filter(Boolean);
 const anchors=[];
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(!hasEnergy(line))continue;
  // One label can list energy twice or break out calories from fat.
  if(/(?:calories from fat|fat calories|calories provenant des lipides|reference intake)/i.test(line))continue;
  const energyUnit=row=>/(?:^|[^a-z])kj\b/i.test(row)?'kj':/(?:calories?\b|kcals?\b)/i.test(row)?'kcal':'';
  if(i&&anchors[anchors.length-1]===i-1&&energyUnit(line)&&energyUnit(lines[i-1])&&
      energyUnit(line)!==energyUnit(lines[i-1])&&/^[\s*•\-]*(?:\d|energy\b|énergie\b|calories?\b|kcals?\b)/i.test(line))continue;
  anchors.push(i);
 }
 if(anchors.length<=1)return {mode:'single',rows:[{text}],warnings:[]};
 const starts=[0];
 for(let j=1;j<anchors.length;j++){
  let i=anchors[j],prev=anchors[j-1];
  for(let n=0;n<2&&i-1>prev;n++){
   const before=tidy(lines[i-1]);
   if(!before||before.length>100||w.NutrientText.key(before)||Object.keys(w.NutrientText.read(lines[i-1]).values).length)break;
   const basis=/^(?:per\b|pour\b|serving|portion)/i.test(before);
   i--;if(!basis)break;
  }
  starts.push(i);
  if(starts.length>MAX)break;
 }
 const rows=starts.map((from,i)=>{
  const text=lines.slice(from,starts[i+1]).join('\n');
  const total=isTotal(lines[from])||isTotal(lines[anchors[i]]);
  return {text,total}
 });
 return {mode:'items',rows,warnings:[]};
}
function read(input){
 if(typeof input!=='string'||!input.trim())return issue('Paste a food name and nutrition values first.');
 if(input.length>LIMIT)return issue('This text is too long. Copy just the nutrition section, up to 12,000 characters.');
 const t=input.replace(/\r\n?/g,'\n').replace(/[\u200B-\u200F\uFEFF\u2066-\u2069\u202a-\u202e]/g,'').replace(/\u00a0/g,' ')
   .replace(/^\s*```(?:json|text|markdown|csv)?\s*\n?/i,'').replace(/\s*```\s*$/,'').trim();
 if(t.split('\n').length>450)return issue('Copy just the food and serving details. This paste has too many lines.');
 const json=jsonRows(t);
 const table=json?null:w.PasteTables.read(t);
 const source=json||table||sections(t);
 if(source.rows.length>MAX)return issue('Paste up to 16 foods at a time.');
 const rows=[],warnings=[...(source.warnings||[])];
 let common='';
 if(table){
   const first=t.split('\n').find(s=>s.trim())||'';
   if(first.length<110&&!/[|\t;,]/.test(first)&&!w.NutrientText.key(first))common=w.PasteServing.read(first).name||'';
 }
 for(const entry of source.rows){
   const raw=String(entry.text||'').trim();
   const n=w.NutrientText.read(raw);
   const valueCount=Object.values(n.values).filter(numbers).length;
   if(!valueCount){if(source.rows.length>1)warnings.push('A row with no readable amounts was skipped. Check for missing foods.');continue}
   const serving=w.PasteServing.read([entry.name,entry.basis,raw].filter(Boolean).join('\n'));
   const rowName=title(entry.name||serving.name||common);
   const total=!!entry.total||isTotal(rowName);
   const name=total?'Meal total':rowName;
   let grams=numbers(serving.grams)&&serving.grams>0?serving.grams:null;
   const measure=serving.measure==='mL'?'mL':'g';
   let unit=title(serving.unit||entry.basis||'1 serving');
   const notes=[...(n.warnings||[]),...(serving.warnings||[])];
   if(grams>100000){grams=null;unit='1 serving';notes.push('Check the serving size.')}
   const food={name,unit,measure,grams,source:'Pasted nutrition'};
   for(const [k,v] of Object.entries(n.values))if(numbers(v)&&/^[a-zA-Z][a-zA-Z0-9]{0,18}$/.test(k))food[k]=v;
   rows.push({food,total,basis:title(entry.basis||''),warnings:[...new Set(notes)],valueCount});
 }
 if(!rows.length)return issue('No nutrition amounts found. Include labels and numbers, such as Calories 320, Protein 20 g and Carbs 45 g.');
 const foods=rows.filter(r=>!r.total);
 const names=foods.map(r=>r.food.name.toLowerCase());
 const multipleBases=/(?:per|pour)\s*100\s*(?:g|ml)\b/i.test(t)&&/(?:per|pour)\s*(?:serving|portion)\b/i.test(t);
 let mode=rows.length===1?'single':source.mode;
 if(rows.length>1&&(multipleBases||!foods.length||(!table&&(names.some(s=>!s)||new Set(names).size!==names.length))))mode='options';
 if(mode==='items'&&rows.some(r=>r.total))warnings.push('The listed foods and their total are alternatives. Only one will be counted.');
 if(mode==='options'){
  const named=foods.filter(r=>r.food.name);
  if(named.length===1&&/(?:per|pour)\s*100\s*(?:g|ml)\b/i.test(t))
    for(const r of foods)if(!r.food.name)r.food.name=named[0].food.name;
  warnings.push('Choose the column or portion that matches what you ate.');
 }
 return {mode,rows,warnings:[...new Set(warnings)]};
}
// A plausibility check only. Never infer or change any grams to force a match.
function flag(f){
 const calories=f.kcal;
 if(!numbers(calories))return '';
 const carbs=Math.max(0,(f.carbs||0)-(f.fibre||0)), other=4*(f.protein||0)+9*(f.fat||0);
 const approx=4*carbs+other;
 if(approx>calories*1.35+35)return 'The nutrient amounts look high for the calories. Check the serving size and units, especially carbs. Fibre and sugar alcohols can affect this estimate.';
 if(f.measure!=='mL'&&f.grams>0&&(f.protein||0)+(f.carbs||0)+(f.fat||0)>f.grams*1.1+2)return 'Protein, carbs and fat add up to more than the serving weight. Check the amounts.';
 if(f.sugar!=null&&f.carbs!=null&&f.sugar>f.carbs+1)return 'Sugar is higher than total carbs. Check both values.';
 if(f.satFat!=null&&f.fat!=null&&f.satFat>f.fat+1)return 'Saturated fat is higher than total fat. Check both values.';
 return '';
}
w.PasteMeal=Object.freeze({read,flag,limit:LIMIT});
})(window);
