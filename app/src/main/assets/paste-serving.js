/* Local, bounded extraction of a portion and an optional short food title.
   A nutrient's own mass is never a fallback for the mass of the food. */
(function () {
  'use strict';
  const number = /(?:\d{1,3} +)?\d{1,3}\/\d{1,3}|\d{1,5}(?:[.,]\d{1,3})?|one|an?|une?|this|half(?: a)?/;
  const metric = /kilograms?|kilogrammes?|kg|grams?|grammes?|gr|g|millilit(?:er|re)s?|m[lL]|centilit(?:er|re)s?|cl|lit(?:er|re)s?|l/;
  const ounce = /(?:fl\.? *|fluid +)?(?:oz|ounces?)|onces?(?: +liquides?)?/;
  const count = /cups?|tbsp|tbs|tsp|tablespoons?|teaspoons?|tasses?|c(?:uillères?)?\.? à (?:soupe|thé|café)|bowls?|bols?|scoops?|slices?|tranches?|pieces?|pièces?|bars?|barres?|biscuits?|cookies?|muffins?|patties|patty|sandwich(?:es)?|tacos?|sachets?|packs?|packets?|packages?|bottles?|bouteilles?|cans?|pots?|pouches?|glasses|glass|verres?|contenants?|boîtes?|servings?|portions?|plates?|jars?|containers?|pizzas?|wraps?|bags?|cartons?/;
  const qty = '('+number.source+') *(?:- *)?('+metric.source+'|'+ounce.source+'|'+count.source+')\\b';
  const amounts = new RegExp('(^|[^a-z0-9/.,%-])'+qty,'ig');
  const titleAmount = new RegExp('^'+qty+'[. ]*','i');
  const nutrient = /\b(?:k?cals?|kcalories?|calories?|[ée]nergie|energy|kj|proteins?|prot[ée]ines?|carbohydrates?|carbs?|glucides?|sucres?|sugars?|lipides?|gras|fat|fats|fibres?|fibers?|sodium|salt|sel|cholest[ée]rol|potassium|calcium|iron|fer|vitamins?|vitamines?|magnesium|magn[ée]sium|water|eau)\b/i;
  const nutrientAfter = new RegExp('^ *(?:(?:of|de|in|total|added|dietary|saturated|unsaturated|net|trans|saturés?|healthy|natural|polyunsaturated|monounsaturated|complex|lean) +){0,3}'+nutrient.source,'i');
  const label = /(?:serving(?: +size| +weight)?|portion(?: +size| +weight)?|taille (?:de la |d.une )?portion|quantit[ée] (?:par|pour une) portion|poids (?:de la |par )?portion|weight|poids)/;
  const explicit = new RegExp('\\b'+label.source+'(?: +(?:is|of|de|est de|approx))? *[:=~-]? *$','i');
  const basis = /(?:\b(?:per|pour|par)|\/) *[:~-]? *$/i;
  const about = /(?:[\s:~≈(]*\b(?:about|approx(?:imately)?\.?|around|roughly|environ|environ de|près de|estimated at))?[\s:~≈(]*$/i;
  const titleLead = /(?:nutrition(?:al)?(?: facts?| information| values?| estimate| breakdown| content| info)?|macros?|nutrients?|calories?|breakdown|estimate|valeurs? nutritives?|valeurs? nutritionnelles?|informations? nutritionnelles?) *(?:(?:for|in|of|pour|de|du|des)\b *:? *|: *)/i;
  const subject = /^(.{1,120}?) +(?:contains?|provides?|offers?|has|have|with approximately|is about|is roughly|contient|fournit|apporte|renferme)\b/i;
  const clean = s => s.trim().replace(/^[\s:|,."“'‘()[\]–—-]+|[\s:|,."”'’()[\]–—-]+$/g,'');
  function lines(text) {
    return String(text||'').slice(0,12000).replace(/(\d)(?=[½¼¾⅓⅔⅛⅜⅝⅞])/g,'$1 ')
      .normalize('NFKC').replace(/⁄/g,'/').replace(/\r\n?/g,'\n')
      .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'')
      .replace(/[*_#\x60]/g,'').replace(/[ \t\u0000-\u0009\u000b-\u001f\u007f]+/g,' ')
      .replace(/^[ >•·●▪▶+\-–—]+/gm,'').replace(/[•·]/g,' | ').replace(/^\d{1,2}[.)] +/gm,'')
      .replace(/\b(serving size|portion size|taille de la portion|nom du produit|food name|product name) *:?\n(?=\S)/gi,'$1: ')
      .replace(/\n(?=\(\s*\d)/g,' ').split(/\n|;|[!?] +|\. +(?=[A-ZÀ-Ÿ])/)
      .map(s=>s.trim()).filter(Boolean);
  }
  function amount(q,raw) {
    let n=1;
    if(/^\d/.test(q)){
      const a=q.replace(',','.').split(/[ /]/);
      n=a.length===1?+a[0]:(a.length===3?+a.shift():0)+a[0]/a[1];
    }else if(/^half/i.test(q))n=0.5;
    if(!Number.isFinite(n)||n<=0)return null;
    const u=raw.toLowerCase(), fluid=/^fl|liquide/.test(u);
    const ml=fluid||/^(?:ml|cl|l|millil|centil)/.test(u);
    const weight=/^(?:kg|kilo|gr|g$)/.test(u), oz=!fluid&&/^(?:oz|ounce|once)/.test(u);
    const factor=/^(?:kg|kilo|l)/.test(u)?1000:/^(?:cl|centil)/.test(u)?10:oz?28.349523125:1;
    const grams=weight||oz||(ml&&!fluid)?Math.round(n*factor*100)/100:null;
    if(grams!==null&&(!grams||grams>100000))return null;
    const measure=ml?'mL':'g';
    const unit=grams&&!oz?grams+' '+measure:(/^\d/.test(q)?q:n)+' '+(fluid?'fl oz':oz?'oz':u);
    return {grams,measure,unit,oz};
  }
  function foodName(s){
    if(/https?:\/\/|www\.|[<>@]/i.test(s))return '';
    if(s.length>512&&!/[(|:–—]/.test(s.slice(0,120)))return '';
    s=clean(s.slice(0,512).replace(/\b(?:per|pour|par|serving size|portion size|nutrition facts?|valeur nutritive)\b.*$/i,'')
      .replace(/(?:[,|:–—]| - | +) *(?:about |approx\.? |environ )?(?:\d+(?:[.,]\d+)? +)?(?:kcal|calories?|energy|[ée]nergie|macros?|carbs?|fat|protein)\b(?= *[:~\d]| *$).*/i,''));
    for(let i=0;i<3;i++){
      s=clean(s.replace(/^(?:a|an|one|une?|your|about|approximately|environ|portion|serving) +(?=\d|portion |serving |of |de )/i,'')
        .replace(titleAmount,'').replace(/^ *(?:serving|portion)? *(?:of |de |du |des |d['’])/i,''));
    }
    s=clean(s.replace(/^(?:a|an|one|1) +(?=(?:small|medium|large|petit|moyen|grand)\b)/i,'')
      .replace(/ *(?:[(|:–—]| - |~\d|, *(?:about|approximately|environ) \d|, +il y a|, +there (?:are|is)).*$/,'').replace(/ +(?:has|contains?|provides?|is|are|with approximately|contient|apporte|et fournit)\b.*$/i,''));
    s=s.replace(/^an? +(?=[a-zÀ-ž])/i,'');
    if(/^(?:of|de|in|du|trans|dietary|added|saturated|unsaturated|monounsaturated|polyunsaturated|total|net|healthy|natural|complex|lean)(?: +(fat|fats|sugars?|carbs?|carbohydrates?|fiber|fibre|protein))?$/i.test(s))return '';
    if(!s||s.length>80||s.split(' ').length>10||!/[a-zÀ-ž]/i.test(s))return '';
    if(/[<>@=!?{}\[\]\/\\]|https?:|www\.|\d *(?:mg|g|ml|oz|kcal)\b|\d{5}|\d *$/i.test(s))return '';
    if(/^(?:here|yes|sure|okay|this|that|these|you|your|my|i|we|it|the following|for|based|recipe|yield|net|weight|poids|quantity|quantit[ée]|carbohydrates?|carbs?|fats?\b(?!-free)|fat from|voici|bien s[uû]r|cela|estimates?|daily|total|amount|servings?|portion|per|par|pour|about|approx|environ|size|values?|nutrition(?:al)?|food|item|meal|name|produit|aliment|nom|valeurs?|taille|vitamins?|added|saturated|calories?|energy|[ée]nergie|macros?|ingredients?|notes?|disclaimer|source|summary|breakdown|typical|depends|remember|let|please|keep|click|sign|log)\b/i.test(s))return '';
    if(/\b(?:you|your|we|my|our|would|will|provides?|gives?|makes?|yields?|there|might|should|can|may|vary|varies|based on|typically|generally|approximately|estimated|estimation|information|nutrition|kcal|calories?|servings?|portions?|container|label|daily value)\b/i.test(s))return '';
    if(nutrient.test(s)&&(!s.includes(' ')||/[\d:]/.test(s)))return '';
    return s;
  }
  function read(text) {
    const rows=lines(text), choices=[];
    let previous='', name='', rank=0, seenNutrients=false, serving=false;
    function title(s,score){
      if(score<=rank)return;
      const candidate=foodName(s);
      if(candidate){name=candidate; rank=score;}
    }
    for(const line of rows){
      const key=line.match(/^(?:food(?: name)?|name|meal|product(?: name)?|dish|item|nom(?: (?:de l['’]aliment|du (?:produit|plat)))?|produit|aliment|plat) *[:=|–—-] *(.*)$/i);
      const lead=line.match(titleLead);
      const topic=key?key[1]:lead?line.slice(lead.index+lead[0].length):line;
      const sentence=topic.match(subject);
      if(key)title(topic,95);
      if(lead)title(sentence?sentence[1]:topic,85);
      if(sentence)title(sentence[1],75);
      if(!seenNutrients)title(line,40);
      if(/\b(?:per serving|par portion|pour une portion)\b/i.test(line))serving=true;

      amounts.lastIndex=0;
      let match, prior=null;
      let count=0;
      while(count++<64&&(match=amounts.exec(line))){
        const p=amount(match[2],match[3]);
        if(!p)continue;
        const start=match.index+match[1].length,end=amounts.lastIndex;
        const before=line.slice(Math.max(0,start-256),start), after=line.slice(end,end+512);
        const pre=before.replace(about,'').trim(), following=after.trim();
        const ctx=pre.replace(titleLead,'').replace(/^(?:food|product|name|item|serving size|portion|aliment) *: */i,'');
        const titleFragment=lead&&start<=256&&start>lead.index?pre.slice(lead.index+lead[0].length):ctx;
        // Restrict numbers to structural positions; no arbitrary gram search.
        const per=basis.test(pre), marked=explicit.test(pre);
        if(/\b(?:net(?: weight| wt\.?)?|package weight|poids net)\s*[:=~-]?$/i.test(pre))continue;
        if(!pre&&nutrient.test(previous)&&!/\d/.test(previous)&&!/\b(?:serving|portion|bar|powder|shake)\b/i.test(previous))continue;
        const labelAfter=/^[ ,:]*(?:k?cal(?:ories?)?|energy|[ée]nergie|protein|fat|carb(?:s|ohydrate)?)\b *:?\s*\d/i.test(after);
        const product=/^\s*(?:of |de )?(?:protein (?:shake|powder|bar|drink|bites?|bowl)|fat-free)\b/i.test(after);
        if(!product&&!(labelAfter&&(per||marked))&&nutrientAfter.test(after.replace(/^ *[(,:\-] *|^ +from +/i,'')))continue;
        if(/^(?:per |par |dans )(?:container|package|bag|recipe|emballage|contenant)\b/i.test(following))continue;
        // In "2 eggs and a slice of toast", the slice isn't the whole meal.
        if(/\b(?:and|plus|et) *$/i.test(pre))continue;
        if(/^(?:of |de |du |d['’])/i.test(following))title(following,lead?90:65);
        const bridge=prior?line.slice(prior.end,start):'';
        // Also accept "one bowl of ramen (350 g)" when the food separates the
        // household measure from its weight. A nutrient label breaks the pair.
        if(prior&&!prior.grams&&p.grams&&bridge.length<=85&&/[,(]/.test(bridge)
          &&!nutrient.test(bridge)&&!/\b(?:per|pour|par|fat|carb|serving size)\b/i.test(bridge)
          &&/^[\s'’&()a-zÀ-ž,~≈.-]+$/i.test(bridge)&&!/\d/.test(bridge)){
          prior.grams=p.grams; prior.measure=p.measure; prior.oz=p.oz; prior.end=end; continue;
        }
        if(prior&&bridge.length<=45&&/^[\s(,=\/:~–—-]*(?:(?:about|approx\.?|environ|or|ou|de|of) *)?[(~ ]*$/i.test(bridge)
          &&(prior.grams===null)!==(p.grams===null)){
          if(prior.grams===null){prior.grams=p.grams; prior.measure=p.measure; prior.oz=p.oz;}
          else prior.unit=p.unit;
          prior.end=end;
          continue;
        }
        if(prior&&prior.oz&&p.grams&&p.measure==='g'&&/^[ (=/]*$/.test(bridge)){
          prior.grams=p.grams; prior.end=end; continue;
        }
        const intro=/\b(?:in|for|of|dans|de|du|using|based on|a|an|une?)$/i.test(pre);
        const naked=!pre||/^(?:food|amount|qty|quantity|quantit[ée]) *:?$/i.test(pre);
        const heading=!seenNutrients&&titleFragment.length<85&&
          !/\b(?:protein|carb|carbohydrate|fat|fiber|sugar|weight|net|servings?) *[:~-]? *$/i.test(pre)&&
          (!nutrient.test(titleFragment)||/\bprotein (?:powder|bar|shake|bowl)\b|\bprotein +[+&]/i.test(titleFragment))&&foodName(titleFragment);
        const finalFood=/\b(?:for|pour)(?: an?| une?)?$/i.test(pre)&&/^[a-zÀ-ž]/i.test(following)&&foodName(following);
        if(!marked&&!per&&intro&&nutrient.test(pre)&&!finalFood&&!lead&&!/\b(?:calories?|nutrition|[ée]nergie) (?:in|for|dans|pour)\b/i.test(pre))continue;
        if(!marked&&!per&&/\b(?:servings?|portions?)\b/i.test(p.unit)&&/\b(?:recipe|yield|makes?|servings?|ingredients?)\b/i.test(pre))continue;
        if(!per&&!marked&&!intro&&!naked&&!heading)continue;
        if(!product&&!per&&!marked&&/^(?:per|par|of|de)? *\b(?:added|total|dietary|fat|sugars?|protein|carb|fiber|fibre)\b/i.test(following))continue;
        const score=per?100:marked?90:naked?70:intro?65:55;
        if(heading&&!marked&&!per&&!intro)title(titleFragment,lead?85:55);
        if(naked||intro)title(following,lead?90:65);
        prior={...p,score,end};
        choices.push(prior);
      }
      if(nutrient.test(line)&&/\d/.test(line))seenNutrients=true;
      previous=line;
    }
    const warnings=[];
    choices.sort((a,b)=>b.score-a.score||Number(!!b.grams)-Number(!!a.grams));
    const best=choices[0]||{unit:serving?'1 serving':'',grams:null,measure:'g'};
    if(choices.some(p=>p.grams&&best.grams&&(p.grams!==best.grams||p.measure!==best.measure)))
      warnings.push('Several serving sizes found. Check which one the values use.');
    const {grams,measure,unit}=best;
    return {name,grams,measure,unit,warnings};
  }
  window.PasteServing={read};
})();
