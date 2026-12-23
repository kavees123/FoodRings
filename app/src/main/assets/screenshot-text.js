/* Layout recovery for OCR only. Never rewrite a digit to force a nutrition match. */
(function(root){
'use strict';
// If OCR collapsed neighboring columns, recover a small macro table only
// when each row contains exactly the expected number of values.
function splitTable(lines,start){
 const header=lines[start].split(/\s+/);
 if(!/^(?:food|dish|ingredient|item|meal)$/i.test(header[0])||header.length<4||header.length>10)return;
 const labels=header.slice(1).map(root.NutrientText.key);
 if(labels.some(k=>!k)||!labels.includes('kcal')||new Set(labels).size!==labels.length)return;
 const fixed=[];
 for(let j=start+1;j<lines.length;j++){
  const row=lines[j];
  if(!row)continue;
  if(!/\d/.test(row))break;
  const match=row.match(/^([^\d\t]+?)\s+(\d.*)$/);
  if(!match||row.length>300)return;
  const nums=match[2].replace(/\s+«\s*(?=\d)/g,' ').split(/\s+(?=\d)/);
  if(nums.length!==labels.length||nums.some(v=>!/^\d+(?:[.,]\d+)?\s*(?:kcal|g|mg|mcg|µg)?$/i.test(v)))return;
  fixed.push([j,[match[1],...nums].join('\t')])
 }
 if(!fixed.length)return;
 lines[start]=header.join('\t');
 for(const [i,row] of fixed)lines[i]=row
}
function clean(s){
 const raw=String(s||'');
 if(raw.length>12000)return raw;
 const lines=raw.replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ')
  .split('\n').map(line=>line.trim().replace(/(?: {3,}| *\t+ *)/g,'\t'));
 for(let i=0;i<lines.length;i++){
  // A chat paragraph can wrap after the quantity in "12 g fat."
  if(i&&/\d\s*(?:kcal|mg|g|mcg|µg)$/i.test(lines[i-1])&&/^(?:fat|protein|carbs?|carbohydrates?|sodium|fibre|fiber|sugars?|calories?)[.!]?$/i.test(lines[i])&&
    !lines[i-1].includes('\t')&&/(?:,| and | of )/i.test(lines[i-1])){
    lines[i-1]+=' '+lines[i];lines[i]='';continue
  }
  if(/^(?:food|dish|ingredient|item|meal)\s+/i.test(lines[i]))splitTable(lines,i)
 }
 return lines.join('\n').trim();
}
function read(input){
 const text=clean(input);
 const result=root.PasteMeal.read(text);
 if(result.error)return result;
 const rows=result.rows;
 for(const r of rows)r.food.source='Screenshot';
 // Check paired columns against each other, without filling any missing fields.
 if(result.mode==='options'&&rows.length===2){
  const [a,b]=rows.map(r=>r.food);
  if(a.grams&&b.grams&&a.measure===b.measure&&a.grams!==b.grams&&a.name===b.name){
   const ratio=b.grams/a.grams;
   for(const [field,label] of Object.entries({kcal:'calories',carbs:'carbs',fat:'fat',protein:'protein',fibre:'fibre',sugar:'sugars',sodium:'sodium'})){
    if(a[field]==null||b[field]==null)continue;
    const expected=ratio*a[field],got=b[field];
    if(Math.abs(expected-got)>Math.max(.1,.04*Math.max(expected,got))){
      result.warnings.push('The two columns show different amounts of '+label+' for the same portion. Check the digits and units in the screenshot.');
      break;
    }
   }
  }
 }
 return result;
}
root.ScreenshotText=Object.freeze({read,clean});
})(window);
