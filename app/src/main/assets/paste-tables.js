/* Convert copied nutrition tables to individual, reviewable label/value blocks.
   Never add rows together, pick a serving, or infer an absent nutrient here. */
(function(root){
'use strict';
const clean=s=>String(s||'').replace(/\*\*|__|~~|\x60/g,'').trim()
 .replace(/^\*+|\*+$/g,'').replace(/[ \u00a0]+/g,' ').trim();
const simple=s=>clean(s).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[:.]+$/,'').trim();
const daily=s=>/%|\b(?:dv|daily values?|daily intake|valeur quotidienne|vq|rda|ri)\b/.test(simple(s));
const isUnit=s=>/^(?:kcal|kj|g|gram[s]?|mg|mcg|ug|[µμ]g|ml|iu|ui)$/i.test(s);
const isTotal=s=>/^(?:(?:grand|meal|combined|estimated|overall|daily|approx|repas|sub) )?(?:total|totals|subtotal|totaux|ensemble)(?:$|[ (:\-–—])/.test(simple(s));
const columnName=s=>/^(?:food|foods|food item|meal|ingredient|item|product|name|description|dish|component|restaurant|aliment|nom|produit|plat)\b/.test(simple(s));
const amountHeader=s=>/^(?:amount|qty|quantity|weight|mass|size|portion|servings?|serving size|basis|grams?|g|ml|oz|poids|quantite|format|taille|volume)\b/.test(simple(s));
const generic=s=>/^(?:amount|values?|quantite|amount eaten|nutrition|nutrient|teneur|valeur|quantity|content|nutritional value)$/.test(simple(s));
function option(s){
 const t=simple(s).replace(/^(?:amounts?|values?|quantity|nutrition|valeurs?|teneur) /,'');
 return /^(?:per|pour|par)\s*(?:servings?|portions?|item|cup|pack|unit|bowl|piece|container|slice|repas)\b/.test(t) ||
  /^(?:per|pour|par)\s*\d/.test(t) ||
  /^(?:serving size|taille de la portion|portion)\s*:?\s*\d/.test(t) ||
  /^(?:small|medium|large|regular|single|double|half|whole|one|servings?|portion|total package|full package|container|as prepared|as sold|prepared|unprepared|petit|moyen|grand)(?:$|\s*[(\d])/.test(t) ||
  /^(?:[\d.,/⁄ ]+|one |two |half |a )\s*(?:fl oz|g|kg|grams?|grammes?|ml|l|oz|cups?|tbsp|tsp|slices?|pieces?|bowls?|servings?|portions?|scoops?|packs?|containers?|bottles?|cans?|items?|units?)(?:$|\s*\()/.test(t);
}
function splitDelimited(line,delimiter){
 if(delimiter==='spaces')return line.trim().split(/ {2,}/).map(clean);
 if(delimiter==='|'){
  line=line.trim().replace(/^\|/,'').replace(/\|$/,'');
  return line.replace(/\\\|/g,'\u0001').split('|').map(s=>clean(s.replace(/\u0001/g,'|')));
 }
 // Quoted commas and doubled quotes in spreadsheet cells.
 const cells=[];let val='',quoted=false;
 for(let i=0;i<line.length;i++){
  const ch=line[i];
  if(ch==='"'&&(quoted||!val.trim())){
   if(quoted&&line[i+1]==='"'){val+='"';i++}else quoted=!quoted;
  }else if(!quoted&&ch===delimiter){cells.push(clean(val));val=''}
  else val+=ch;
 }
 if(quoted)return [];
 cells.push(clean(val));return cells;
}
function valueOnly(raw){
 // "12 g (16% DV)" keeps the measured 12 g. A percentage alone is not a mass.
 if(raw.length>240)return '';
 const v=raw.replace(/\s*[(\[]?\s*(?:[<>≤≥~≈]\s*)?\d+(?:[.,]\d+)?\s*%\s*(?:daily value|d[vV]|v[qQ]|valeur quotidienne|ri)?\s*[)\]]?/ig,' ').trim();
 return /\d/.test(v)&&!/%/.test(v)?v:'';
}
function nutrient(s){
 if(!s||daily(s))return null;
 return root.NutrientText.key(s);
}
function addLine(out,label,value,unit){
 const pair=label.match(/\b(kj|kcal)\s*[/|]\s*(kj|kcal)\b/i);
 const nums=value.match(/^([\d., ]+)\s*\/\s*([\d., ]+)$/);
 if(pair&&nums&&pair[1].toLowerCase()!==pair[2].toLowerCase()){
  out.push('Energy: '+nums[1].trim()+' '+pair[1], 'Energy: '+nums[2].trim()+' '+pair[2]);
  return;
 }
 if(unit&&/\d$/.test(value))value+=' '+unit;
 out.push(label.replace(/:$/,'')+': '+value);
}
function amount(label,value){
 if(!value)return '';
 const u=simple(label).match(/\b(g|ml|oz|grams?|kg|cups?)\b/)||simple(label).match(/\b(servings?)\b/);
 return u&&/^[\d.,/ ]+$/.test(value)?value+' '+u[0]:value;
}
function table(data,delimiter){
 if(data.length<2||data.length>160)return null;
 const width=Math.max(...data.map(row=>row.length));
 if(width<2||width>80)return null;
 // A copied table can omit an empty corner before multiple named columns.
 if(data[0].length===width-1&&data.slice(1).filter(r=>nutrient(r[0])).length>=2
   &&!data[0].some(nutrient)&&data[0].length>=2)data[0].unshift('');
 // Ragged comma-delimited input could be unquoted thousands or decimal commas.
 if((delimiter===','||delimiter===';')&&data.some(r=>r.length!==width))return null;
 const score=labels=>labels.filter(nutrient).length;
 const across=score(data[0]),down=score(data.map(r=>r[0]));
 if(!across&&!down)return null;
 const vertical=down>across||down===across&&!!nutrient(data[0][0]);
 if(vertical)data=Array.from({length:width},(_,i)=>data.map(row=>row[i]||''));
 const labels=data[0],fields=labels.map(nutrient);
 const cols=fields.map((k,i)=>k?i:-1).filter(i=>i>=0);
 if(!cols.length||cols.length<2&&!fields.includes('kcal'))return null;
 const names=labels.findIndex(columnName);
 const portions=labels.findIndex((s,i)=>!fields[i]&&!daily(s)&&amountHeader(s));
 const units=data.slice(1).find(r=>/^(?:units?|unites?)$/.test(simple(r[0])) ||
    (cols.length>=2&&cols.every(i=>isUnit(r[i]||''))));
 const rows=[],warnings=[];let skipped=0;
 for(const r of data.slice(1)){
  if(r===units||r.every(v=>!v))continue;
  // A percentage within a food name (e.g. "Cottage cheese 2%") is not a DV column.
  if(!fields[0]&&daily(r[0])&&!/\d\s*%/.test(r[0]))continue;
  const lines=[];
  for(const c of cols){
   const v=valueOnly(r[c]||'');
   if(v)addLine(lines,labels[c],v,units&&isUnit(units[c]||'')?units[c]:'');
  }
  const first=!fields[0]&&!daily(labels[0])?r[0]||'':'';
  if(!lines.length){
   if(first&&!cols.some(i=>/%/.test(r[i]||'')))skipped++;
   continue;
  }
  let name=names>=0?r[names]||'':'';
  let basis=portions>=0?amount(labels[portions],r[portions]):'';
  if(names<0&&portions!==0&&first&&!generic(first)){
   if(option(first))basis=first;
   else if(!/^\d+$/.test(first))name=first;
  }
  if(name&&option(name)&&!basis){basis=name;name=''}
  const portion=name.match(/^(.+?)\s*(?:\(|\s[-–—]\s)([^()]+)\)?$/);
  if(!basis&&portion&&option(portion[2])){name=portion[1].trim();basis=portion[2].trim()}
  const total=isTotal(name)||isTotal(first)||isTotal(basis);
  if(basis&&generic(basis))basis='';
  if(!basis&&option(labels[0])&&!fields[0])basis=labels[0];
  rows.push({name,text:lines.join('\n'),basis,total});
 }
 if(!rows.length||rows.length>60)return null;
 if(skipped)warnings.push('Some table entries had no usable nutrient amounts. Check the original.');
 const ordinary=rows.filter(r=>!r.total);
 if(rows.length>1&&ordinary.some(r=>!r.name&&!r.basis))return null;
 const unique=new Set(ordinary.map(r=>simple(r.name)).filter(Boolean));
 const servings=ordinary.length>1&&ordinary.every(r=>r.basis)&&unique.size<=1;
 const mode=rows.length===1?'single':servings?'options':'items';
 return {rows,mode,warnings};
}
function read(input){
 if(typeof input!=='string'||!input||input.length>12000||!root.NutrientText)return null;
 const lines=input.replace(/\r\n?/g,'\n').replace(/[\u200b\ufeff]/g,'').split('\n');
 for(const delimiter of ['\t','|',';',',','spaces']){
  let block=[];const found=[];
  function flush(){
   if(block.length>1){
    const result=table(block,delimiter);
    if(result)found.push(result);
   }
   block=[];
  }
  for(const line of lines){
   if(!line.trim())continue;
   if(delimiter==='spaces'?!/ {2,}/.test(line.trim()):!line.includes(delimiter)){flush();continue}
   const cells=splitDelimited(line,delimiter);
   if(cells.length<2){flush();continue}
   if(cells.every(s=>!s||/^:?-{2,}:?$/.test(s)))continue;
   block.push(cells);
  }
  flush();
  if(found.length>1)return null;
  if(found.length===1){
   const result=found[0];
   // A serving-size caption immediately above a table is common on labels.
   const caption=lines.slice(0,4).map(clean).find(l=>l.length<100&&!/[|\t;]/.test(l)&&
    /^(?:serving size|portion|taille de la portion|per serving|per portion|par portion)\s*[:(]?\s*\d/i.test(l));
   if(caption)for(const row of result.rows){
    if((result.mode==='single'&&!row.basis)||/^(?:amount )?(?:per serving|per portion|par portion)$/i.test(row.basis))
     row.basis=caption;
   }
   return result;
  }
 }
 return null;
}
root.PasteTables={read};
})(window);
