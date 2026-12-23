(()=>{
'use strict';
if("scrollRestoration" in window.history)window.history.scrollRestoration="manual";
const A=window.Android, $=s=>document.querySelector(s),page=$('#page'),nav=$('#nav'),layer=$('#sheet');
const esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const nice=(n,d=1)=>n==null?'—':Number(n).toLocaleString('en-CA',{maximumFractionDigits:d});
const parse=(s,v={})=>{try{return JSON.parse(s)}catch{return v}};
const num=n=>n==null||n===''||!Number.isFinite(+n)||+n<0?null:+n;
const pad=x=>('0'+x).slice(-2), day=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const time=()=>pad(new Date().getHours())+':'+pad(new Date().getMinutes());
const showTime=t=>t&&/^\d\d:\d\d$/.test(t)?(+t.slice(0,2)%12||12)+t.slice(2)+(+t.slice(0,2)>=12?' PM':' AM'):'';
const id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const clone=o=>JSON.parse(JSON.stringify(o));
const datestr=s=>new Date(s+'T12:00:00').toLocaleDateString('en-CA',{weekday:'short',month:'short',day:'numeric'});
const shift=(s,i)=>{let d=new Date(s+'T12:00:00');d.setDate(d.getDate()+i);return day(d)};
const info={kcal:'Calories',protein:'Protein',carbs:'Carbs',fat:'Fat',fibre:'Fibre',sugar:'Sugars',sodium:'Sodium',satFat:'Saturated fat',transFat:'Trans fat',monoFat:'Monounsaturated fat',polyFat:'Polyunsaturated fat',addedSugar:'Added sugars',cholesterol:'Cholesterol',potassium:'Potassium',calcium:'Calcium',iron:'Iron',magnesium:'Magnesium',phosphorus:'Phosphorus',zinc:'Zinc',vitaminA:'Vitamin A',vitaminB1:'Vitamin B1',vitaminB2:'Vitamin B2',vitaminB3:'Vitamin B3',vitaminB5:'Vitamin B5',vitaminB6:'Vitamin B6',vitaminB12:'Vitamin B12',vitaminC:'Vitamin C',vitaminD:'Vitamin D',vitaminE:'Vitamin E',vitaminK:'Vitamin K',folate:'Folate',caffeine:'Caffeine',water:'Water'};
const keys=Object.keys(info),basic=keys.slice(0,7),unit=k=>k==='kcal'?'kcal':['vitaminA','vitaminB12','vitaminD','vitaminK','folate'].includes(k)?'µg':('protein carbs fat fibre sugar satFat transFat monoFat polyFat addedSugar water'.split(' ').includes(k)?'g':'mg');
const goals={kcal:2000,protein:120,carbs:230,fat:67,fibre:25,sugar:80,sodium:2300};
const fresh=()=>({format:'FoodRings1',goals:{...goals},meals:[],saved:[],recent:[],custom:[],products:{},pref:{theme:'dark',online:null,backup:false,autoNames:false}});
function valid(x){
 if(x?.format!=='FoodRings1'||typeof x.pref!=='object'||typeof x.products!=='object'||Array.isArray(x.products)||![x.meals,x.saved,x.custom].every(Array.isArray)||!x.pref||!x.goals||!x.products||!basic.every(k=>+x.goals[k]>0&&+x.goals[k]<100000))return false;
 const good=f=>typeof f?.name==='string'&&['restaurant','unit','source','measure','servingNote'].every(k=>f[k]==null||typeof f[k]==='string')&&[...keys,'grams'].every(k=>f[k]==null||typeof f[k]==='number'&&isFinite(f[k])&&f[k]>=0)&&f.name.length<=400&&num(f.kcal)!=null&&+f.kcal<=1000000&&(!f.code||/^\d{8,14}$/.test(f.code));
 const foodset=m=>m&&(m.customizations==null||typeof m.customizations==='string'&&m.customizations.length<=180)&&typeof m.name==='string'&&(!m.restaurant||typeof m.restaurant==='string')&&Array.isArray(m.items)&&m.items.length>0&&m.items.every(good);
 const identified=m=>foodset(m)&&typeof m.id==='string'&&/^[a-z0-9]+$/.test(m.id);
 const realDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&shift(d,0)===d;
 return validLogExtras(x,realDate)&&validCookData(x,good)&&validCorrections(x)&&x.custom.every(good)&&Object.values(x.products).every(good)&&
  x.meals.every(m=>identified(m)&&realDate(m.date)&&typeof m.time==='string'&&/^\d\d:\d\d$/.test(m.time)&&(!m.thumb||/^[a-zA-Z0-9+/=]{1,60000}$/.test(m.thumb)))&&
  x.saved.every(identified)&&Array.isArray(x.recent)&&x.recent.every(r=>foodset(r)&&realDate(r.expires));
}
function loadDiary(){const raw=A.load();return raw?parse(raw,null):fresh()}
let db=loadDiary(),ledgerOK=valid(db),screen='',draft=null,editing=null,scanCode='',date=day(),lastDay=date,query='',restaurant='',found=[],curr=null,done='',timer,settingsId=A.configureId(),returnTo='home',uiBack=null,busy=null,photoHint='',scanType='meal',extra={};
if(!ledgerOK)db=fresh();
const ic=name=>`<i data-lucide="${name}" aria-hidden="true"></i>`;
const icon=(a,n,label)=>`<button class="ico" data-act="${a}" aria-label="${esc(label)}">${ic(n)}</button>`;
const btn=(a,label,s='primary full',n='')=>`<button class="${s}" data-act="${a}">${n?ic(n):''}${label}</button>`;
const row=(a,n,title,subtitle='',end='')=>`<button class="action" data-act="${a}">${n?ic(n):''}<span class="grow"><b>${esc(title)}</b>${subtitle?'<small>'+esc(subtitle)+'</small>':''}</span>${end?'<span class="end">'+esc(end)+'</span>':ic('chevron-right')}</button>`;
const field=(key,name,value='',type='text',more='')=>`<label class="field">${esc(name)}<input id="${key}" type="${type}" value="${esc(value)}" ${more}></label>`;
const title=(t,more='')=>`<div class="title"><h2>${esc(t)}</h2>${more}</div>`;
const header=(t,last='')=>`<div class="head">${icon('back','arrow-left','Back')}<h1>${esc(t)}</h1>${last}</div>`;
const nut=(d,k)=>d[k]==null?'—':(d.partial?.[k]?'≥':'')+nice(d[k],k==='kcal'?0:1)+' '+unit(k);
function sum(items){
 const s={partial:{}};
 for(const k of keys){
  const vals=items.map(f=>num(f[k])).filter(v=>v!==null);
  if(vals.length<items.length){
   if(!vals.length||!basic.includes(k)){s[k]=null;continue}
   s.partial[k]=true;
  }
  s[k]=Math.round(vals.reduce((a,b)=>a+b,0)*1000)/1000;
 }
 return s;
}
function scale(f,x){
 let r={...f};for(const k of [...keys,'grams'])if(num(f[k])!=null)r[k]=Math.round(f[k]*x*10000)/10000;
 if(x!==1)r.unit=r.grams?nice(r.grams)+' '+(f.measure==='mL'?'mL':'g'):nice(x,2)+' × '+(f.unit||'serving');
 return r;
}
function portion(f){
 const mass=f.grams?nice(f.grams)+' '+(f.measure==='mL'?'mL':'g'):'';
 return [f.unit,mass&&!(f.unit||'').includes(mass)?mass:''].filter(Boolean).join(' · ')||'1 serving';
}
const list=d=>db.meals.filter(m=>m.date===d).sort((a,b)=>a.time.localeCompare(b.time));
const summ=d=>({date:d,...sum(list(d).flatMap(m=>m.items)),goals:db.goals});
function save(){
 if(!ledgerOK){toast('Storage could not be read. Restore from backup.');return false}
 db.rev=id();
 if(!valid(db)){toast('Check your entries before saving.');const old=loadDiary();ledgerOK=valid(old);db=ledgerOK?old:fresh();return false}
 if(A.save(JSON.stringify(db),JSON.stringify(summ(day()))))return true;
 toast('Unable to save. Check free storage or export a backup.');const stored=loadDiary();ledgerOK=valid(stored);db=ledgerOK?stored:fresh();return false;
}
function theme(){document.body.classList.toggle('light',db.pref.theme==='light'||(db.pref.theme==='auto'&&(A.isDark?!A.isDark():matchMedia('(prefers-color-scheme: light)').matches)))}
function dismissToast(){
 clearTimeout(timer);justAdded=null;const t=$('#toast');t.hidden=true;t.classList.remove('undoToast');t.textContent='';
}
function toast(s){dismissToast();const t=$('#toast');t.textContent=s;t.hidden=false;timer=setTimeout(dismissToast,3600)}
const icons=()=>window.lucide?.createIcons();
function close(){document.body.classList.remove('modal');layer.hidden=true;layer.innerHTML='';extra={}}
function sheet(name,body,actions={}){
 layer.innerHTML=`<div class="panel" role="dialog" aria-modal="true" aria-label="${esc(name)}"><div class="between top"><h2>${esc(name)}</h2>${icon('close','x','Close')}</div>${body}</div>`;
 layer.hidden=false;document.body.classList.add('modal');extra=actions;icons();
}
function ask(t,desc,yes,fn){sheet(t,`<p class="note">${esc(desc)}</p><div class="pair">${btn('close','Cancel','soft')}${btn('yes',esc(yes),'primary')}</div>`,{yes:()=>{close();fn()}})}
function mount(s,html,tab=null,back=home,keep=false){
 if(screen==='voice'&&s!=='voice')endVoice();if(screen==='ask'&&s!=='ask')askLeave();
 if(s!=='paste'&&s!=='pasteReview'&&s!=='screenshot'){releaseImage();pasteState=null}
 forgetResults();if(s!=='search'){replaceAt=-1;gapIndex=-1}
 dismissToast();if(s!=='saved'&&s!=='picker')recentView=[];let y=scrollY;close();screen=s;uiBack=back;page.className='pad';page.innerHTML=html;
 nav.hidden=!tab;
 nav.innerHTML=tab?[['home','house','Today'],['history','chart-no-axes-column','History'],['log','plus','Add food'],['saved','bookmark','Saved'],['settings','settings','Settings']].map(([a,n,t])=>a==='log'?`<button class="navplus" aria-label="Add food" data-act="log">${ic(n)}</button>`:btn(a,t,'navbtn '+(a===tab?'active':''),n)).join(''):'';
 icons();scrollTo(0,keep?y:0);
}
function back(){if(!layer.hidden)close();else if(uiBack)uiBack();else A.exit()}
function macro(s,tappable=false){
 const fields=['protein','carbs','fat'];
 return '<div class="macros">'+fields.map((k,i)=>{
  const c=['mint','lilac','peach'][i],p=Math.min(100,(s[k]||0)/db.goals[k]*100);
  if(!tappable)return `<div class="macro"><i class="dash" style="background:var(--${c})"></i>${info[k]}<strong style="color:var(--${c})">${nut(s,k)}</strong></div>`;
  return `<button class="macro" data-act="reportMetric:${k}" style="--tone:var(--${c})">
    <span class="macLabel">${info[k]}<span>${ic('chevron-right')}</span></span>
    <span class="mcVal"><strong>${nut(s,k)}</strong><small> / ${nice(db.goals[k])}</small></span>
    <span class="mcRail"><i style="width:${p}%"></i></span></button>`
 }).join('')+'</div>'+(fields.some(k=>s.partial?.[k]||s[k]==null)?'<small class="subtotal">≥ shows a subtotal. Tap a nutrient in Today to check missing values.</small>':'')
}
function energyDial(s){
 const p=Math.min(1,s.kcal/db.goals.kcal),a=(138+264*p)*Math.PI/180;
 const x=85+70*Math.cos(a), y=85+70*Math.sin(a),cx=85+70*Math.cos(138*Math.PI/180),cy=85+70*Math.sin(138*Math.PI/180);
 const arc=`M ${cx} ${cy} A70 70 0 1 1 ${170-cx} ${cy}`;
 const ticks=Array.from({length:45},(_,i)=>`<path d="M 85 27 v${i%4===0?6:3}" transform="rotate(${-132+i*6} 85 85)" stroke="currentColor" opacity="${i/44<=p ? .8 : .25}" stroke-width="1.3" stroke-linecap="round"/>`).join('');
 return `<button class="orbit" data-act="reportMetric:kcal" aria-label="${nice(s.kcal,0)} calories eaten. See foods">
 <svg viewBox="0 0 170 155" aria-hidden="true"><defs><linearGradient id="energyBeam" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#28b695"/><stop offset=".55" stop-color="#68e8ad"/><stop offset="1" stop-color="#d7ffa3"/></linearGradient></defs>
 <path d="${arc}" fill="none" stroke="var(--track)" stroke-width="12" stroke-linecap="round"/>
 ${p?`<path d="${arc}" fill="none" pathLength="100" stroke="url(#energyBeam)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${p*100} 100"/><circle cx="${x}" cy="${y}" r="6" fill="#e6ffcb"/><circle cx="${x}" cy="${y}" r="3.5" fill="#1c6e57"/>`:''}
 ${ticks}</svg>
 <span class="dialCenter">${ic('flame')}<span class="huge">${nice(s.kcal,0)}</span><span>kcal eaten</span></span>
 <span class="dialPercent">${nice(s.kcal/db.goals.kcal*100,0)}%</span></button>`
}
function totals(s){
 const delta=db.goals.kcal-s.kcal;
 return `<div class="box hero todayHero"><div class="dailyCore">
 ${energyDial(s)}
 <div class="dailySide"><div class="goalLine">${ic('target')} Daily goal</div>
 ${btn('goals',nice(db.goals.kcal,0)+' kcal','goalEdit','pencil')}
 <div class="balance"><b>${nice(Math.abs(delta),0)}</b><small>kcal ${delta<0?'over':'left'}</small></div>
 </div></div>${macro(s,true)}</div>`
}
function mealrow(m,act='meal'){
 const foods=m.items,kind=m.restaurant?'store':/coffee|latte|cappuccino|tea\b/i.test(m.name)?'coffee':/yogurt|oatmeal|granola|porridge|cereal/i.test(m.name)?'wheat':/smoothie|protein shake/i.test(m.name)?'cup-soda':/chicken|turkey/i.test(m.name)?'drumstick':/apple|berry|fruit/i.test(m.name)?'apple':'salad';
 return `<button class="action" data-act="${act}:${esc(m.id)}">${m.thumb?'<img class="thumb" alt="" src="data:image/jpeg;base64,'+esc(m.thumb)+'">':'<span class="thumb">'+ic(kind)+'</span>'}<span class="grow"><b>${esc(m.name)}</b><small>${esc([m.restaurant,act==='meal'?showTime(m.time):'',foods.some(x=>x.estimated)?'Estimated':''].filter(Boolean).join(' · ')||'Saved meal')}</small></span><span class="end">${nut(sum(foods),'kcal')}</span></button>`
}
const empty=(n,h,s,b='')=>`<div class="box empty">${ic(n)}<h3>${esc(h)}</h3><p class="sub">${esc(s)}</p>${b}</div>`;
function frMark(){
 return `<svg class="frMark" viewBox="0 0 40 40" aria-hidden="true">${[17,11,5].map((r,i)=>`<circle cx="20" cy="20" r="${r}" pathLength="100" fill="none" stroke="var(--${['mint','lilac','peach'][i]})" stroke-width="4.3" stroke-dasharray="${[79,72,62][i]} 100" stroke-linecap="round" transform="rotate(${[-73,-110,-93][i]} 20 20)"/>`).join('')}</svg>`
}
function home(){
 date=day();const s=summ(date),meals=list(date);
 mount('home',`<div class="frHead"><div class="frBrand">${frMark()}<span>FoodRings</span></div><div class="todayTools">
 <button class="askNow" data-act="ask" aria-label="Ask AI">${ic('sparkles')}Ask AI</button>
 <button class="ico privacyNow" data-act="prHome" aria-label="Privacy dashboard" title="Privacy dashboard">${ic(blockedNet()?'shield-check':'shield')}</button>
 ${icon('reportWeek','chart-no-axes-column','Seven-day report')+icon('designer','panels-top-left','Widget design')}</div></div>
 ${transferBanner()}
 <div class="between frToday"><h1>Today</h1><button data-act="history">${datestr(date)}${ic('chevron-down')}</button></div>
 ${totals(s)}<div id="pending"></div>
 ${drinkCard(date)}
 <div class="frTools">${[['photo','camera','Photo','mint'],['search','search','Search','blue'],['paste','clipboard-paste','Paste','lilac'],['screenshot','scan-text','Screenshot','peach'],['voice','mic','Voice','pink']].map(([a,i,n,c])=>`<button data-act="${a}" style="--t:var(--${c})" aria-label="${a==='paste'?'Paste nutrition':a==='photo'?'Log photo':n}"><span>${ic(i)}</span>${n}</button>`).join('')}</div>
 <div class="miniActions">${btn('learnIdeas','Food ideas','link','sparkles')}${canRepeat()?btn('showRecent','Recent foods','link','history'):btn('barcode','Barcode','link','barcode')}</div>
 ${title('Meals',btn('nutrients','All nutrients','link','chevron-right'))}
 ${meals.length?'<div class="group mealList">'+[...meals].reverse().map(m=>mealrow(m)).join('')+'</div>':empty('salad','Your first meal','Choose a shortcut above or add a meal here.',btn('log','Add food','link','plus'))}
 <div class="group">${(canRepeat()?row('barcode','barcode','Scan barcode'):'')+row('restaurant','store','Find a restaurant')+row('reportWeek','chart-column','Weekly nutrition','Review your last seven days')}</div>
 ${!db.customGoals?'<p class="note">Goals are examples. '+btn('goals','Set your own','link')+'</p>':''}`,'home',null);
 pending();A.update(JSON.stringify(s))
}
function drinkTotal(d){return (db.drinks||[]).filter(x=>x.date===d).reduce((s,x)=>s+x.ml,0)}
function drinkCard(d){
 const ml=drinkTotal(d),goal=db.drinkGoal||2000,progress=Math.min(1,ml/goal);
 return `<div class="drinkCard"><button class="drinkMain" data-act="water:${d}">
 <span class="glass">${ic('droplet')}</span><span><b>Water</b><small>${nice(ml,0)} / ${nice(goal,0)} mL</small></span>
 <span class="drinkRail">${Array.from({length:8},(_,n)=>`<i><u style="height:${Math.min(100,Math.max(0,(progress*8-n)*100))}%"></u></i>`).join('')}</span></button>
 <button class="waterPlus" aria-label="Log 250 mL of water" data-act="waterQuick:${d}">+250</button></div>`
}
function recordDrink(d,ml){
 if(!inHistory(d))return toast('Choose a day in your diary.');
 if(!Number.isInteger(ml)||ml<1||ml>10000)return toast('Enter 1 to 10,000 mL.');
 (db.drinks??=[]).push({date:d,time:time(),id:id(),ml});
 if(!save())return;
 close();if(screen==='history')history();else home();
 toast(nice(ml)+' mL logged. Tap Water to edit.')
}
function waterPanel(d=date){
 if(!inHistory(d))d=day();
 const drinks=(db.drinks||[]).filter(x=>x.date===d).reverse();
 sheet('Water',`<div class="waterTitle">${ic('droplets')}${nice(drinkTotal(d),0)} mL <small>· ${d===day()?'Today':datestr(d)}</small></div>
 <div class="drinkSizes">${[250,500,750].map(v=>btn('waterSize:'+v,'+'+v+' mL','soft')).join('')}</div>
 <div class="waterFields">${field('waterAmount','Other amount (mL)','','number','step="1" min="1" inputmode="numeric" placeholder="350"')}${btn('waterAdd','Add','primary','plus')}</div>
 <div class="waterFields">${field('drinkGoal','Daily water goal (mL)',db.drinkGoal||2000,'number','step="1" min="1" inputmode="numeric"')}${btn('waterGoal','Save','soft')}</div>
 <p class="note">This tracks plain water you log separately from food. The initial goal is an editable example.</p>
 ${drinks.length?'<div class="group">'+drinks.map(x=>row('waterRemove:'+x.id,'droplet',nice(x.ml)+' mL',showTime(x.time),'Remove')).join('')+'</div>':''}`,{
  waterSize:n=>recordDrink(d,+n),waterAdd:()=>recordDrink(d,+$('#waterAmount').value),
  waterGoal:()=>{let v=+$('#drinkGoal').value;if(!Number.isInteger(v)||v<1||v>100000)return toast('Enter a whole number of mL.');db.drinkGoal=v;if(save()){close();screen==='history'?history():home();toast('Water goal saved')}},
  waterRemove:k=>{db.drinks=db.drinks.filter(x=>x.id!==k);if(save()){close();screen==='history'?history():home();waterPanel(d)}}
 })
}


function history(){
 if(!inHistory(date))date=day();
 const meals=list(date),s=summ(date),week=Array.from({length:7},(_,i)=>shift(day(),i-6)),tot=week.map(summ),big=Math.max(...tot.map(d=>d.kcal),db.goals.kcal);
 const active=tot.filter(d=>list(d.date).length);
 mount('history',`<div class="between"><h1>History</h1>${btn('todayhist','Today','link')}</div>
 <div class="row">${icon('prev','chevron-left','Previous date')}${field('past','Log date',date,'date','min="'+firstDay()+'" max="'+day()+'"')}${icon('next','chevron-right','Next date')}</div>
 <div class="box"><div class="between"><b>Last 7 days</b><span class="sub">kcal eaten</span></div><div class="chart">${tot.map(d=>`<button data-act="hist:${d.date}" aria-pressed="${date===d.date}"><span class="tin">${nice(d.kcal,0)}</span><span class="track"><i style="height:${100*d.kcal/big}%"></i></span>${new Date(d.date+'T12:00:00').toLocaleDateString('en-CA',{weekday:'short'})}</button>`).join('')}</div>
 <div class="sub">${active.length?nice(active.reduce((a,b)=>a+b.kcal,0)/active.length,0)+' kcal average over '+active.length+' logged day'+(active.length>1?'s':''):'No meals during this week'}</div></div>
 ${reportWeekLink()}
 ${title(datestr(date),btn('nutrients','All nutrients','link'))}${totals(s)}${drinkCard(date)}
 ${meals.length?'<div class="group">'+meals.map(m=>mealrow(m)).join('')+'</div>':''}
 ${btn('log','Add food for this date','soft full','plus')}
 <p class="note">History shows today and the six previous days. Saved keeps recent foods for 10 days.</p>`,'history');
 $('[data-act="prev"]').disabled=date<=firstDay();$('[data-act="next"]').disabled=date>=day();
 $('#past').onchange=e=>{if(inHistory(e.target.value)){date=e.target.value;history()}else e.target.value=date};
}
// Compute net carbs per food. UK CoFID's carbohydrate already excludes fibre.
const reportKeys=[...basic,'netCarbs',...keys.slice(7)];
const reportName=k=>k==='netCarbs'?'Net carbs':info[k];
const reportUnit=k=>k==='netCarbs'?'g':unit(k);
const reportColour=k=>k==='carbs'||k==='netCarbs'?'lilac':k==='fat'||k==='sodium'?'peach':'mint';
const reportHas=(f)=>f.carbsExcludeFibre===true||(/\bCoFID\b/i.test(f.source||'')&&f.carbsExcludeFibre!==false);
function reportNet(f){
 const c=num(f.carbs);
 if(c==null||c===0||reportHas(f))return c;
 const fibre=num(f.fibre);
 return fibre==null?null:Math.max(0,c-fibre);
}
function reportValue(f,k){return k==='netCarbs'?reportNet(f):num(f[k])}
function reportTotal(foods,k){
 let amount=0,known=0;
 for(const f of foods){
  const v=reportValue(f,k);
  if(v!==null){amount+=v;known++}
 }
 return {v:known?Math.round(amount*10000)/10000:null,missing:foods.length-known};
}
function reportAmount(t,k){
 if(t.v==null)return '—';
 return (t.missing?'≥':'')+nice(t.v,k==='kcal'?0:1)+' '+reportUnit(k);
}
function foodBadge(f){
 const missing=['protein','carbs','fat'].filter(k=>num(f[k])==null);
 const source=String(f.source||'');
 let label='Database',tone='mint';
 if(typeof PasteMeal!=='undefined'&&PasteMeal.flag(f)){label='Check values';tone='warn'}
 else if(missing.length){label=missing.length===1?'Missing '+info[missing[0]].toLowerCase():'Missing macros';tone='peach'}
 else if(/my correction/i.test(source))label='Corrected';
 else if(f.estimated||/estimate|photo|vision|food-101/i.test(source)){label='Estimate';tone='peach'}
 else if(/nutrition label|screenshot|pasted/i.test(source)){label=/pasted/i.test(source)?'Pasted':'Label';tone='lilac'}
 else if(/open food facts/i.test(source))label='Product';
 else if(/my food|manual/i.test(source)||!source)label='Entered';
 else if(/recipe/i.test(source))label='Recipe';
 else if(f.restaurant)label='Menu';
 return `<span class="rpBadge" style="color:var(--${tone})">${label}</span>`
}
function reportRows(d){
 if(!d)return (draft?.items||[]).map((f,i)=>({f,i}));
 return list(d).flatMap(m=>m.items.map((f,i)=>({m,f,i})));
}
function reportDate(){
 const selected=$('#sheet [data-rp-day]')?.dataset.rpDay;
 if(selected&&inHistory(selected))return selected;
 return screen==='review'&&draft?'':screen==='history'&&inHistory(date)?date:day()
}
const reportWeekLink=()=>btn('reportWeek','7-day report','soft full rpLaunch','chart-column');
const reportNetNote='Net carbs are estimated per food. UK CoFID already excludes fibre. Other entries assume total carbs include fibre unless marked otherwise.';
function details(s,items){
 const d=typeof items==='string'?items:s?.date||reportDate();
 const foods=Array.isArray(items)?items:reportRows(d).map(r=>r.f);
 const totals=reportKeys.map(k=>[k,reportTotal(foods,k)]);
 const partial=totals.some(([k,t])=>basic.includes(k)&&t.missing);
 const entry=([k,t])=>`<button class="rpLine" data-act="reportMetric:${k}">
  <span>${reportName(k)}</span><b style="color:var(--${reportColour(k)})">${reportAmount(t,k)}</b>${ic('chevron-right')}</button>`;
 sheet('Nutrients',`<section class="rp" data-rp-day="${esc(d)}">
 <p class="note">${partial?'≥ shows a known subtotal. A dash means no value is available. ':''}Tap a nutrient to see each food and correct its values.</p>
 <div class="rpRows">${totals.slice(0,8).map(entry).join('')}</div>
 <p class="note">${reportNetNote}</p>
 <details><summary>More nutrients</summary><div class="rpRows">${totals.slice(8).map(entry).join('')}</div></details>
 ${d?reportWeekLink():''}</section>`)
}
function reportBreakdown(k,d,fromWeek=false){
 if(!reportKeys.includes(k))return;
 const rows=reportRows(d),total=reportTotal(rows.map(r=>r.f),k);
 const ranked=rows.map(({m,f,i},index)=>({m,f,i,index,v:reportValue(f,k)}))
  .sort((a,b)=>(b.v??Infinity)-(a.v??Infinity));
 const entries=ranked.map(({m,f,index,v})=>{
  const percent=total.v>0&&v!=null?Math.min(100,100*v/total.v):0;
  const source=m?[showTime(m.time),m.name!==f.name?m.name:''].filter(Boolean).join(' · '):portion(f);
  return `<button class="rpFood" data-act="reportEdit:${index}">
   <span class="rpFoodName"><b>${esc(f.name)}</b><small>${esc(source)}</small>${foodBadge(f)}</span>
   <span class="rpValue ${v==null?'rpMissing':''}">${v==null?'Add value':reportAmount({v},k)}${ic('pencil')}</span>
   ${v==null?'':`<span class="rpTrack"><i style="width:${percent}%"></i></span>`}</button>`
 }).join('');
 const missing=total.missing;
 sheet(reportName(k),`<section class="rp" data-rp-day="${esc(d)}" data-rp-key="${k}" style="--rp:var(--${reportColour(k)})">
  <div class="rpLead"><span class="kicker">${d?datestr(d):'This meal'}</span>
  <div class="huge">${reportAmount(total,k)}</div>
  <small>${!rows.length?'No foods logged.':missing?`${missing} of ${rows.length} foods missing values. Only known amounts are counted.`:'All foods have a value.'}</small></div>
  ${k==='netCarbs'?'<p class="note">'+reportNetNote+'</p>':''}
  ${rows.length?'<p class="note">Tap a food to edit its nutrition. Save the meal to update your totals.</p><div class="rpRows">'+entries+'</div>':''}
  <div class="between">${btn('reportDetails','All nutrients','link','list')}${d?btn('reportWeek',fromWeek?'Back to report':'7-day report','link','chart-column'):''}</div>
 </section>`)
}
let reportOnly=false,reportKey='kcal';
function reportComplete(d){return Array.isArray(db.completeDays)&&db.completeDays.includes(d)}
function reportWeek(d=reportDate(),k=reportKey){
 if(!reportKeys.includes(k))return;
 if(!inHistory(d))d=day();
 reportKey=k;
 const days=Array.from({length:7},(_,i)=>{
  const id=shift(day(),i-6),foods=reportRows(id).map(r=>r.f);
  return {id,logged:foods.length>0,complete:reportComplete(id),...reportTotal(foods,k)}
 });
 const selected=days.find(x=>x.id===d)||days[6],goal=num(db.goals[k]);
 const included=days.filter(x=>x.logged&&(!reportOnly||x.complete)),measured=included.filter(x=>x.v!=null&&!x.missing);
 const avg=measured.length?measured.reduce((s,x)=>s+x.v,0)/measured.length:null;
 const max=Math.max(1,goal||0,...days.map(x=>x.v||0));
 const columns=days.map(x=>{
  const percent=(x.v||0)*100/max;
  const name=new Date(x.id+'T12:00:00').toLocaleDateString('en-CA',{weekday:'short'});
  return `<button class="rpDay" data-act="reportDay:${x.id}" aria-pressed="${x.id===d}"
   aria-label="${datestr(x.id)}, ${x.logged?reportAmount(x,k):'no foods'}${x.complete?', complete':''}">
   <span class="rpBar ${x.missing?'rpPartial':''}"><i style="height:${percent}%"></i></span>
   <span>${name}</span><small>${+x.id.slice(-2)}</small><i class="rpDot ${x.complete&&x.logged?'isComplete':''}"></i></button>`
 }).join('');
 const mark=selected.complete?'Reopen day':'Mark day complete';
 const missing=included.length-measured.length;
 sheet('7-day report',`<section class="rp" style="--rp:var(--${reportColour(k)})" data-rp-day="${selected.id}">
  <div class="rpTabs">${['kcal','protein','carbs','fat'].map(key=>`<button data-act="reportWeekMetric:${key}" aria-pressed="${key===k}">${info[key]}</button>`).join('')}</div>
  <select id="rpChoose" aria-label="Report nutrient">${reportKeys.map(key=>`<option value="${key}" ${key===k?'selected':''}>${reportName(key)}</option>`).join('')}</select>
  <div class="rpPlot"><div class="between"><span class="kicker">Daily average</span>
   <small>${measured.length} ${measured.length===1?'day':'days'} counted</small></div>
   <div class="huge" id="rpAvg">${reportAmount({v:avg},k)}</div>
   <div class="rpBars">${goal?`<span class="rpTarget" style="top:${(1-goal/max)*100}%"></span>`:''}${columns}</div>
   <div class="rpLegend">${goal?'<span>Daily goal '+nice(goal)+' '+reportUnit(k)+'</span>':''}<span>Complete</span></div>
  </div>
  <button class="rpFilter" data-act="reportOnly" aria-pressed="${reportOnly}">${ic(reportOnly?'check-square':'square')}Average complete days only</button>
  <p class="note">${!included.length?(reportOnly?'Mark a logged day complete below to include it.':'Add a meal to start the report.'):missing?'Striped bars show incomplete values. The average skips days with missing amounts.':'Only logged days with known amounts count towards the average.'}</p>
  <div class="rpCard"><button class="rpLine" data-act="reportDayDetail:${k}"><span>${datestr(selected.id)}</span><b>${selected.logged?reportAmount(selected,k):'No foods'}</b>${ic('chevron-right')}</button>
  ${selected.logged?`<button class="rpMark" data-act="reportComplete:${selected.id}">${ic(selected.complete?'check-circle':'circle')}${mark}</button>`:''}</div>
  ${k==='netCarbs'?'<p class="note">'+reportNetNote+'</p>':''}
 </section>`);
 $('#rpChoose').onchange=e=>reportWeek(selected.id,e.target.value)
}
function reportAction(a,param){
 const d=reportDate();
 switch(a){
 case 'reportWeek':return reportWeek(d);
 case 'reportMetric':return reportBreakdown(param,d);
 case 'reportDayDetail':return reportBreakdown(param,d,true);
 case 'reportDetails':return details(d?summ(d):sum(draft.items),d||draft.items);
 case 'reportWeekMetric':return reportWeek(d,param);
 case 'reportOnly':reportOnly=!reportOnly;return reportWeek(d);
 case 'reportDay':if(inHistory(param))return reportWeek(param);return;
 case 'reportComplete':{
  const target=param||d;
  if(!inHistory(target)||!list(target).length)return;
  const set=new Set(Array.isArray(db.completeDays)?db.completeDays:[]);
  if(set.has(target))set.delete(target);else set.add(target);
  db.completeDays=[...set].filter(inHistory).sort();
  if(save())reportWeek(target);
  return
 }
 case 'reportEdit':{
  const k=$('#sheet [data-rp-key]')?.dataset.rpKey,entry=reportRows(d)[+param];
  if(!entry||!reportKeys.includes(k))return;
  const {m,f,i}=entry;
  if(m)past(m,true);
  if(!draft?.items[i])return;
  const key=k==='netCarbs'?(num(f.carbs)==null||reportHas(f)?'carbs':'fibre'):k;
  manual(clone(f),i,false,'Check '+info[key].toLowerCase()+' for this portion. Leave unknown amounts blank.');
  const field=$('#f_'+key);
  if(field){const area=field.closest('details');if(area)area.open=true;field.focus();field.scrollIntoView({block:'center'})}
  return
 }
 }
}

// Meals in the diary still have dates. The separate, short-lived collection
// contains only reusable portions for the three days outside diary history.
const norm=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ');
const itemKey=f=>JSON.stringify([norm(f.name),String(f.code||f.barcode||'')]);
const mealKey=m=>JSON.stringify([norm(m.name),norm(m.restaurant),m.items.map(itemKey).sort()]);
const recipe=m=>({name:m.name,restaurant:m.restaurant||'',...(m.branch?{branch:m.branch}:{}),...(m.customizations?{customizations:m.customizations}:{}),items:clone(m.items)});
const firstDay=()=>shift(day(),-6);
const inHistory=d=>d>=firstDay()&&d<=day();
const canRepeat=()=>db.meals.some(m=>inHistory(m.date))||db.recent.some(r=>r.expires>day());
let recentView=[],individual=false,justAdded=null,lastRepeat=0;
function recentEntries(){
 const today=day(),start=shift(today,-6);
 const meals=db.meals.slice().reverse().filter(m=>m.date>=start&&m.date<=today)
  .sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
 const seen=new Set(),out=[];
 function collect(name,restaurant,items,expires){
  const entry={name,restaurant:restaurant||'',items,expires};
  const k=mealKey(entry);if(seen.has(k))return;
  seen.add(k);out.push(entry);
 }
 // Equal names at different restaurants are separate choices. Most recent
 // portions win, including when the same meal has been logged several times.
 for(const m of meals.concat(db.recent)){
  const expires=m.date?shift(m.date,10):m.expires;
  if(expires<=today)continue;
  if(individual){
   for(const f of m.items)collect(f.name,f.restaurant||m.restaurant,[f],expires);
  }else collect(m.name,m.restaurant,m.items,expires);
 }
 return out;
}
function renderRecents(){
 const box=$('#recentList');if(!box)return;
 const picking=screen==='picker',q=norm($('#recentSearch')?.value);
 recentView=recentEntries();
 let rows='';
 for(const [i,m] of recentView.entries()){
  const names=m.items.map(f=>f.name).join(', ');
  const text=norm([m.name,m.restaurant,names].join(' '));
  if(q&&!q.split(' ').every(t=>text.includes(t)))continue;
  const s=sum(m.items),what=m.items.length===1?portion(m.items[0]):names;
  const detail=[m.restaurant,what].filter(Boolean).join(' · ');
  rows+=`<div class="repeatRow">
    <button class="repeatBody" data-act="recent:${i}" aria-label="${esc((picking?'Add ':'Review ')+m.name)}">
      <b>${esc(m.name)}</b><small>${esc(detail)}</small>
      <span class="repeatValues">${m.items.some(f=>f.estimated)?'≈ ':''}${nut(s,'kcal')}${s.protein==null?'':' <span>· '+nut(s,'protein')+' protein</span>'}</span>
    </button>
    <button class="logNow" data-act="${picking?'recent':'repeat'}:${i}" aria-label="${esc(picking?'Add '+m.name+' to meal':'Log '+m.name+' for today')}">${ic('plus')}${picking?'Add':'Log'}</button>
  </div>`;
 }
 box.innerHTML=rows?'<div class="group recentRows">'+rows+'</div>':
  (q?'<p class="note">No recent matches. Try another food or restaurant.</p>':empty('history','No recent foods yet','Log a meal and it will appear here for 10 days.'));
 for(const b of document.querySelectorAll('.recentSwitch button'))b.setAttribute('aria-pressed',String((b.dataset.act==='byFood')===individual));
 icons();
}
function recentPanel(picking=false){
 return `${picking?'':title('Recent foods','<span class="badge">Last 10 days</span>')}
  ${canRepeat()?`<div class="recentSwitch" role="group" aria-label="View recent foods">${btn('byMeal','As logged','mode')+btn('byFood','By food','mode')}</div>
  <label class="recentFind">${ic('search')}<input type="search" id="recentSearch" aria-label="Filter recent foods" placeholder="Filter by food or restaurant" maxlength="100"></label>
  <p class="note recentTip">${picking?'Select a meal or food to add it to your draft.':'Tap a name to adjust portions or Log to add it to Today.'}</p>`:''}
  <div id="recentList"></div>`;
}
function wireRecents(){
 if($('#recentSearch'))$('#recentSearch').oninput=renderRecents;
 renderRecents();
}
function saved(){
 draft=null;editing=null;date=day();
 mount('saved',`<div class="between"><h1>Saved</h1>${db.saved.length?btn('jumpFav','Favourites','link','bookmark'):''}</div>
 ${cookSaved()}${recentPanel()}
 ${learnSaved()}
 <section id="favourites">${title('Favourites')}${db.saved.length?'<div class="group">'+db.saved.map(m=>mealrow(m,'fav')).join('')+'</div>':empty('bookmark','Save a regular meal','Tap the bookmark while reviewing a meal to keep it until you remove it.')}</section>
 ${db.custom.length?title('My foods')+'<div class="group">'+db.custom.map((f,i)=>row('custom:'+i,'utensils',f.name,portion(f),nut(f,'kcal'))).join('')+'</div>':''}`,'saved');
 wireRecents();
}
function pickRecent(){
 mount('picker',header('Recent foods','<span class="badge">10 days</span>')+recentPanel(true),null,openLog);
 wireRecents();
}
function useRecent(i,quick,confirmed=false){
 const m=recentView[i];
 if(!m||m.expires<=day()){renderRecents();return toast('This food has expired.')}
 if(screen==='picker'&&draft){
  if(!draft.items.length&&!draft.name)draft.name=m.name;
  if(!draft.restaurant&&m.restaurant)draft.restaurant=m.restaurant;
  draft.items.push(...clone(m.items));return review();
 }
 if(screen!=='saved')return;
 if(!quick||accuracyWarnings(m.items).length)return past(recipe(m),false);
 // Ignore a second tap before the refreshed list has settled.
 const now=performance.now();if(justAdded&&now-lastRepeat<650)return;
 const meal={...recipe(m),id:id(),date:day(),time:time()};
 if(!confirmed&&learnDuplicate(meal,null,()=>useRecent(i,true,true)))return;
 db.meals.push(meal);
 if(!save())return;
 lastRepeat=now;justAdded=meal.id;
 renderRecents();
 const t=$('#toast');
 clearTimeout(timer);t.classList.add('undoToast');
 t.innerHTML=`<span>Added to Today · ${nut(sum(meal.items),'kcal')}</span>${btn('undoRepeat','Undo','undoBtn')}`;
 t.hidden=false;timer=setTimeout(dismissToast,8000);
}
function undoRepeat(){
 if(!justAdded)return;
 const meal=db.meals.find(m=>m.id===justAdded);
 if(!meal)return dismissToast();
 db.meals=db.meals.filter(m=>m.id!==justAdded);
 if(save()){lastRepeat=0;renderRecents();toast('Removed from Today')}
}

function pending(){
 let node=$('#pending');if(!node)return;
 node.innerHTML=busy?'<div class="group">'+row('progress','loader','Reading your '+busy,'You can keep using FoodRings.')+'</div>':curr?'<div class="group">'+row('progress','scan-line','Review scan','Tap to continue')+'</div>':'';icons()
}
function goReturn(){editing=null;photoHint='';draft=null;scanCode='';({history,saved,home}[returnTo]||home)()}
function newDraft(){return {name:'',items:[],date:date||day(),time:time(),restaurant:'',id:id()}}
function openLog(){
 if(!draft){photoHint='';scanCode='';returnTo=screen==='history'||screen==='saved'?screen:'home';if(returnTo!=='history')date=day();draft=newDraft();scanCode=''}
 mount('log',header(draft.items.length?'Add an item':'Log food')+`<div id="pending"></div>
 <button class="scanner full" data-act="photo">${ic('scan-line')}<h2>Photo estimate</h2><span class="sub">Take a picture or choose one from your gallery.</span></button>
 <div class="pair">${btn('quickcam','Camera','primary','camera')}${btn('quickgal','Gallery','soft','images')}</div>
 <div class="group">${row('ask','messages-square','Ask FoodRings','On phone, online or paste a reply')+row('voice','mic','Voice log','Speak or type a meal')+cookLog()+row('learnIdeas','sparkles','Meal ideas','Based on your remaining goals')+row('screenshot','scan-text','Scan screenshot','Read a nutrition table or chat on this phone')+row('paste','clipboard-paste','Paste nutrition','From a website, label or chat')+(canRepeat()?row('pickRecent','history','Recent foods','Reuse a meal or an individual food'):'')+row('search','search','Search foods','Try “2 eggs and 1 cup rice”')+row('restaurant','store','Restaurant')+row('barcode','barcode','Scan barcode')+row('label','scan-text','Scan nutrition label')+row('receipt','receipt','Scan receipt')+row('manual','square-pen','Enter a food')}</div>
 ${draft.items.length?btn('review','Return to meal','soft full'):''}`,null,()=>draft.items.length?review():goReturn());pending();
}
function initDraft(){if(!draft){photoHint='';scanCode='';returnTo=screen==='history'||screen==='saved'?screen:'home';if(returnTo!=='history')date=day();draft=newDraft()}}
function backToDraft(){draft?.items?.length||draft?.unmatched?.length?review():openLog()}
// Two independent, text-only public lookups. Each reply belongs to the
// input and screen that requested it. Local results remain usable throughout.
const world=window.WorldFoods||{resolve:()=>null,search:()=>[],count:0};
const menuItems=Array.isArray(window.MoreMenus)?window.MoreMenus:[];
const menuNames=[...new Set([...Foods.restaurants(),...menuItems.map(r=>r.restaurant)])];
let placeOnly=false,webRows=[],serial=0,inFlight=null,gapIndex=-1;
function brand(s){return norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\bcanada\b/g,'').replace(/[^a-z0-9]/g,'')}
function menuFor(place){
 if(!place)return '';
 const key=brand(place);
 return menuNames.find(n=>brand(n)===key)||'';
}
function suggestions(){
 return [...new Set([...menuNames,...db.meals.concat(db.recent).map(m=>m.restaurant).filter(Boolean)])];
}
function forgetResults(){
 if(inFlight)clearTimeout(inFlight.timer);
 inFlight=null;webRows=[];
 const box=$('#remote');if(box)box.innerHTML='';
 const button=$('#goWeb');if(button)button.disabled=false;
}
function webControls(place){
 const wording=place?'Sends the name and optional city to Photon. No GPS.':'Worldwide products from Open Food Facts. Sends only this search.';
 return `<button class="webBtn" id="goWeb" data-act="${place?'searchPlaces':'searchProducts'}">${ic('globe')}${place?'Search Canadian locations':'Search online'}</button>
  <small class="lookupHelp">${wording}</small>
  ${!place?btn('browser','Search Google in browser','link browserLink','external-link'):''}
  <div id="remote" aria-live="polite"></div>`;
}
function startLookup(scope,auto=false){
 if(blockedNet())return privacyAction('prBlocked');
 const place=scope==='place'||scope==='worldPlace', box=$('#remote'),btn=$('#goWeb');
 if(!box||!btn||inFlight)return;
 const input=$(place?'#rest':'#query'),value=input.value.trim();
 const city=place?$('#city').value.trim():'';
 const q=value+(city?', '+city:'');
 if(!value||q.length<2||q.length>(place?90:80)||/[@\r\n]|\d{7}|:\/\//.test(q)){
   if(!auto){input.focus();toast('Enter a short '+(place?'place':'food')+' name. Leave out personal details.')}return;
 }
 // Never automatically share an OCR field, restaurant, user hint or meal name.
 if(auto&&(!db.pref.autoNames||scope!=='food'||!/^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .,'()-]{1,60}$/.test(value)))return;
 const token=++serial;
 btn.disabled=true;
 box.innerHTML=`<div class="lookupWait"><div class="spin"></div>Looking up ${esc(q)}…</div>`;
 const timer=setTimeout(()=>finishLookup(token,scope,{error:'Search timed out. Choose a local item or try again.'}),22000);
 inFlight={token,scope,timer,box,q};
 try{
  if(!A.lookupText(scope,q,token))finishLookup(token,scope,{error:'Search is busy or the name is invalid. Try again shortly.'});
 }catch{finishLookup(token,scope,{error:'Online search is unavailable. You can still use the local matches.'})}
}
function finishLookup(token,scope,result){
 const job=inFlight;
 if(!job||job.token!==token||job.scope!==scope||job.box!==$('#remote'))return;
 forgetResults();
 const place=scope==='place'||scope==='worldPlace';
 webRows=Array.isArray(result?.results)?result.results.filter(f=>typeof f?.name==='string'&&f.name.trim()&&(place?typeof f.location==='string':num(f.kcal)!=null&&f.grams>0)).slice(0,place?12:20):[];
 const credit=place?'Photon · © OpenStreetMap contributors (ODbL)':'Open Food Facts contributors · ODbL · openfoodfacts.org';
 const emptyText=place?'No locations found. Try a city or use the name below.':'No products found. Try a shorter name, pick a related food or enter the label.';
 job.box.innerHTML=`<div class="webSection"><div class="kicker">${place?(scope==='worldPlace'?'Worldwide locations':'Canadian locations'):'Worldwide products'}</div>
 ${webRows.length?`<div class="group">${webRows.map((f,i)=>place?row('place:'+i,'map-pin',f.name,f.location):row('product:'+i,'',f.name,portion(f)+(f.matchNote?' · '+f.matchNote:''),nut(f,'kcal'))).join('')}</div>`:`<p class="note">${esc(result?.error||emptyText)}</p>`}
 <small class="credit">${credit}</small></div>`;
 icons()
}
function restaurants(attach=false){
 initDraft();placeOnly=attach;
 mount('restaurant',header('Restaurants & stores')+
 field('rest','Restaurant or food store',draft.restaurant||'','search','maxlength="70" placeholder="e.g. Tim Hortons"')+
 field('city','City or region (optional)','','text','maxlength="50" placeholder="e.g. Mississauga"')+
 `<div class="scopePair" role="group" aria-label="Location search area">${btn('canada','Canada','chip sel','map-pin')}${btn('world','Worldwide','chip','globe')}</div>`+
 cookPlaces()+webControls(true)+`<div id="rlist"></div><p class="note">A location identifies the store. ${menuNames.length?'Selected chains have menu nutrition. For others, choose a food or scan the package.':'Preloaded restaurant menus are unavailable. Use search, a label or pasted nutrition.'}</p>`,null,backToDraft);
 const render=()=>{
  forgetResults();const t=$('#rest').value.trim(),needle=brand(t);
  found=suggestions().filter(x=>brand(x).includes(needle));
  $('#rlist').innerHTML=(t?btn('restuse','Use “'+esc(t)+'”','soft full','store'):'')+
   (found.length?title('On this phone')+'<div class="group">'+found.map((n,i)=>row('rest:'+i,'store',n,menuFor(n)?'Selected Canadian menu':'Past order')).join('')+'</div>':'');
  icons()
 };
 $('#rest').oninput=render;$('#city').oninput=forgetResults;render()
}
function changeRegion(global){
 forgetResults();
 const go=$('#goWeb');
 go.dataset.global=global?'1':'0';
 go.innerHTML=ic('globe')+(global?'Search worldwide locations':'Search Canadian locations');
 for(const a of ['canada','world']){
  const link=$('[data-act="'+a+'"]'),sel=(a==='world')===global;
  link.classList.toggle('sel',sel);link.setAttribute('aria-pressed',String(sel));
 }
 $('#city').placeholder=global?'e.g. London, UK':'e.g. Mississauga';icons();
}
function openWeb(){
 if(blockedNet())return privacyAction('prBlocked');
 const input=$('#query'),q=input.value.trim();
 if(!q||q.length<2||q.length>80||/[@\r\n]|\d{7}|:\/\//.test(q)){
  input.focus();return toast('Enter a short food name and leave out personal details.')
 }
 ask('Search Google?', 'Your browser will send “'+q+' nutrition calories protein” to Google. Your browser may use your account and search history. No photo is sent. Return to enter the values yourself.', 'Open browser',()=>A.searchWeb(q))
}
function selectPlace(name,location=''){
 if(!name)return;
 draft.restaurant=name;draft.branch=location;
 if(placeOnly)return review();
 search('',name,false)
}
function search(q='',res='',focus=true,replace=-1,missing=-1){
 replaceAt=replace;gapIndex=missing;
 initDraft();query=q;restaurant=res||'';
 const gap=draft.unmatched?.[gapIndex],alts=gap?[...new Set([gap.name,gap.lookup,...gap.alts].filter(Boolean))]:[];
 const banner=gap?`<div class="matchLead">${draft.thumb?'<img class="thumb" alt="" src="data:image/jpeg;base64,'+esc(draft.thumb)+'">':''}<div class="grow"><b>${esc(gap.name||'Name the food')}</b><small>${gap.grams?nice(gap.grams)+' g suggested. ':''}${gap.recognized?'Choose a match and check the portion.':'No clear match. Type a food name or use a suggestion below.'}</small></div></div>
 ${alts.length>(gap.recognized?1:0)?'<div class="chips">'+alts.map((t,i)=>btn('altName:'+i,esc(t),'chip'+(q===t?' sel':''))).join('')+'</div>':''}`:'';
 mount('search',header(gap?'Match your photo':replaceAt>=0?'Replace food':restaurant?'Menu search':'Search foods')+banner+
 (restaurant?`<div class="between"><b>${esc(restaurant)}</b>${btn('norest','All foods','link')}</div>`:'')+
 field('query',restaurant?'Menu item':'Food or meal',query,'search','maxlength="160" placeholder="e.g. Chicken biryani"')+
 webControls(false)+
 (gap?`<div class="between">${btn('manual','Enter nutrition','link','square-pen')}${draft.holdShot?btn('later','Review later','link'):btn('review','Meal so far','link')}</div>`:'')+
 `${btn('paste','Paste nutrition','link pasteLookup','clipboard-paste')}<div id="matches"></div><div class="group">${gap?(draft.holdShot?row('retry','refresh-cw','Recheck photo',db.pref.online?'Uses your online photo settings':'On this phone')+row('abandon','trash-2','Discard scan'):''):row('manual','square-pen','Enter your own food')+(replaceAt>=0?'':row('photo','camera','Use a food photo'))}</div>`,null,backToDraft);
 const input=$('#query');
 let t;input.oninput=()=>{forgetResults();document.querySelectorAll('[data-act^="altName:"]').forEach((el,i)=>el.classList.toggle('sel',alts[i]===input.value.trim()));clearTimeout(t);t=setTimeout(()=>{if($('#query')===input){query=input.value.trim();match()}},150)};
 input.onkeydown=e=>{if(e.key==='Enter'){input.blur();query=input.value.trim();match()}};
 match();if(focus)input.focus()
}
function match(){
 const gap=draft.unmatched?.[gapIndex],brandName=menuFor(restaurant),known=!!brandName;
 parsed=[];
 if(gap&&!query){
  found=[];$('#matches').innerHTML='<p class="note">Type a food name to see matches. You can also enter the nutrition from a label.</p>';return;
 }
 const words=norm(query).split(/\s+/).filter(Boolean);
 const contains=t=>words.every(w=>norm(t).includes(w));
 const personal=learnSearch(query,restaurant).concat(db.custom.filter(f=>(!restaurant||f.restaurant===restaurant)&&contains(f.name)));
 const chain=menuItems.filter(f=>(brandName?f.restaurant===brandName:!!query)&&contains(f.name+' '+f.restaurant));
 const searchable=!query||/[A-Za-z]/.test(query.normalize('NFD'));
 const standard=(!searchable||known&&!Foods.restaurants().includes(brandName))?[]:Foods.search(query,25,brandName);
 const globalChoices=query&&!known?world.search(query,10):[];
 const globalBest=query&&!known?world.resolve(query):null;
 const front=globalBest&&(!standard[0]||norm(standard[0].name)!==norm(query))?0:3;
 if(globalChoices.length)standard.splice(front,0,...globalChoices);
 const byName=known?chain:chain.slice(0,8);
 found=personal.concat(known?byName.concat(standard):standard.concat(byName));
 let html='';
 if(searchable&&query&&!known&&replaceAt<0&&!gap){
  const split=Foods.split(query);
  if(split.foods.length&&!split.missing.length&&(split.foods.length>1||/^\d/.test(query))){
   parsed=split.foods;html=`<div class="group">${row('parsed','list-plus','Review '+parsed.length+' item'+(parsed.length>1?'s':''),parsed.map(f=>portion(f)+' '+f.name).join(', '))}</div>`;
  }
 }
 if(/nutter butter/i.test(query)&&/prote|prot[iy]/i.test(query))html+='<p class="note">The whey match is generic. Scan your package for the exact brand and serving.</p>';
 if(known)html+='<p class="note">These menu values are from Canada. Recipes and portions may vary by country.</p>';
 if(restaurant&&!known)html+='<p class="note">No built-in menu for this restaurant. These are general food matches.</p>';
 if(known&&!found.length)html+='<p class="note">This menu has no matching item. Tap All foods above to search the full catalogue.</p>';
 const lookupRow=(f,i)=>row('choose:'+i,'',f.name,[f.matchNote,portion(f),f.restaurant].filter(Boolean).join(' · '),nut(f,'kcal'));
 if(found.length)html+=title(known?'Menu items':'On this phone')+'<div class="group">'+found.map(lookupRow).join('')+'</div>';
 if(searchable&&!known&&query&&(gap||found.length<4)){
  const seen=new Set(found.map(f=>norm(f.name)));
  const nearby=[];
  const terms=[query];
  if(gap&&query===gap.name&&gap.lookup&&gap.lookup!==query)terms.push(gap.lookup);
  for(const term of terms){
   const choices=term===query?[]:Foods.search(term,3).map(f=>({...f,estimated:true,matchNote:'Related food'}));
   for(const f of choices.concat(window.Broad?Broad.search(term,7):[])){
    const k=norm(f.name);if(!k||seen.has(k))continue;seen.add(k);nearby.push(f)
   }
  }
  if(nearby.length){
   const first=found.length;found.push(...nearby.slice(0,9));
   html+=title('Similar foods')+'<p class="note">These are substitutes. Choose only a food that fits your meal.</p><div class="group">'+found.slice(first).map((f,i)=>lookupRow(f,i+first)).join('')+'</div>';
  }
 }
 if(!found.length&&!known&&(!parsed.length||!html))html+='<p class="note">Try a simpler name, Search online, or enter the nutrition values.</p>';
 $('#matches').innerHTML=html;icons()
}
function chooseResult(f){
 if(!f)return;
 const gap=draft.unmatched?.[gapIndex];
 const grams=gap&&!/^\d/.test($('#query').value.trim())?gap.grams:null;
 const sized=grams>0&&f.grams>0&&f.measure!=='mL'?scale(f,grams/f.grams):f;
 choose(gap?{...sized,estimated:true}:sized,replaceAt)
}

let parsed=[];


let selected=null,portionIndex=-1,replaceAt=-1;
function choose(f,index=-1){
 selected=clone(f);portionIndex=index;
 const mass=f.grams?field('weight',f.measure==='mL'?'Millilitres':'Grams',f.grams,'number','inputmode="decimal" step="any"'):'';
 sheet('Adjust portion',`<h2>${esc(f.name)}</h2><div class="note">${esc(portion(f))} · ${esc(f.source||'User entry')}</div>
 ${f.matchNote?'<p class="note">'+esc(f.matchNote)+'</p>':''}
 ${f.servingNote?'<p class="note">Label serving · '+esc(f.servingNote)+'</p>':''}
 <div class="cols">${field('times','Servings',1,'number','step="any" inputmode="decimal"')}${mass}</div>
 <div class="chips">${[.25,.5,.75,1,1.5,2].map(n=>btn('mult:'+n,n+'×','chip')).join('')}</div>
 <div id="portions"></div>
 <div class="between">${btn('correct','Edit nutrition','link','pencil')}${index>=0&&replaceAt<0?btn('drop','Remove','link remove','trash-2'):''}</div>
 ${index>=0&&replaceAt<0?btn('replace','Search for another match','soft full','search'):''}
 ${index>=0&&replaceAt<0?btn('pasteReplace','Replace with pasted nutrition','soft full','clipboard-paste'):''}
 ${btn('include',replaceAt>=0?'Replace food':index>=0?'Update portion':'Add to meal','primary full','check')}`);
 const show=()=>{let v=Number($('#times').value);if(!(v>0&&v<1000)){selected=null;$('#portions').textContent='Choose a positive amount.';return}
 selected=scale(f,v);if(selected.kcal>1000000){selected=null;$('#portions').textContent='Check the portion size.';return}$('#portions').innerHTML=`<div class="box"><h2>${nut(selected,'kcal')}</h2>${macro(selected)}</div>`};
 $('#times').oninput=()=>{if(mass)$('#weight').value=+(f.grams*Number($('#times').value)).toFixed(3);show()};
 if(mass)$('#weight').oninput=()=>{$('#times').value=+(Number($('#weight').value)/f.grams).toFixed(6);show()};
 show();
}
// Clipboard text lives only in this transient editor. Never attach the raw paste
// to the diary or include it in a scan, web query, widget or backup.
let pasteState=null;
const pasteExample='Greek yogurt with berries\nServing size 1 bowl (225 g)\nCalories 210 kcal\nProtein 18 g\nCarbs 24 g\nFat 4.5 g\nFibre 3 g\nSugars 12 g\nSodium 75 mg\nCalcium 220 mg';
// Screenshot scans have their own picker and in-memory lifecycle. Keeping them
// separate from Scans also preserves a meal photo that is being corrected.
let imageSequence=0;
function releaseImage(st=pasteState){
 const shot=st?.shot;
 if(!shot)return;
 delete st.shot;
 try{A.clearScreenshot(shot.token)}catch{}
 shot.preview='';
}
function chooseImage(direct=false,shared=false){
 const st=pasteState;if(!st)return;
 if($('#pasteText'))st.src=$('#pasteText').value;
 releaseImage(st);
 const shot=st.shot={token:++imageSequence,phase:'pick',box:[0,0,1,1],direct};
 const cancel=()=>{releaseImage(st);if(shot.direct)st.leave();else pasteEditor()};
 shot.cancel=cancel;
 mount('screenshot',header('Screenshot')+`<div class="scanner">`+ic('image')+'<h2>Choose a screenshot</h2><p class="sub">Select a nutrition table or a chat response from your phone.</p></div>'+btn('cancelShot','Cancel','soft full'),null,cancel);
 try{if(shared)A.sharedScreenshot(shot.token);else A.pickScreenshot(shot.token)}catch{shotError('Could not open your images. Try again or paste the nutrition text.')}
}
function shotError(message){
 const st=pasteState;if(!st)return;
 releaseImage(st);
 pasteEditor();
 const problem=$('#pasteError');problem.textContent=message;problem.hidden=false;
}
function shotWorking(read){
 const shot=pasteState.shot;
 mount('screenshot',header('Screenshot')+`<div class="scanner"><div class="spin"></div><h2>${read?'Reading nutrition':'Opening screenshot'}</h2><p class="sub">This runs on your phone.</p></div>`+
  btn('cancelShot','Cancel','soft full'),null,shot.cancel)
}
function cropImage(){
 const shot=pasteState?.shot;if(!shot||!shot.preview)return;
 shot.phase='crop';
 const edges={nw:'Top left',n:'Top',ne:'Top right',e:'Right',se:'Bottom right',s:'Bottom',sw:'Bottom left',w:'Left'};
 const ratio=shot.width/shot.height;
 mount('screenshot',header('Crop screenshot')+`
 <p class="note cropHelp">Drag the handles around the food name, serving size and nutrition values. Leave out other foods and ads.</p>
 <div class="shotStage"><div id="shotFrame" style="width:min(100%,${ratio*54}vh);aspect-ratio:${shot.width}/${shot.height}">
  <img alt="Screenshot to crop" draggable="false" src="data:image/jpeg;base64,${shot.preview}">
  <div class="shotRegion" data-edge="move">${Object.entries(edges).map(([k,label])=>`<button class="shotHandle" aria-label="Adjust ${label.toLowerCase()} crop" data-edge="${k}"></button>`).join('')}</div>
 </div></div>
 <div class="between cropBar"><small id="shotStatus" aria-live="polite"></small><button class="link" id="resetShot">${ic('rotate-ccw')}Reset</button></div>
 ${btn('readScreenshot','Read screenshot','primary full','scan-text')}
 ${btn('screenshot','Choose another screenshot','link full','images')}
 <div class="pastePrivacy">${ic('shield-check')}<p>Read on this phone. Your original screenshot stays unchanged.</p></div>`,null,shot.cancel);
 ScreenshotCrop.bind($('#shotFrame'),shot.box)
}
function readImage(){
 const shot=pasteState?.shot;
 if(!shot||shot.phase!=='crop')return;
 shot.phase='read';shotWorking(true);
 try{A.readScreenshot(shot.token,...shot.box)}catch{shotError('Could not read that screenshot. Try again or paste the text.')}
}
function imageEvent(raw){
 const m=parse(raw),st=pasteState,shot=st?.shot;
 if(!m||!shot||shot.token!==m.token||screen!=='screenshot')return;
 if(m.stage==='cancel')return shot.cancel();
 if(m.stage==='error')return shotError(m.message||'Choose a clear screenshot or paste the nutrition text.');
 if(m.stage==='loading'&&shot.phase==='pick'){
  shot.phase='loading';return shotWorking(false)
 }
 if(m.stage==='preview'&&['pick','loading'].includes(shot.phase)){
  if(!(m.width>0&&m.height>0&&m.width<=10000&&m.height<=10000)||typeof m.preview!=='string'||!/^[a-zA-Z0-9+/]+=*$/.test(m.preview))return shotError('Choose a different screenshot or paste the nutrition text.');
  shot.preview=m.preview;shot.width=+m.width;shot.height=+m.height;return cropImage()
 }
 if(m.stage!=='result'||shot.phase!=='read')return;
 shot.phase='review';shot.confidence=+m.confidence;
 const rawText=ScreenshotText.clean(m.text);
 st.src=rawText;st.result=null;
 pasteEditor();
 if(!rawText||m.truncated||rawText.length>PasteMeal.limit){
  const box=$('#pasteError');box.hidden=false;
  box.textContent=!rawText?'No text was readable. Adjust the crop or enter the nutrition text.':'The screenshot has too much text. Crop to just one nutrition panel or edit the text below.';
  return
 }
 readPaste(false)
}
function imageReference(){
 const shot=pasteState?.shot;
 if(!shot?.preview||shot.phase!=='review')return '';
 const [l,t,r,b]=shot.box;
 const ratio=shot.width*(r-l)/(shot.height*(b-t));
 return `<div class="shotReview">
  <div class="between"><b>${ic('scan-text')}Screenshot</b>${btn('recrop','Adjust crop','link','crop')}</div>
  <small>${shot.confidence<70?'Some text was difficult to read. ':''}Check the serving, decimal points and units before saving.</small>
  <details><summary class="link">View selected area</summary>
  <div class="shotReference" style="aspect-ratio:${ratio}"><img alt="Selected nutrition values" src="data:image/jpeg;base64,${shot.preview}" style="width:${100/(r-l)}%;left:${-100*l/(r-l)}%;top:${-100*t/(b-t)}%"></div>
  </details></div>`
}

// A paste is a one-time, user-initiated action. Opening Ask, switching tabs,
// resuming the app or opening the widget must never read the clipboard.
function cleanAnswer(text){
 const raw=String(text??'').replace(/\r\n?/g,'\n');
 const edge=/[\s\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/u;
 let start=0,end=raw.length;
 while(start<end&&edge.test(raw[start]))start++;
 while(end>start&&edge.test(raw[end-1]))end--;
 return raw.slice(start,end)
}
function readExternalClip(){
 const messages={
  empty:'No copied text found. Copy the answer in your browser, then tap Paste & read.',
  focus:'Bring FoodRings to the front, then tap Paste & read again.',
  unsupported:'Copy the actual answer as text, or use Scan screenshot for an image.',
  long:'This copy is too long. Copy just the meal and nutrition values, up to 12,000 characters.',
  denied:'The clipboard is unavailable. Press and hold in the box, then choose Paste.'
 };
 let result;
 try{
  result=typeof A.pasteAnswer==='function'?parse(A.pasteAnswer(),null):{status:'ok',text:A.clipboardText()};
 }catch{}
 if(result?.status!=='ok')return {error:messages[result?.status]||messages.denied};
 if(typeof result.text!=='string'||!result.text)return {error:messages.empty};
 if(result.text.length>PasteMeal.limit)return {error:messages.long};
 const text=cleanAnswer(result.text);
 if(!text)return {error:messages.empty};
 if(/^https?:\/\/\S+$/i.test(text))return {error:'You copied a link. Select and copy the nutrition numbers in the reply instead.'};
 if(text.endsWith(askPrompt()))return {error:'The clipboard still has your question. Copy the answer with its nutrition values and try again.'};
 return {text}
}
function askInputSnapshot(){
 if(screen!=='ask'||!$('#askQuestion')||!$('#askWebText'))return null;
 return {online:!$('#askOnline').hidden,local:$('#askQuestion').value,web:$('#askWebText').value,provider:$('#askProvider').value}
}
function restoreAskForm(state){
 askChat(state?.online?'online':'local');
 if(!state)return;
 $('#askQuestion').value=state.local;
 $('#askWebText').value=state.web;
 $('#askProvider').value=state.provider;
 askInput();askProviderUI();showAnswerChoice()
}
function showAnswerChoice(){
 const button=$('[data-act="askPaste"]'),manual=$('[data-act="askManual"]');
 if(!button||!manual)return;
 const node=$('#askOnline').hidden?$('#askQuestion'):$('#askWebText');
 const raw=cleanAnswer(node.value);
 // An incomplete answer can still be reviewed. Avoid matching ordinary questions.
 const labels=raw.match(/\b(?:kcal|calories?|energy|protein|carb(?:ohydrate)?s?|fat|fibre|fiber|sugar|sodium)\b/gi);
 const looksLikeAnswer=raw.length<=PasteMeal.limit&&/\d/.test(raw)&&!raw.endsWith(askPrompt())&&
  (node.dataset.pasted==='yes'||(labels?.length>=2&&!/\?\s*$/.test(raw)));
 let ready=false;
 if(looksLikeAnswer)try{
  ready=PasteMeal.read(raw).rows.some(r=>r.valueCount>=2)
 }catch{}
 button.dataset.entered=ready?'yes':'no';
 $('#outsideTitle').textContent=ready?'Review answer above':'Paste & read';
 $('#outsideHelp').textContent=ready?'Use the nutrition text you entered':'Read the copied reply on this phone';
 manual.textContent=ready?'Use clipboard':'Enter text'
}
function askOutside(which){
 const entry=askInputSnapshot();if(!entry)return;
 const already=$('[data-act="askPaste"]').dataset.entered==='yes';
 if(which==='askManual'&&!already)return startPaste('external');
 const reply=already&&which==='askPaste'?{text:cleanAnswer(entry.online?entry.web:entry.local)}:readExternalClip();
 startPaste('external',false,reply);
}


function startPaste(mode='add',direct=false,reply=null){
 const askState=askInputSnapshot();
 const origin=screen,replace=mode==='one'?portionIndex:origin==='search'?replaceAt:-1;
 const gap=origin==='search'?gapIndex:-1;
 const queryBefore=$('#query')?.value||'',restaurantBefore=restaurant;
 initDraft();
 const fallback=replace>=0?draft.items[replace]?.name:mode==='meal'?mealName():queryBefore;
 const leave=()=>{
  releaseImage();pasteState=null;
  if(origin==='ask')return restoreAskForm(askState);
  if(origin==='search')return search(queryBefore,restaurantBefore,false,replace,gap);
  if(origin==='home')return goReturn();
  if(origin==='log')return openLog();
  return backToDraft()
 };
 pasteState={mode,replace,gap,leave,src:reply?.text||'',source:reply?.source||'',fallback:(fallback||'').slice(0,125)};
 if(direct)return chooseImage(true);
 pasteEditor();
 if(reply?.error)return showPasteIssue(reply.error);
 if(reply?.text)return readPaste()
}
function showPasteIssue(message){
 const msg=$('#pasteError');if(!msg)return;
 msg.textContent=message;msg.hidden=false;
 if(msg.getBoundingClientRect().bottom>innerHeight||msg.getBoundingClientRect().top<0)msg.scrollIntoView({block:'center'})
}
function pasteEditor(){
 const st=pasteState;if(!st)return backToDraft();
 const label=st.mode==='meal'?'Replace the meal’s food list with these values. Your photo will stay.':
  st.replace>=0?'Replace the nutrition for '+esc(st.fallback)+'. Your other foods will stay.':
  st.gap>=0?'Match this food using the amounts below.':st.shot?'Fix any recognition errors or adjust the crop and scan again.':'Copy a nutrition label, a website table or a reply from ChatGPT or Gemini.';
 const outside=st.mode==='external'&&!st.shot;
 const actions=btn('clipboard','Paste &amp; read','primary full','clipboard-paste')+btn('parsePaste','Read nutrition','primary full','list-checks');
 const warning='<div id="pasteError" role="alert" class="warn" hidden></div>';
 const note=outside?'Copy the answer text with its nutrition values. You can also press and hold in the box to paste.':label;
 mount('paste',header(st.shot?'Screenshot text':outside?'Paste answer':'Paste nutrition')+
 (st.mode==='external'?'<div class="prHost">'+esc(st.source||(st.shot?'Screenshot':'Pasted from outside browser'))+'</div>':'')+`
 ${outside?'<div class="outsideTools">'+actions+warning+'</div>':''}
 <p class="note pasteIntro">${note}</p>
 ${imageReference()}
 <div class="box pastePad">
 <div class="between"><label for="pasteText" class="kicker">Nutrition text</label>${btn('examplePaste','Try example','link')}</div>
 <textarea id="pasteText" rows="8" spellcheck="false" autocomplete="off" autocapitalize="none" placeholder="${outside?'Paste your answer here':'Greek yogurt, 175 g&#10;Calories 130 kcal&#10;Protein 17 g · Carbs 8 g · Fat 3 g&#10;Sodium 50 mg'}"></textarea>
 <div class="between"><small id="pasteCount"></small>${btn('clearPaste','Clear','link')}</div>
 ${outside?'':warning+actions}
 </div>
 ${btn('screenshot',st.shot?'Choose another screenshot':'Scan screenshot','soft full','scan-text')}
 <div class="pastePrivacy">${ic('shield-check')}<p>Read on this phone. Only the values and food details you save go into your diary.</p></div>
 ${outside?'':'<p class="note">You can also press and hold inside the box to paste. For the best match, include the food name, serving and units.</p>'}`,null,st.leave);
 const input=$('#pasteText');
 input.value=st.src;
 input.scrollTop=0;
 input.oninput=e=>{
  if(e?.inputType==='insertFromPaste'&&input.value.length<=PasteMeal.limit){
   input.value=cleanAnswer(input.value);
   input.scrollTop=0;
  }
  const filled=input.value.length>PasteMeal.limit||!!cleanAnswer(input.value);
  $('#pasteCount').textContent=nice(input.value.length,0)+' / 12,000';
  $('[data-act="clipboard"]').hidden=filled;
  $('[data-act="parsePaste"]').hidden=!filled;
  $('[data-act="clearPaste"]').disabled=!input.value;
  $('#pasteError').hidden=true
 };
 input.oninput()
}
function readPaste(fromClipboard=false){
 const input=$('#pasteText');
 if(!input||!pasteState)return;
 const trouble=showPasteIssue;
 if(fromClipboard){
  const result=readExternalClip();
  if(result.error)return trouble(result.error);
  if(pasteState.shot){releaseImage();pasteState.src=result.text;pasteEditor();return readPaste(false)}
  input.value=result.text;input.oninput()
 }
 if(input.value.length<=PasteMeal.limit)input.value=cleanAnswer(input.value);
 if(!input.value)return trouble('Paste the answer text with the calories and nutrient amounts.');
 pasteState.src=input.value;
 let parsed;
 try{parsed=pasteState.shot?ScreenshotText.read(input.value):PasteMeal.read(input.value)}catch{return trouble('Could not read this format. Put each nutrient and its amount on one line.')}
 if(!parsed||!Array.isArray(parsed.rows)||(!parsed.rows.length&&!parsed.error))return trouble('No readable nutrition was found. Check the food name, numbers and units.');
 if(parsed.error)return trouble(pasteState.shot?'Could not match the nutrition values. Adjust the crop, or edit the text with each nutrient beside its amount.':parsed.error);
 const st=pasteState;
 st.src=input.value;
 st.result=parsed;
 for(const row of parsed.rows){
  const f=row.food;
  if(st.mode==='external'){f.source=st.source||(st.shot?'Screenshot':'Pasted from outside browser');if(/estimate|qwen|chatgpt|claude|gemini/i.test(f.source))f.estimated=true}
  if(!f.name)f.name=(parsed.rows.length===1&&st.fallback)||(st.shot?'Screenshot meal':'Pasted meal');
  if(row.total&&st.fallback)f.name=st.fallback;
 }
 input.blur();
 try{pastePreview()}catch{
  pasteState=st;pasteEditor();
  const error=$('#pasteError');error.textContent='Could not display these amounts. Your text is still here. Try one serving at a time.';error.hidden=false
 }
}
// Render the numbers as real text, even when a portion is unselected or
// Android has not painted any input controls yet. Never infer a missing value.
function pasteMacroSummary(d){
 return ['protein','carbs','fat'].map(k=>`<span class="readMacro" data-key="${k}"><small>${info[k]}</small><strong>${nut(d,k)}</strong></span>`).join('')
}
function pastePreview(){
 const st=pasteState,{rows,mode,warnings}=st.result;
 const anyTotal=rows.some(r=>r.total);
 const render=(r,i)=>{
  const id='paste_'+i+'_',f=r.food;
  const active=mode==='single'||(mode==='items'&&!r.total);
  const choice=mode==='single'?'':`<input aria-label="Include ${esc(f.name)}" data-pick="${i}" id="${id}pick" type="${mode==='options'?'radio':'checkbox'}" name="foodChoice" ${active?'checked':''}>`;
  const keyfield=k=>field(id+k,info[k]+' · '+unit(k),f[k]??'','number','step="any" inputmode="decimal" min="0" placeholder="—" data-nutrient="'+k+'"');
  const supplied=keys.slice(7).filter(k=>num(f[k])!=null);
  const others=keys.slice(7).filter(k=>num(f[k])==null);
  const portionText=r.basis||portion(f);
  const titleText=mode==='single'?(r.valueCount===1?'1 value found':nice(r.valueCount,0)+' values found'):mode==='options'?(r.basis||f.name):f.name;
  const mass=f.grams?field(id+'amount','Amount eaten · '+f.measure,f.grams,'number','step="any" min="0" inputmode="decimal"'):'';
  return `<section class="box importItem" id="${id}entry">
   <label class="pasteChoice${choice?' pickable':''}">
    <span class="choiceTop">${choice}<span class="grow"><b>${esc(titleText)}</b><small>${esc(mode==='options'&&r.basis?f.name:portionText)}</small></span><b class="pasteEnergy" id="${id}total">${nut(f,'kcal')}</b></span>
    <span class="readMacros" id="${id}macros">${pasteMacroSummary(f)}</span>
   </label>
   <div id="${id}fields" ${active?'':'hidden'}>
   ${r.warnings.map(t=>'<p class="warn">'+esc(t)+'</p>').join('')}
   ${field(id+'name','Food name',f.name,'text','maxlength="125" autocomplete="off"')}
   <div class="cols">${field(id+'times','Servings eaten',1,'number','step="any" min="0" inputmode="decimal"')}${mass||'<div class="pasteHelp">Use 0.5 for half or 2 for double.</div>'}</div>
   <div class="pasteBasis">Values for ${esc(portion(f))}</div>
   <div class="cols">${basic.concat(supplied).map(keyfield).join('')}</div>
   <div id="${id}issue" aria-live="polite" class="warn"></div>
   ${others.length?'<details><summary class="link">More nutrients</summary><div class="cols">'+others.map(keyfield).join('')+'</div></details>':''}
   </div>
  </section>`;
 };
 const action=st.mode==='meal'?'Replace meal values':st.replace>=0?'Replace food':'Add to meal';
 mount('pasteReview',header('Check nutrition')+
 `<div class="between pasteContext"><small>${mode==='options'?'Select one serving to use.':mode==='items'?'Select the foods you ate.':'Check the values and serving.'}</small>${btn('editPaste','Edit text','link','pencil')}</div>
 ${imageReference()}
 ${warnings.map(t=>'<p class="note">'+esc(t)+'</p>').join('')}
 ${rows.map(render).join('')}
 <p class="note">Leave unknown amounts blank. Only enter zero when the value is known.</p>
 <div id="pasteProblem" role="alert" class="warn" hidden></div>
 <div class="pasteFoot">${mode==='single'?'':'<div class="pickedSummary" id="pickedSummary" aria-live="polite"></div>'}${btn('applyPaste',action,'primary full','check')}</div>`,null,pasteEditor);
 const amounts=rows.map(r=>r.food),summary=$('#pickedSummary');
 const selection=()=>{
  if(!summary)return;
  const chosen=amounts.filter((v,j)=>$('#paste_'+j+'_pick').checked);
  const add=$('[data-act="applyPaste"]');
  add.disabled=!chosen.length;
  if(!chosen.length){summary.textContent=mode==='options'?'Choose a serving above':'Select at least one food';return}
  const total=sum(chosen);
  summary.textContent=chosen.length+' selected  ·  '+nut(total,'kcal')+'  ·  '+nut(total,'protein')+' protein'
 };
 rows.forEach((r,i)=>{
  const by=k=>$('#paste_'+i+'_'+k), f=r.food;
  const fields=by('fields'),mass=by('amount'),mult=by('times'),pick=by('pick');
  if(pick)pick.onchange=()=>{
   if(mode==='items'&&anyTotal&&pick.checked){
    rows.forEach((other,j)=>{if(j!==i&&(r.total||other.total))$('#paste_'+j+'_pick').checked=false})
   }
   rows.forEach((_,j)=>{
    const checked=$('#paste_'+j+'_pick').checked;
    $('#paste_'+j+'_fields').hidden=!checked;
    $('#paste_'+j+'_entry').classList.toggle('isPicked',checked)
   });
   selection();
   if(pick.checked&&mode==='options')requestAnimationFrame(()=>{
    const card=by('entry');if(!card)return;
    if(card.getBoundingClientRect().top<0||card.getBoundingClientRect().top>innerHeight*.45)card.scrollIntoView({block:'start'})
   });
   $('#pasteProblem').hidden=true;
  };
  const renderTotals=e=>{
   if(e?.target===mult&&mass)mass.value=+(Number(mult.value)*f.grams).toFixed(3);
   if(e?.target===mass)mult.value=+(Number(mass.value)/f.grams).toFixed(6);
   const values={grams:f.grams,measure:f.measure};
   for(const k of keys)values[k]=num(by(k).value);
   by('issue').textContent=PasteMeal.flag(values);
   const factor=num(mult.value);
   const display=factor>0&&factor<1000?scale(values,factor):{};
   amounts[i]=display;
   by('total').textContent=nut(display,'kcal');
   by('macros').innerHTML=pasteMacroSummary(display);
   if(e){$('#pasteProblem').hidden=true;selection()}
  };
  if(pick)by('entry').classList.toggle('isPicked',pick.checked);
  fields.oninput=renderTotals;renderTotals();
 });
 selection()
}
function applyPaste(){
 const st=pasteState;if(!st||screen!=='pasteReview')return;
 const {rows,mode}=st.result;
 const problem=(txt,el)=>{
  const box=$('#pasteProblem');box.textContent=txt;box.hidden=false;
  if(el){const det=el.closest('details');if(det)det.open=true;el.focus();toast(txt)}
  else box.scrollIntoView({block:'center'})
 };
 const next=[],flags=[];
 for(const [i,r] of rows.entries()){
  const by=k=>$('#paste_'+i+'_'+k);
  if(mode!=='single'&&!by('pick').checked)continue;
  const name=by('name').value.trim();
  if(!name)return problem('Enter a food name.',by('name'));
  const f={...r.food,name},factor=num(by('times').value);
  if(!(factor>0&&factor<1000)||f.grams&&!(+by('amount').value>0))return problem('Enter a positive serving amount.',by('times'));
  for(const k of keys){
   const node=by(k),v=num(node.value);
   if(node.validity.badInput||node.value!==''&&(v==null||v*factor>1000000))return problem('Check '+info[k].toLowerCase()+'.',node);
   if(k==='kcal'&&v==null)return problem('Add the calories for this portion before continuing.',node);
   if(v==null)delete f[k];else f[k]=v;
  }
  if(f.grams&&f.grams*factor>100000)return problem('Check the portion size.',by('times'));
  const warning=PasteMeal.flag(f);
  if(warning)flags.push(name+' — '+warning);
  next.push(scale(f,factor));
 }
 if(!next.length)return problem('Choose a serving or food first.');
 const apply=()=>{
  if(pasteState!==st||!draft)return;
  if(st.mode==='meal'){
   draft.items=next;delete draft.unmatched;delete draft.warning;releaseScan();
  }else if(st.replace>=0){
   draft.items.splice(st.replace,1,...next);
   if(!draft.items.some(f=>f.estimated)&&!draft.unmatched?.length)delete draft.warning;
  }else{
   draft.items.push(...next);
   if(st.gap>=0){
    gapIndex=st.gap;matchedGap();
    if(!draft.unmatched?.length&&!draft.items.some(f=>f.estimated))delete draft.warning;
   }
  }
  scanCode='';releaseImage();pasteState=null;review()
 };
 if(flags.length)return ask('Check the nutrition',flags[0]+' You can go back and edit the fields or keep the amounts you entered.','Keep values',apply);
 apply()
}


function manual(f={},idx=-1,remember=true,note=''){
 initDraft();
 const fieldFor=k=>field('f_'+k,info[k]+' ('+unit(k)+')',f[k]??'','number','min="0" step="any" inputmode="decimal"');
 sheet(idx>=0?'Edit nutrition':'New food',`<div class="note">${esc(note||'Enter values for one serving. Leave any unknown amounts blank.')}</div>
 ${field('foodname','Food name',f.name||'','text','maxlength="125"')}
 <div class="cols">${field('gram',f.measure==='mL'?'Serving (mL)':'Serving (g)',f.grams??'','number','step="any" inputmode="decimal"')}${basic.map(fieldFor).join('')}</div>
 <details><summary class="link" style="padding:12px 0">More nutrients</summary><div class="cols">${keys.slice(7).map(fieldFor).join('')}</div></details>
 <label class="fieldline">Remember this food<input id="remember" type="checkbox" ${remember?'checked':''}></label>
 ${btn('usemanual',idx>=0?'Update food':'Review portion','primary full','check')}`,{usemanual:()=>{
 const name=$('#foodname').value.trim(),g=num($('#gram').value);
 if(g!==null&&g>100000)return toast('Check the serving size.');
 if(!name||num($('#f_kcal').value)==null||num($('#f_kcal').value)>100000){toast('Enter a name and valid calories.');return}
 const food={...f,name,grams:g,carbsExcludeFibre:reportHas(f),unit:'1 serving',source:f.source==='Nutrition label'?'Nutrition label':'My food'};
 for(const k of keys){const raw=$('#f_'+k).value;if(raw&&(num(raw)==null||+raw>1000000))return toast('Check '+info[k]);food[k]=num(raw)}
 if(scanCode&&/^[0-9]{8,14}$/.test(scanCode)&&idx<0)food.code=scanCode;
 if(draft.restaurant)food.restaurant=draft.restaurant;
 if($('#remember').checked){db.custom=[food,...db.custom.filter(x=>x.name!==food.name||x.restaurant!==food.restaurant)].slice(0,1000);if(food.code)db.products[food.code]=food;save()}
 if(idx>=0){draft.items[idx]=food;review()}else choose(food,replaceAt)
 }});
}
function readFields(){
 if(screen!=='review'||!draft||!$('#mealname'))return;
 draft.name=$('#mealname').value.trim();if($('#orderNotes'))draft.customizations=$('#orderNotes').value.trim().slice(0,180);const place=$('#place').value.trim();if(draft.restaurant!==place){delete draft.branch;if($('#locationLine'))$('#locationLine').textContent=''}draft.restaurant=place;
 draft.date=$('#when').value||day();draft.time=($('#clock').value||time()).slice(0,5);
}
const mealName=()=>draft.name||draft.items.map(f=>f.name.split(' (')[0]).join(' + ').slice(0,95);
function review(){
 if(!draft)return home();
 const d=draft,s=sum(d.items),fav=db.saved.some(m=>m.name===mealName());
 const alerts=accuracyWarnings(d.items);
 const res=suggestions();
 mount('review',header(editing?'Edit meal':'Review meal',icon('bookmark',fav?'bookmark-check':'bookmark','Save favourite'))+
 `<div class="box"><div class="between" style="margin-bottom:12px"><div><div class="kicker">${!d.items.length?'Photo':d.items.some(x=>x.estimated)?'Estimated total':'Meal total'}</div><div class="huge">${d.items.length?nut(s,'kcal'):'Pick a food'}</div></div>${d.thumb?'<img alt="" class="picture" src="data:image/jpeg;base64,'+esc(d.thumb)+'">':btn('nutrients','Details','link')}</div>${d.items.length?macro(s):''}</div>
 ${d.warning?'<div class="warn">'+esc(d.warning)+'</div>':''}
 ${alerts.length?'<div class="warn"><b>'+(d.thumb?'Check the photo estimate.':'Check nutrition.')+'</b> '+esc(alerts.join(' '))+' Tap a food to edit the amount.</div>':''}
 ${missingPanel()}${learnReview(d)}
 ${d.items.length?title('Foods',btn('nutrients','All nutrients','link')):''}
 <div class="group">${d.items.map((f,i)=>'<div class="badgedFood">'+row('edit:'+i,'',f.name,portion(f)+' · '+(f.source||'My food'),nut(f,'kcal')+' ✎')+foodBadge(f)+'</div>').join('')}</div>
 ${d.items.length?`<div class="between">${btn('search','Add food','link','plus')}${btn('log','More options','link','scan-line')}</div>`:''}
 ${(d.thumb||d.items.some(i=>i.estimated))?btn('pasteMeal',d.items.length?'Paste meal totals':'Paste nutrition','soft full','clipboard-paste'):''}
 ${d.items.some(i=>i.estimated)?'<p class="note">Tap a food to change the portion or search for another match.</p>':''}
 ${field('mealname','Meal name',d.name,'text','maxlength="100" placeholder="'+esc(mealName())+'"')}
 <div class="placeLine"><span>Restaurant (optional)</span>${btn('attachPlace','Find a location','link','map-pin')}</div>
 <input id="place" type="text" aria-label="Restaurant" value="${esc(d.restaurant||'')}" maxlength="100" placeholder="Home or restaurant" list="places">
 <details class="orderNote" ${d.customizations?'open':''}><summary>Order changes</summary>
 ${field('orderNotes','Sauces, extras or substitutions',d.customizations||'','text','maxlength="180" placeholder="Extra chicken, sauce on the side"')}
 <p class="note">Notes are saved with the order. Add or edit the foods to update nutrition.</p></details>
 ${cookReview()}
 <small id="locationLine">${esc(d.branch||'')}</small><datalist id="places">${res.map(r=>'<option value="'+esc(r)+'"></option>').join('')}</datalist>
 <div class="cols">${field('when','Date',d.date,'date','min="'+firstDay()+'" max="'+day()+'"')}${field('clock','Time',d.time,'time')}</div><div class="space"></div>
 ${d.items.length?btn('commit',editing?'Save changes':'Save meal','primary full','check'):''}
 ${editing?btn('copy','Log a copy for today','soft full','copy-plus')+btn('delete','Delete meal','link remove full','trash-2'):btn('abandon','Discard meal','link full')}`,null,()=>abandon());
 page.oninput=readFields;
}
function abandon(){
 if(draft?.holdShot)return ask('Discard this scan?','Remove the pending photo from FoodRings?','Discard',()=>{releaseScan();goReturn()});
 if(!draft?.items.length||editing){editing=null;goReturn();return}
 ask('Discard this meal?','Your saved meals will stay in your diary.','Discard',goReturn)
}
function commit(force=false,allowSkipped=false,checked=false){
 readFields();if(!draft?.items.length)return toast('Add at least one food.');
 if(draft.unmatched?.length&&!allowSkipped)return ask('Save matched foods only?','The unmatched foods will be left out of your totals. You can cancel to find them first.','Save matched',()=>commit(force,true));
 const concerns=accuracyWarnings(draft.items);
 if(!checked&&concerns.length)return ask('Check nutrition',concerns.join(' '),'Keep values',()=>commit(force,allowSkipped,true));
 const item=clone(draft);delete item.unmatched;delete item.holdShot;item.name=mealName();
 if(!inHistory(item.date))return toast('Choose a date within the last seven days.');
 if(!force&&learnDuplicate(item,editing,()=>commit(true,allowSkipped,true)))return;
 if(editing)db.meals=db.meals.filter(m=>m.id!==editing);
 db.meals.push(item);
 if(!save())return;
 releaseScan();editing=null;date=item.date;draft=null;
 scanCode='';photoHint='';
 date===day()?home():history();toast('Meal saved');
}
function favourite(){
 readFields();if(!draft?.items.length)return toast('Add a food before saving.');
 const name=mealName();const match=db.saved.find(m=>m.name===name);
 const add=()=>{db.saved=db.saved.filter(m=>m.name!==name);db.saved.unshift({...recipe(draft),id:match?.id||id(),name});if(save()){review();toast('Saved to favourites')}};
 if(!match)add();else sheet('Saved meal',btn('updatefav','Update favourite','primary full')+btn('unfav','Remove from favourites','link remove full'),{updatefav:add,unfav:()=>{db.saved=db.saved.filter(m=>m.name!==name);save();review();toast('Removed from favourites')}})
}
function past(m,edit){
 returnTo=screen==='history'?'history':screen==='saved'?'saved':'home';draft=clone(m);editing=edit?m.id:null;
 if(!edit){draft={...recipe(m),date:day(),time:time(),id:id()}}
 review()
}
function alertStatus(){
 try{return !!A.alertsEnabled?.()}catch{return false}
}
function alertControl(){
 const active=alertStatus();
 return row('alertSettings','bell','Scan notifications',active?'On · You can lock the screen while a meal photo is checked.':'Allow alerts to get a result with the screen off.');
}
function refreshAlertControl(){
 const target=$('#alertControl');
 if(target){target.innerHTML=alertControl();icons()}
}
const modes={meal:['Meal photo','scan-line','Keep the whole plate in view. Check any sauces and portion estimates before saving.'],barcode:['Scan barcode','barcode','Photograph the whole barcode in focus. The barcode is read on your phone. Product lookups send only its number to Open Food Facts.'],label:['Nutrition label','scan-text','Fill the frame with the nutrition panel. Keep the text upright. Verify the serving and each value before saving.'],receipt:['Receipt','receipt','Photograph the item lines only. Select the foods you ate. Receipt text stays on your phone.']};
function scan(kind,immediate=''){
 initDraft();if(curr||busy)return progress();
 if(kind!=='label')scanCode='';
 scanType=kind;const [name,n,tip]=modes[kind];
 const online=kind==='meal';
 mount('scan',header(name)+`<div class="scanner">${ic(n)}<h2>${name}</h2><div class="sub">${tip}</div></div>
 ${online?field('hint','Food hint (optional)',photoHint,'text','maxlength="70" placeholder="e.g. Chicken biryani"')+`<div class="box"><div class="between"><b>${db.pref.online===null?'Choose a scanner':db.pref.online?'Online with offline fallback':'On this phone'}</b>${btn('privacy','Change','link')}</div><div class="sub">${db.pref.online?'Review and blur the image before sending it and any hint to FreeAPI Vision.'+(db.pref.backup?' Food-101 may also receive the image.':''):'Offline mode suggests a food using a standard portion.'}</div></div>`:'<div class="note">Images are processed on this device.</div>'}
 ${online?`<label class="fieldline"><span>Search unmatched names online<small class="block">Search worldwide by the first missing food name. This lookup sends no photo.</small></span><input type="checkbox" id="scanNames" ${db.pref.autoNames?'checked':''}></label>`:''}
 <div class="pair">${btn('camera','Camera','primary','camera')+btn('gallery','Gallery','soft','images')}</div>
 ${online?'<div id="alertControl" class="group alertLine">'+alertControl()+'</div>':''}
 ${kind==='barcode'?field('digits','Or enter barcode','','text','inputmode="numeric" maxlength="18"')+btn('lookup','Find product','soft full','search'):''}
 ${kind==='label'?btn('manual','Enter label by hand','link full'):''}`,null,backToDraft);
 if($('#scanNames'))$('#scanNames').onchange=e=>{if(blockedNet()){e.target.checked=false;return privacyAction('prBlocked')}db.pref.autoNames=e.target.checked;if(!save())e.target.checked=!!db.pref.autoNames};
 if(immediate)capture(immediate);
}
function privacy(next){
 if(blockedNet())return privacyAction('prBlocked');
 const was=db.pref.online;
 sheet('Photo recognition',`<div class="box"><h3>Online estimate</h3><p class="note">FreeAPI Vision receives a compressed copy of the selected photo and any food hint. The image is re-encoded without location tags. The service sends it to another AI provider. Retention by that provider is unverified.</p>
 <p class="note">Before every upload, check for faces and personal details. Tap or drag to blur anything missed. Your diary and goals stay on your phone. Service limits and availability vary.</p>
 <label class="fieldline"><span>Allow Food-101 as backup<small style="display:block">On failure, also send the image to a public Hugging Face demo. Retention is unverified.</small></span><input type="checkbox" id="fallback" ${db.pref.backup?'checked':''}></label>
 ${btn('accept','Review before upload','primary full','cloud')}</div>
 <p class="note">Offline mode identifies a likely dish and uses a database serving. It does not measure food weight.</p>
 ${btn('local','Keep photos on this phone','soft full','smartphone')}`,{accept:()=>pick(true),local:()=>pick(false)});
 function pick(v){db.pref.online=v;db.pref.backup=v&&$('#fallback').checked;save();close();if(next)next();else screen==='settings'?settings():screen==='privacyPanel'?privacyDashboard(privacyDashboard.back):scan('meal')}
}
function capture(which){
 if(curr||busy)return progress();
 photoHint=$('#hint')?.value.trim()||'';
 if(scanType==='meal'&&!blockedNet()&&db.pref.online===null)return privacy(()=>{const oldHint=photoHint;scan('meal');$('#hint').value=oldHint;capture(which)});
 A.pick(scanType,which==='camera',!!db.pref.online,!!db.pref.backup,photoHint)
}
function clearScan(){A.discard();curr=null;done='';busy=null}
let openScanOnResume=false;
function poll(force=false){
 force=force||openScanOnResume;
 if(settingsId>0||screen==='designer'||!ledgerOK)return;
 const q=parse(A.result());
 if(q.kind==='meal'&&q.id&&(document.hidden||(A.canReview&&!A.canReview()))){
   openScanOnResume=force||screen==='progress';return
 }
 openScanOnResume=false;
 if(q.busy){curr=null;busy=q.busy;if(force)progress();else if((screen==='home'||screen==='log')&&!$('#pending .group'))pending();return}
 busy=null;
 if(!q.id){curr=null;done='';if(screen==='progress'){backToDraft();toast('That scan is no longer available.')}return}
 if(q.id===done){if(force&&curr&&screen!=='progress')progress();return}
 curr=q;done=q.id;
 if(screen==='progress'||force){progress()}else if(screen==='home'||screen==='log')pending();else toast('Scan ready. Open Today to review.')
}
function progress(){
 initDraft();
 if(busy){mount('progress',header('Reading food')+`<div class="scanner"><div class="spin"></div><h2>Working on your scan</h2><p class="sub">${busy==='meal'&&db.pref.online?'Online analysis can take over a minute. If it fails, the offline model will try.':'Looking for a match…'}</p></div><p class="note">${busy==='meal'?(alertStatus()?'You can lock your screen. Tap the result notification to review your meal.':'You can lock your screen. Reopen FoodRings for the result, or allow scan notifications in Settings.'):'You can return to Today while this finishes.'}</p>${draft.items.length?'':btn('home','Back to Today','soft full')}`,null,()=>draft.items.length?review():home());return}
 if(!curr)return backToDraft();
 const r=curr;
 if(draft.holdShot===r.id&&draft.unmatched?.length)return findMissing(0);
 if(r.kind==='barcode'&&r.code&&!r.items&&!r.error){clearScan();return lookup(r.code)}
 if(r.kind==='meal'&&r.error&&r.thumb){applyPhoto(r);return}
 if(r.error){
  mount('progress',header('Scan result')+empty('scan-line','Check this scan',r.error)+
   (r.kind==='meal'?btn('retry','Recheck photo','soft full','refresh-cw'):'')+
   (r.kind==='barcode'||r.kind==='label'?btn('scanlabel','Photograph nutrition label','primary full','scan-text'):'')+
   btn('scansearch','Search foods','soft full','search')+btn('scanmanual','Enter food manually','soft full','pencil')+btn('discard','Discard scan','link full'),null,discard);return
 }
 if(r.kind==='receipt'){
  const lines=(r.lines||[]).filter(Boolean);
  mount('progress',header('Receipt items')+`<p class="note">Only select items you ate. Review matches and amounts before saving.</p><div class="box">${lines.map((t,i)=>`<label class="fieldline"><span>${esc(t)}</span><input type="checkbox" data-line="${i}"></label>`).join('')}</div>${btn('addlines','Review selected','primary full')}${btn('scansearch','Search instead','soft full')}`,null,discard);return
 }
 if(r.kind==='label'){
  const data=r.items?.[0]||{};
  mount('progress',header('Check label')+`<p class="note">${esc(r.warning)}</p>${btn('editlabel','Review values','primary full')}<pre>${esc(r.text||'')}</pre>${btn('discard','Discard scan','link full')}`,null,discard);
  manual({...data,name:'',source:'Nutrition label'},-1,true,'Confirm the label and enter the product name.');return
 }
 if(r.kind==='barcode'&&r.items?.length){
   const f={...r.items[0],code:r.code,source:'Open Food Facts'};
   db.products[r.code]=f;scanCode=r.code;save();clearScan();scan('barcode');choose(f);return
 }
 applyPhoto(r);
}
function discard(){scanCode='';clearScan();backToDraft()}
let routedScan='',currScan='';
function applyPhoto(r){
 currScan=r.id||id();
 const matched=[],missing=[];
 const alternatives=(r.alternatives||[]).filter(x=>typeof x==='string'&&x.trim()).slice(0,4);
 for(const x of r.items||[]){
  if(!x||typeof x.name!=='string'||!x.name.trim())continue;
  const exact=db.custom.find(f=>norm(f.name)===norm(x.name)&&(!f.restaurant||f.restaurant===draft.restaurant))||Foods.resolve(x.name)||world.resolve(x.name);
  const serving=exact&&(x.grams>0&&exact.grams>0&&exact.measure!=='mL'?scale(exact,x.grams/exact.grams):clone(exact));
  if(num(x.kcal)!=null){
   const f={...x,estimated:true,source:x.source||r.source||'Photo estimate'};
   // Only merge nutrients for the same named food at a known weight with
   // similar energy. Uncertain matches remain a visible choice.
   if(serving&&x.grams>0&&exact.grams>0&&exact.measure!=='mL'&&norm(exact.name)===norm(x.name)&&Math.abs(serving.kcal-f.kcal)<=Math.max(5,f.kcal*.15)){
    let filled=false;
    if(reportHas(exact))f.carbsExcludeFibre=num(f.carbs)==null&&num(serving.carbs)!=null;
    for(const k of basic.slice(1))if(num(f[k])==null&&num(serving[k])!=null){f[k]=serving[k];filled=true}
    if(filled)f.source+=' + '+(exact.source||'database');
   }
   delete f.lookup;matched.push(f)
  }else if(serving){
   serving.estimated=true;serving.source=(r.source||'Photo')+' · '+(serving.source||'Saved food');
   matched.push(serving)
  }else missing.push({name:x.name,lookup:x.lookup||'',grams:num(x.grams),alts:alternatives,recognized:true,
    handled:!!r.lookupHandled,cached:norm(r.publicLookup?.query)===norm(x.name)?r.publicLookup.result:null})
 }
 if(!matched.length&&!missing.length){
  missing.push({name:'',lookup:typeof r.hint==='string'?r.hint.trim().slice(0,70):'',alts:alternatives,recognized:false})
 }
 if(r.thumb)draft.thumb=r.thumb;
 const index=draft.unmatched?.length||0;
 draft.items.push(...matched);
 if(missing.length)draft.unmatched=(draft.unmatched||[]).concat(missing);
 draft.warning=[r.warning||r.error,'Check the match and serving before saving.'].filter(Boolean).join(' ');
 if(!draft.items.length&&r.id)draft.holdShot=r.id;
 else clearScan();
 if(missing.length&&(!matched.length||db.pref.autoNames===true))return findMissing(index,true);
 review()
}
function findMissing(i,first=false){
 const g=draft.unmatched?.[i];if(!g)return review();
 search(g.name||g.lookup||'','',false,-1,i);
 // Optional, once per scan. Only the first food label, never a list of items.
 if(g.cached){
  const token=++serial;
  inFlight={token,scope:'food',box:$('#remote'),q:g.name};
  finishLookup(token,'food',g.cached);
  return;
 }
 if(!g.handled&&first&&g.recognized&&db.pref.autoNames===true&&routedScan!==currScan){routedScan=currScan;startLookup('food',true)}
}
function chooseAlternative(n){
 const g=draft.unmatched?.[gapIndex];if(!g)return;
 const options=[...new Set([g.name,g.lookup,...g.alts].filter(Boolean))];
 if(options[n])search(options[n],'',false,-1,gapIndex);
}
function releaseScan(){
 if(!draft?.holdShot)return;
 if(curr?.id===draft.holdShot)clearScan();
 delete draft.holdShot;
}
function matchedGap(){
 if(gapIndex>=0&&draft.unmatched){
  draft.unmatched.splice(gapIndex,1);gapIndex=-1;
  if(!draft.unmatched.length)delete draft.unmatched;
 }
 releaseScan()
}
function missingPanel(){
 if(!draft.unmatched?.length)return '';
 return title('Needs a match')+'<div class="group">'+draft.unmatched.map((g,i)=>row('findMissing:'+i,'search',g.name||'Name the food',g.grams?nice(g.grams)+' g suggested':'Search by name or enter nutrition')).join('')+'</div>'+
  (draft.holdShot?btn('later','Review later','soft full','clock-3'):'')
}
function refreshMyWidgets(){
 if(!ledgerOK)return toast('Open your diary before refreshing.');
 A.update(JSON.stringify(summ(day())));
 const count=A.refreshWidgets();
 const line=count>0?'Update sent to '+count+' widget'+(count>1?'s':'')+'. Check the amounts on your phone.':
  count===0?'Android did not report any FoodRings widgets. Add FoodRings from the home screen widget list.':
  'Android could not refresh every widget. Remove and add the affected widget, then retry.';
 sheet('Widget refresh',`<p class="note">${esc(line)}</p><div class="box"><div class="kicker">Today · Eaten</div><h2>${nut(summ(day()),'kcal')}</h2>${macro(summ(day()))}</div><p class="note">For a direct comparison, choose Eaten in Widget design and turn off Privacy mode. A launcher or LockStar may take longer to redraw.</p>${btn('close','Done','primary full')}`)
}

function lookup(code){
 code=String(code||'').replace(/[\s-]/g,'');
 if(!/^(?:\d{8}|\d{12,14})$/.test(code))return toast('Use the 8, 12, 13 or 14 barcode digits.');
 scanCode=code;
 if(db.products[code]){scan('barcode');choose(db.products[code]);return}
 if(blockedNet())return privacyAction('prBlocked');
 if(A.product(code)){done='';curr=null;poll(true)}else toast('Another scan is in progress.')
}


function editGoals(){
 sheet('Daily goals','<p class="note">These are editable examples. Enter your own daily targets. They set the progress rings and bars.</p><div class="cols">'+basic.map(k=>field('g_'+k,info[k]+' ('+unit(k)+')',db.goals[k],'number','min="1" max="99999" step="any"')).join('')+'</div><div class="space"></div>'+btn('applygoals','Save goals','primary full','check'),{applygoals:()=>{
  const g={};for(const k of basic){let n=Number($('#g_'+k).value);if(!(n>0&&n<100000))return toast('Check your '+info[k].toLowerCase()+' goal.');g[k]=n}
  db.goals=g;db.customGoals=true;if(save()){close();screen==='settings'?settings():screen==='history'?history():home();toast('Goals saved')}
 }})
}
function settings(){
 let st=parse(A.status());
 mount('settings',`<h1>Settings</h1>${title('Appearance')}<div class="group">${row('designer','panels-top-left','Widget design','Orbit, rings, bars, detailed and compact')+row('refreshWidgets','refresh-cw','Refresh widgets','Send today’s totals to the launcher again')}${row('goals','target','Daily goals',nice(db.goals.kcal,0)+' kcal · '+nice(db.goals.protein)+' g protein')}
 <label class="fieldline">App theme<select id="theme" style="width:125px">${['dark','light','auto'].map(t=>`<option value="${t}" ${db.pref.theme===t?'selected':''}>${{dark:'Dark',light:'Light',auto:'System'}[t]}</option>`).join('')}</select></label></div>
 ${title('Privacy')}<div class="group">${row('prHome','shield-check','Privacy dashboard',blockedNet()?'Offline only · Manage history':'Hybrid · Manage connections and history')}</div>
 ${title('Scanning')}<div class="group">${row('privacy','scan-line','Photo recognition',db.pref.online?'FreeAPI Vision'+(db.pref.backup?' + Food-101 backup':'')+' · Offline fallback':db.pref.online===null?'Choose online or on-device':'On device only')}
 <div id="alertControl">${alertControl()}</div>
 ${row('status','activity','Service status',db.pref.online?st.state:'Online scanner off')}
 <label class="fieldline"><span>Search unmatched names online<small class="block">Check the first missing name in Open Food Facts worldwide. Only the name is sent.</small></span><input type="checkbox" id="autoNames" ${db.pref.autoNames?'checked':''}></label></div>
 ${title('Diary')}<div class="group">${row('remindOpen','bell','Meal reminders','Only when a meal is missing')+row('retention','history','Automatic deletion','7 days of history · 10 days of recent foods')+row('transfer','folder-input','Import previous diary','Keep existing meals and check totals first')+row('export','download','Export backup','Save a private copy of your diary')+row('import','upload','Restore backup','Replace diary from a FoodRings file')+row('about','info','About & privacy','FoodRings 1.8.2')}</div>
 <p class="note">No sign-in or subscription. Meals stay on this phone unless you export a backup. DailyRings is separate.</p>`,'settings');
 $('#autoNames').onchange=e=>{if(blockedNet()){e.target.checked=false;return privacyAction('prBlocked')}db.pref.autoNames=e.target.checked;if(!save())e.target.checked=!!db.pref.autoNames};
 $('#theme').onchange=e=>{db.pref.theme=e.target.value;theme();save()};
}
function retentionInfo(){
 sheet('Automatic deletion',`<h3>7 days of history</h3>
 <p class="note">Today and the previous six days include meal times, daily totals and meal thumbnails. Older diary entries and their pictures are removed.</p>
 <h3>10 days of recent foods</h3>
 <p class="note">Saved keeps reusable portions, food names, restaurant and nutrition values with an expiry date. Log a food again to start a new ten-day window.</p>
 <h3>What stays</h3>
 <p class="note">Favourites stay until you remove them. They keep ingredients and portions without meal dates or pictures. Custom foods, saved corrections, recipes, pinned restaurants and cached products stay until removed. Water logs and day markers follow the seven-day rule.</p>
 <p class="note">Cleanup uses your phone’s calendar. Android may delay background work. FoodRings also checks when you open it. Gallery originals and exported backups are separate.</p>`);
}
function about(){
 sheet('About FoodRings',`<h3>Version 1.8.2</h3><p class="note">FoodRings AI keeps chat and activity on this phone for up to 24 hours. The optional Qwen download is separate from your diary. Online AI shortcuts open your browser. You decide what to send and which answer to paste. Use Privacy dashboard to block connections or clear data.</p>
 <p class="note">Your meals, favourites and small meal thumbnails are stored locally. Exported backups contain private information in an unencrypted JSON file. Keep backups in a private location. Export before reinstalling.</p>
 <h3>Voice and sharing</h3>
 <p class="note">Voice uses the phone’s on-device recognizer after you tap Start speaking. You can type instead. Shared text and screenshots use the local nutrition editor. FoodRings does not save audio or screenshot images. Meal reminders are optional and stored on this device.</p>
 <h3>Screenshot recognition</h3>
 <p class="note">Use Screenshot to read a nutrition panel from your gallery. It runs on your phone even when online meal estimates are enabled. Only the selected area is read. FoodRings keeps the screenshot in memory during review and saves only the food details you confirm. Log photo follows your separate meal photo settings.</p>
 <h3>Paste nutrition</h3>
 <p class="note">FoodRings reads clipboard text only when you choose a paste action or Use clipboard. Parsing happens on this device. The original text is discarded when you leave the editor. Saved food names, portions and nutrition follow the usual diary rules. The clipboard itself is managed by Android.</p>
 <h3>What goes online</h3>
 <p class="note">Optional photo analysis sends the selected image without original metadata and an optional hint to FreeAPI Vision. If you enable Food-101, that service can receive the same photo after a failed request. These services can see the connection IP address. Photo retention by third parties is unverified. Offline recognition suggests a name and standard serving. Always check estimates, especially mixed dishes.</p>
 <p class="note">Search online sends the displayed food query to Open Food Facts. Automatic lookup is optional and sends only the first unmatched photo label. Canadian and worldwide location searches send the typed name and optional city to Photon when you tap Search. Both services see your IP address. They receive no photo, diary or GPS data. Avoid entering private details. Your selected branch stays with the meal.</p>
 <p class="note">Search Google in browser opens a separate search only after confirmation. Your browser may use your signed-in account and history. Enter any values you choose manually.</p>
 <p class="note">A meal scan can continue with the screen locked. Each scan has a 2½-minute time limit. Alerts omit meal details. The latest pending result stays on this device until handled or expired.</p>
 <p class="note">Barcodes are read on your phone. Uncached codes are sent to Open Food Facts. Camera and gallery use your selected Android apps. Labels and receipts are read locally with English text recognition.</p>
 <h3>Nutrition data</h3>
 <p class="note">${nice(Foods.count+menuItems.length+world.count,0)} offline entries. Adapted from Health Canada, Canadian Nutrient File 2015 and USDA FoodData Central, FNDDS 2021–2023. UK CoFID 2021 entries exclude fibre from carbs. Independent estimates, no agency endorsement. Selected menu data from ${esc(menuNames.join(', '))}. Check current menus and product labels. Open Food Facts contributors, openfoodfacts.org, Open Database License (ODbL).</p>
 <p class="note">Locations via Photon · © OpenStreetMap contributors (ODbL). www.openstreetmap.org/copyright</p>
 ${btn('licenses','Credits and licences','soft full','book-open')}`)
}
function designer(){
 close();screen='designer';nav.hidden=true;page.innerHTML='';page.className='';scrollTo(0,0);
 uiBack=()=>settingsId>0?A.exit():settings();
 showDesigner(page,settingsId>0?settingsId:null,summ(day()),(i,c)=>{
   if(!A.setWidget(i,JSON.stringify(c)))return toast('Could not update this widget.');
   if(settingsId<=0){settings();toast(i?'Widget updated':'New widget defaults saved')}
 },uiBack,db.saved)
}
// A new installation has a separate Android sandbox. Only a user-chosen
// export crosses that boundary. Import never deletes a local record.
function transferBanner(){
 if(typeof A.importDiary!=='function'||db.meals.length||db.dismissTransfer)return '';
 return `<div class="transferBanner">
  <button data-act="transfer">${ic('folder-input')}<span><b>Import previous diary</b><small>Preview today’s meals from your backup</small></span></button>
  ${icon('hideTransfer','x','Dismiss import shortcut')}
 </div>`
}
function mergeNewIds(here,from){
 const result=[...(here||[])],seen=new Set(result.map(entry=>entry.id));
 for(const entry of from||[]){
  if(!seen.has(entry.id)){seen.add(entry.id);result.push(entry)}
 }
 return result
}
function previewTransfer(raw){
 const stamp=day();
 const incoming=parse(A.prepare(raw),null);
 if(!valid(incoming))return toast('This file is not a complete FoodRings backup. Your meals are unchanged.');
 if(!ledgerOK||!valid(db))return toast('Unable to verify this diary. No meals were imported.');
 const current=db;
 const rev=String(current.rev||'');
 const empty=!current.meals.length&&!current.saved.length&&!current.custom.length&&!current.recent.length&&
   !current.customGoals&&!Object.keys(current.products).length&&
   !['places','drinks','recipes','corrections','completeDays'].some(k=>current[k]?.length);
 const next=empty?{...incoming}:{...current};
 if(empty)next.pref={theme:['dark','auto','light'].includes(incoming.pref.theme)?incoming.pref.theme:'dark',online:null,backup:false,autoNames:false};
 next.meals=mergeNewIds(current.meals,incoming.meals);
 next.drinks=mergeNewIds(current.drinks,incoming.drinks);
 next.dismissTransfer=true;
 const fromToday=incoming.meals.filter(m=>m.date===stamp),today=next.meals.filter(m=>m.date===stamp);
 const addition=next.meals.length-current.meals.length,water=next.drinks.length-(current.drinks||[]).length;
 const totals=sum(today.flatMap(m=>m.items)),oldCount=current.meals.filter(m=>m.date===stamp).length;
 const expected={...totals,date:stamp,goals:next.goals};
 const count=n=>nice(n,0)+' meal'+(n===1?'':'s');
 const noChanges=!empty&&addition===0&&water===0;
 sheet('Import previous diary',`<p class="note">The original app and backup stay unchanged. Check that the file includes your latest meal.</p>
  <div class="transferCheck">
   <div class="kicker">Today · ${esc(datestr(stamp))}</div>
   <h2>${count(fromToday.length)} in the backup</h2>
   ${fromToday.length?fromToday.map(m=>`<div class="transferMeal"><span>${esc(m.name||m.items[0].name)}</span><b>${nut(sum(m.items),'kcal')}</b></div>`).join(''):'<p class="warn">This backup has no meals for today. If you logged food today, cancel and export a fresh backup in your old app.</p>'}
   <div class="transferResult">After import · ${count(today.length)} · ${nut(totals,'kcal')}</div>
   <div class="readMacros">${pasteMacroSummary(totals)}</div>
  </div>
  <p class="note">${count(oldCount)} already here today. ${empty?'Your saved foods, goals and order history will transfer too. Online photo recognition will be off.':'Only missing meals and water entries will be added. Existing entries, settings and saved foods stay unchanged.'}</p>
  <p class="note">${noChanges?'Already up to date. Nothing to add.':'Across seven days, this adds '+count(addition)+' and '+water+' water '+(water===1?'entry':'entries')+'. Matching entry IDs are skipped.'}</p>
  <div class="pair">${btn('close',noChanges?'Close':'Cancel','soft')}${noChanges?'':btn('transferYes','Import diary','primary','check')}</div>`,{
   transferYes:()=>{
    if(noChanges)return close();
    if(stamp!==day()||db!==current||String(db.rev||'')!==rev){close();return toast('Your diary changed. Open the backup again to check updated totals.')}
    next.rev=id();
    if(!valid(next)){close();return toast('This backup could not be verified. No changes made.')}
    let ok=false;
    try{ok=A.saveTransfer(JSON.stringify(next),JSON.stringify(expected),rev,stamp)}catch{}
    close();
    if(!ok){refresh(true);return toast('Could not import. Check available space and open the latest backup again.')}
    const stored=loadDiary();
    if(!valid(stored)){ledgerOK=false;return logIntent()}
    db=stored;ledgerOK=true;draft=null;editing=null;theme();home();
    const actual=summ(stamp);
    const okTotals=list(stamp).length===today.length&&basic.every(k=>actual[k]===expected[k]);
    toast(okTotals?'Imported · '+count(today.length)+' today · '+nut(totals,'kcal'):'Totals changed. Compare Today with your original diary.')
   }
  })
}

function restore(raw){
 const next=parse(A.prepare(raw));if(!valid(next))return toast('That backup is incomplete or invalid.');
 ask('Replace diary?',next.meals.length+' meals in the last 7 days. This replaces your meals, recent foods, favourites and goals. The 7-day and 10-day limits apply to this backup. Online photos will be off until you choose again.','Restore',()=>{
 next.pref={theme:['dark','auto','light'].includes(next.pref.theme)?next.pref.theme:'dark',online:null,backup:false,autoNames:false};
 db=next;ledgerOK=true;draft=null;editing=null;clearScan();if(save()){theme();home();toast('Diary restored')}
 })
}
function logIntent(){
 settingsId=A.configureId();
 if(settingsId>0){if(ledgerOK)A.update(JSON.stringify(summ(day())));return designer()}
 if(!ledgerOK){mount('error',empty('circle-alert','Could not read your diary','No entries have been overwritten. Restore a FoodRings backup to continue.',btn('import','Restore backup')),null,null);return}
 const a=A.action();
 if(a==='share')return takeShare();
 if(a==='scanResult'){
   if(!screen)home();
   poll(true);
   return;
 }
 date=day();draft=null;editing=null;home();poll();
 if(a==='photo'||a==='barcode'){initDraft();scan(a==='photo'?'meal':'barcode','camera')}
 else if(a==='search')search();else if(a==='favourites')saved();
 else if(a==='log')openLog();
 else if(a==='voice')voiceScreen();
 else if(a==='water')waterPanel(day());
 else if(a==='ask')askChat();else if(a==='outside')startPaste('external');
 else if(a==='paste')startPaste();
 else if(a==='screenshot')startPaste('add',true);
 else if(a==='quickFav'){
  const favourite=db.saved.find(m=>m.id===A.favouriteId());
  if(favourite)past(favourite,false);else{saved();toast('Choose a favourite in Widget design.')}
 }
}

// Batch recipes keep ingredient-level nutrition. Logging a fraction scales
// the individual foods, so missing values, provenance and fibre rules survive.
function validCookData(x,good){
 const validId=v=>typeof v==='string'&&/^[a-z0-9]+$/.test(v);
 const named=v=>v&&typeof v.name==='string'&&v.name.trim()&&v.name.length<=160;
 const foodList=r=>named(r)&&(r.customizations==null||typeof r.customizations==='string'&&r.customizations.length<=180)&&Array.isArray(r.items)&&r.items.length>0&&r.items.every(good);
 const set=(array,check)=>array===undefined||Array.isArray(array)&&array.every(r=>r&&validId(r.id)&&check(r))&&new Set(array.map(r=>r.id)).size===array.length;
 return set(x.recipes,r=>foodList(r)&&['g','servings'].includes(r.mode)&&Number.isFinite(r.yield)&&r.yield>0&&r.yield<=1000000)&&
        set(x.places,p=>named(p)&&typeof p.branch==='string'&&p.branch.length<=300&&Array.isArray(p.orders)&&p.orders.every(foodList))
}
function cookFoods(items){
 // Never retain a photo, receipt, diary ID, timestamp or unreviewed scan.
 const fields=['name','grams','unit','source','measure','servingNote','estimated','carbsExcludeFibre','foodCode','code','barcode','matchNote','restaurant',...keys];
 return items.map(f=>{const clean={};for(const key of fields)if(f[key]!=null&&['string','number','boolean'].includes(typeof f[key]))clean[key]=f[key];return clean})
}
function cookSaved(){
 return `<div class="pair cookTiles"><button data-act="cookBook">${ic('chef-hat')}<span>Recipes<small>${(db.recipes||[]).length} saved</small></span></button><button data-act="cookSpots">${ic('map-pin')}<span>Restaurants<small>${(db.places||[]).length} pinned</small></span></button></div>`
}
function cookLog(){return row('cookBook','chef-hat','Recipes','Calculate a batch or add a serving')}
function cookReview(){
 return `<div class="cookReview">${draft?.items.length?btn('cookBatch','Split a recipe','link','chef-hat'):''}${btn('cookPin','Save restaurant','link','map-pin')}</div>`
}
function cookPlaces(){
 const pins=db.places||[];
 return `<div class="between cookPins"><small>Favourite places</small>${btn('cookPin','Pin a place','link','map-pin')}</div>`+
  (pins.length?'<div class="cookScroll">'+pins.map(p=>btn('cookSpot:'+p.id,esc(p.name)+(p.branch?'<small>'+esc(p.branch)+'</small>':''),'cookChip')).join('')+'</div>':'')
}
function cookQuantity(r,n){
 return nice(n,3)+(r.mode==='g'?' g':n===1?' serving':' servings')
}
let cookState=null;
function cookBook(backFn){
 const exit=backFn||(screen==='saved'?saved:openLog);
 cookState={exit};
 const recipes=db.recipes||[];
 mount('cookBook',header('Recipes')+`
 <div class="box cookIntro">${ic('chef-hat')}<h2>Cook once, log a portion</h2>
 <p class="note">Enter the whole batch, then choose how much you ate. You can also open a meal and tap Split a recipe.</p>
 ${btn('cookNew','New recipe','primary full','plus')}</div>
 ${recipes.length?title('Your recipes')+'<div class="group">'+recipes.map(r=>row('cookOpen:'+r.id,'cooking-pot',r.name,cookQuantity(r,r.yield)+' · '+r.items.length+' ingredient'+(r.items.length===1?'':'s'),nut(sum(r.items),'kcal'))).join('')+'</div>':''}`,null,()=>{cookState=null;exit()})
}
function cookBegin(r,fromMeal=false){
 const exit=fromMeal?review:cookState.exit;
 const back=()=>{if(fromMeal){cookState=null;review()}else cookBook(exit)};
 const batch=r?clone(r):{id:id(),name:fromMeal?mealName().slice(0,100):'',items:fromMeal?cookFoods(draft.items):[],mode:'servings',yield:4};
 cookState={exit,back,fromMeal,r:batch,existing:!!r,amount:batch.mode==='g'?Math.min(batch.yield,100):Math.min(batch.yield,1),dirty:!r};
 cookDraw()
}
function cookDraw(){
 const st=cookState,r=st.r,grams=r.mode==='g';
 const leave=()=>{if(st.dirty&&r.items.length)ask('Leave recipe?','Discard your recipe changes? Any previously saved recipe and meal will stay unchanged.','Discard',st.back);else st.back()};
 const inp='step="any" min="0" inputmode="decimal"';
 mount('cook',header(st.existing?'Edit recipe':'Batch recipe',st.existing?icon('cookForget','trash-2','Delete recipe'):'')+`
 <div class="box cookHero">
 <div id="cookPortion" aria-live="polite"></div>
 <div class="recentSwitch">${['servings','g'].map(k=>`<button class="mode" data-act="cookMode:${k}" aria-pressed="${k===r.mode}">${k==='g'?'Cooked weight':'Servings'}</button>`).join('')}</div>
 <div class="cols">${field('cookYield',grams?'Full batch (g)':'Batch servings',r.yield??'','number',inp)}${field('cookAmount',grams?'My portion (g)':'Servings eaten',st.amount??'','number',inp)}</div>
 <small class="block">${grams?'Use the total cooked weight, excluding the container.':'Equal portions divide every ingredient by the batch yield.'}</small>
 <div class="chips">${[[.25,'¼'],[.5,'½'],[.75,'¾'],[1,'All']].map(([factor,label])=>btn('cookFraction:'+factor,label+' batch','chip')).join('')}</div>
 </div>
 ${field('cookName','Recipe name',r.name,'text','maxlength="100" placeholder="e.g. Chicken biryani" autocomplete="off"')}
 ${title('Ingredients',btn('cookFind','Add food','link','plus'))}
 ${r.items.length?'<div class="group">'+r.items.map((f,i)=>row('cookItem:'+i,'',f.name,portion(f),nut(f,'kcal')+' ✎')).join('')+'</div>':'<p class="note">Add all ingredients for the entire recipe, including oil and sauces.</p>'}
 <p class="note">Save a reusable copy with ingredients and amounts only. Your diary changes when you save the meal.</p>
 <div class="cookBottom">${btn('cookUse',st.fromMeal?'Use portion in meal':'Add portion to meal','primary full','utensils')}${btn('cookSave','Save recipe','link full','bookmark')}</div>`,null,leave);
 $('#cookName').oninput=e=>{r.name=e.target.value;st.dirty=true;if($('[data-act="cookUse"]').textContent.indexOf('Save recipe')<0)cookPreview()};
 $('#cookYield').oninput=e=>{r.yield=num(e.target.value);st.dirty=true;cookPreview()};
 $('#cookAmount').oninput=e=>{st.amount=num(e.target.value);cookPreview()};
 cookPreview()
}
function cookPreview(){
 const {r,amount}=cookState;
 const complete=r.yield>0&&r.yield<=1000000&&r.items.length;
 const ratio=complete&&amount>0&&amount<=r.yield?amount/r.yield:0;
 const portionFoods=ratio?r.items.map(f=>scale(f,ratio)):[];
 const s=sum(portionFoods),total=sum(r.items);
 const note=!r.items.length?'Add your first ingredient':!complete?'Enter a positive batch size':!ratio?'Choose a portion up to the full batch':cookQuantity(r,amount)+' of '+cookQuantity(r,r.yield);
 $('#cookPortion').innerHTML=`<div class="between cookDial"><div class="grow"><div class="kicker">My portion</div><div class="huge">${ratio?nut(s,'kcal'):'—'}</div><small>${note}</small></div>
 <div class="cookRing" style="--part:${ratio*360}deg"><b>${ratio?nice(100*ratio,1)+'%':ic('cooking-pot')}</b></div></div>`+
 (ratio?macro(s):'')+(r.items.length?`<div class="between cookSummary"><small>Whole batch</small><b>${nut(total,'kcal')}</b></div>`:'');
 $('#page [data-act="cookUse"]').disabled=!ratio;
 $('#page [data-act="cookSave"]').disabled=!complete;
 $('#page [data-act="cookUse"]').innerHTML=ic('utensils')+(cookState.dirty?'Save recipe & use portion':cookState.fromMeal?'Use portion in meal':'Add portion to meal');
 icons()
}
function cookFinish(serve){
 const st=cookState,r=st.r;
 const name=r.name.trim();
 if(!name){$('#cookName').focus();return toast('Give your recipe a name.')}
 if(!r.items.length||!(r.yield>0&&r.yield<=1000000))return toast('Add ingredients and a valid batch size.');
 if(serve&&!(st.amount>0&&st.amount<=r.yield))return toast('Check your portion.');
 if(st.dirty){
  const clean={id:r.id,name,mode:r.mode,yield:r.yield,items:cookFoods(r.items)};
  db.recipes=[clean,...(db.recipes||[]).filter(x=>x.id!==r.id)];
  if(!save())return;
 }
 if(!serve){st.back();toast('Recipe saved. No food was logged.');return}
 const items=r.items.map(f=>scale(f,st.amount/r.yield));
 if(!draft){returnTo='saved';date=day();draft=newDraft();editing=null}
 if(st.fromMeal||!draft.items.length)draft.name=(name+' · '+cookQuantity(r,st.amount)).slice(0,100);
 if(st.fromMeal)draft.items=items;else draft.items.push(...items);
 cookState=null;review()
}
function cookAdd(){
 sheet('Add an ingredient',field('cookQuery','Search on this phone','','search','placeholder="Try 2 eggs or 100 g rice" maxlength="140"')+'<div id="cookMatches"></div>');
 const input=$('#cookQuery');
 const recent=db.meals.slice().reverse().flatMap(m=>m.items);
 const render=()=>{
  const q=input.value.trim(),normQ=norm(q);
  const exact=q&&(Foods.resolve(q)||world.resolve(q)),seen=new Set();
  const local=db.custom.concat(recent).filter(f=>norm(f.name).includes(normQ));
  const choices=(exact?[exact]:[]).concat(local,Foods.search(q,20),q?world.search(q,8):[]).filter(f=>{
   const key=itemKey(f)+portion(f);if(seen.has(key)||num(f.kcal)==null)return false;seen.add(key);return true;
  }).slice(0,20);
  cookState.choices=choices;
  $('#cookMatches').innerHTML=choices.length?'<div class="group">'+choices.map((f,i)=>row('cookPick:'+i,'',f.name,portion(f)+' · '+(f.source||'Saved food'),nut(f,'kcal'))).join('')+'</div>':'<p class="note">Try a shorter ingredient name. For a new custom food, use Add food, then Split a recipe from meal review.</p>';icons()
 };
 input.oninput=render;render();input.focus()
}
function cookItem(f,index=-1){
 if(!f)return;
 const canWeigh=f.grams>0;
 const attrs='step="any" min="0" inputmode="decimal"';
 sheet(index<0?'Add ingredient':'Adjust ingredient',`<h3>${esc(f.name)}</h3>
 <p class="note">${esc(portion(f))} · ${esc(f.source||'Saved food')}</p>
 <div class="cols">${field('cookTimes','Servings',1,'number',attrs)}${canWeigh?field('cookGrams',f.measure==='mL'?'Volume (mL)':'Weight (g)',f.grams,'number',attrs):''}</div>
 <div id="cookIngredientTotal" class="note"></div>
 ${btn('cookInclude',index<0?'Add to batch':'Update ingredient','primary full','check')}
 ${index>=0?btn('cookRemove','Remove ingredient','link full remove','trash-2'):''}`,{
  cookInclude:()=>{
   if(!selectedFood)return toast('Check the amount.');
   const st=cookState;
   if(index<0)st.r.items.push(selectedFood);else st.r.items[index]=selectedFood;
   st.dirty=true;cookDraw()
  },
  cookRemove:()=>{cookState.r.items.splice(index,1);cookState.dirty=true;cookDraw()}
 });
 let selectedFood=null;
 const times=$('#cookTimes'),mass=$('#cookGrams');
 const update=e=>{
  const x=mass&&e?.target===mass?num(mass.value)/f.grams:num(times.value);
  if(mass&&e?.target===mass)times.value=+x.toFixed(6);
  else if(mass)mass.value=+(f.grams*x).toFixed(4);
  selectedFood=x>0&&x<=10000&&f.kcal*x<=1000000?scale(f,x):null;
  $('#cookIngredientTotal').textContent=selectedFood?nut(selectedFood,'kcal')+' in the batch':'Check the ingredient amount.';
 };
 times.oninput=update;if(mass)mass.oninput=update;update()
}


// Pins and orders are independent of the ten-day repeat log. Only an explicit
// save stores the restaurant, branch and (if selected) reusable order.
function cookPlaceBook(){
 const places=db.places||[];
 mount('cookSpots',header('Restaurants')+`<div class="box cookIntro">${ic('map-pin')}<h2>Your usual places</h2>
 <p class="note">Pin a branch or save your regular order from meal review. Pinned places stay on this phone until you remove them.</p>
 ${btn('cookPin','Pin a restaurant','primary full','plus')}</div>
 ${places.length?title('Favourite places')+'<div class="group">'+places.map(p=>row('cookSpot:'+p.id,'store',p.name,p.branch||'All locations',p.orders.length?p.orders.length+' order'+(p.orders.length===1?'':'s'):'')).join('')+'</div>':''}`,null,saved)
}
function cookPin(){
 const fromReview=screen==='review',fromPlaces=screen==='restaurant';
 const name=fromPlaces?$('#rest').value.trim():fromReview?draft.restaurant:'';
 const branch=fromPlaces?$('#city').value.trim():fromReview?draft.branch:'';
 const canOrder=fromReview&&draft.items.length&&!draft.unmatched?.length;
 const origin=screen;
 sheet('Save restaurant',field('cookStore','Restaurant or store',name,'text','maxlength="130" placeholder="Restaurant name"')+
  field('cookStreet','Branch or location (optional)',branch||'','text','maxlength="300" placeholder="e.g. Square One"')+
  (canOrder?`<label class="fieldline"><span>Keep this order too<small class="block">Include the foods and portions without a date or photo.</small></span><input type="checkbox" id="cookKeep" checked></label>
  ${field('cookOrderName','Order name',mealName().slice(0,100),'text','maxlength="100"')}`:'')+
  '<p class="note">Saved in Restaurants until you remove it.</p>'+btn('cookStoreSave','Save restaurant','primary full','map-pin'),{cookStoreSave:()=>{
   const name=$('#cookStore').value.trim().slice(0,130),branch=$('#cookStreet').value.trim().slice(0,300);
   if(!name)return toast('Enter the restaurant name.');
   const places=db.places||[];
   const old=places.find(p=>norm(p.name)===norm(name)&&norm(p.branch)===norm(branch));
   const p=old?clone(old):{id:id(),name,branch,orders:[]};
   const store=()=>{
    db.places=[p,...places.filter(q=>q.id!==p.id)];
    if(!save())return;
    close();
    if(origin==='review'){draft.restaurant=name;draft.branch=branch;review()}
    else if(origin==='restaurant')restaurants(placeOnly);
    else cookPlaceBook();
    toast('Restaurant saved')
   };
   if($('#cookKeep')?.checked){
    const title=$('#cookOrderName').value.trim();
    if(!title)return toast('Name this order.');
    const match=p.orders.find(o=>norm(o.name)===norm(title));
    p.orders=[{name:title,customizations:draft.customizations||'',items:cookFoods(draft.items)},...p.orders.filter(o=>o!==match)];
    if(match)return ask('Replace saved order?',title+' at '+name+' will use these foods and amounts.','Replace',store)
   }
   store()
  }});
 if(canOrder)$('#cookKeep').onchange=e=>$('#cookOrderName').closest('label').hidden=!e.target.checked
}
function cookSpot(p){
 if(!p)return;
 const inPicker=screen==='restaurant',attach=inPicker&&placeOnly;
 const manage=()=>{close();if(inPicker)restaurants(attach);else cookPlaceBook()};
 const orders=attach?[]:p.orders;
 const actions={
  cookVisit:()=>{
   close();if(!draft){returnTo='saved';date=day();draft=newDraft();editing=null}
   placeOnly=attach;selectPlace(p.name,p.branch)
  },
  cookUnpin:()=>ask('Remove restaurant?',p.name+' and its saved orders will be removed. Logged meals will stay in your diary.','Remove',()=>{
   db.places=db.places.filter(o=>o.id!==p.id);if(save())manage()
  })
 };
 const rows=orders.map((o,i)=>{
  if(!inPicker)actions['fastOrder'+i]=()=>repeatOrder(p,o);
  actions['cookOrder'+i]=()=>{
   close();if(!draft){returnTo='saved';date=day();draft=newDraft();editing=null}
   if(!draft.items.length){draft.name=o.name;draft.customizations=o.customizations||''}
   draft.restaurant=p.name;draft.branch=p.branch;draft.items.push(...cookFoods(o.items));review()
  };
  actions['cookRemoveOrder'+i]=()=>ask('Remove saved order?',o.name+' will be removed from this restaurant.','Remove',()=>{
   p.orders.splice(i,1);if(save())cookSpot(p)
  });
  return `<div class="cookOrder">${row('cookOrder'+i,'',o.name,o.customizations||o.items.length+' item'+(o.items.length===1?'':'s'),nut(sum(o.items),'kcal'))}${!inPicker?icon('fastOrder'+i,'circle-plus','Log '+o.name+' today'):''}${icon('cookRemoveOrder'+i,'trash-2','Remove '+o.name)}</div>`
 }).join('');
 sheet(p.name,`<div class="note">${esc(p.branch||'All locations')}</div>
 ${rows?title('Saved orders')+(inPicker?'':'<p class="note">Tap an order to review or use + to log it for today.</p>')+'<div class="group">'+rows+'</div>':''}
 ${btn('cookVisit',attach?'Use this restaurant':'Find foods here','primary full',attach?'map-pin':'search')}
 ${btn('cookUnpin','Remove restaurant','link full remove','trash-2')}`,actions)
}
function cookAction(a,param){
 const st=cookState;
 switch(a){
 case 'cookBook':return cookBook();
 case 'cookSpots':return cookPlaceBook();
 case 'cookPin':return cookPin();
 case 'cookSpot':return cookSpot((db.places||[]).find(p=>p.id===param));
 case 'cookNew':return cookBegin();
 case 'cookOpen':{const r=(db.recipes||[]).find(x=>x.id===param);if(r)return cookBegin(r);return}
 case 'cookBatch':
  if(draft.unmatched?.length)return toast('Review any unmatched foods first.');
  return cookBegin(null,true);
 case 'cookMode':
  if(param!==st.r.mode){
   st.r.mode=param;st.dirty=true;
   st.r.yield=param==='g'?null:4;st.amount=param==='g'?null:1;
   const y=window.scrollY;cookDraw();window.scrollTo(0,y);
   if(param==='g')$('#cookYield').focus()
  }return;
 case 'cookFraction':
  if(!st.r.yield)return toast('Enter the full batch size first.');
  $('#cookAmount').value=+(st.r.yield*Number(param)).toFixed(6);
  return $('#cookAmount').oninput({target:$('#cookAmount')});
 case 'cookSave':return cookFinish(false);
 case 'cookUse':return cookFinish(true);
 case 'cookForget':return ask('Delete recipe?',st.r.name+' will be removed from Recipes. Your logged meals will stay unchanged.','Delete',()=>{
  db.recipes=(db.recipes||[]).filter(r=>r.id!==st.r.id);if(save())st.back()
 });
 case 'cookFind':return cookAdd();
 case 'cookItem':return cookItem(st.r.items[Number(param)],Number(param));
 case 'cookPick':return cookItem(st.choices[Number(param)]);
 }
}



// Local meal ideas, reusable corrections and duplicate protection.
// Only an explicit Remember action saves a reusable correction.
function validCorrections(x){
 if(x.corrections==null)return true;
 const fields=['name','unit','restaurant','source','measure','code','barcode','matchNote'];
 const nutrients=[...keys,'grams'];
 return Array.isArray(x.corrections)&&x.corrections.length<=1000&&x.corrections.every(f=>
  f&&typeof f.name==='string'&&f.name.trim().length>0&&f.name.length<=400&&
  Number.isFinite(f.kcal)&&f.kcal>=0&&f.kcal<=1000000&&
  ['code','barcode'].every(k=>f[k]==null||/^\d{8,14}$/.test(f[k]))&&
  Object.keys(f).every(k=>k==='carbsExcludeFibre'?typeof f[k]==='boolean':fields.includes(k)?typeof f[k]==='string'&&f[k].length<=400:
   nutrients.includes(k)&&Number.isFinite(f[k])&&f[k]>=0));
}
function learnKey(f,place=''){
 const code=String(f.code||f.barcode||'');
 return code?'code:'+code:JSON.stringify([norm(f.name),norm(f.restaurant||place)]);
}
function learnedFood(f,place=''){
 const name=learnKey(f,place);
 return (db.corrections||[]).find(g=>learnKey(g)===name)
}
function learnedCopy(f,place=''){
 const correction={name:f.name.trim(),source:'My correction',unit:String(f.unit||'1 serving').slice(0,400)};
 const origin=String(f.restaurant||place||'').trim().slice(0,400);
 if(origin)correction.restaurant=origin;
 const code=String(f.code||f.barcode||'');
 if(/^\d{8,14}$/.test(code))correction.code=code;
 if(f.measure==='mL')correction.measure='mL';
 const cofid=/cofid/i.test(f.source||'');
 if(typeof f.carbsExcludeFibre==='boolean')correction.carbsExcludeFibre=f.carbsExcludeFibre;
 else if(cofid||/carbs exclude fibre/i.test(f.matchNote||''))correction.carbsExcludeFibre=true;
 if(cofid&&correction.carbsExcludeFibre)correction.source+=' · UK CoFID';
 if(correction.carbsExcludeFibre)correction.matchNote='Carbs exclude fibre';
 for(const k of [...keys,'grams'])if(num(f[k])!=null)correction[k]=num(f[k]);
 return correction
}
function learnSearch(q,place){
 const words=norm(q).split(/\s+/).filter(Boolean);
 if(!words.length)return [];
 return (db.corrections||[]).filter(f=>(!place||norm(place)===norm(f.restaurant))&&
  words.every(w=>norm([f.name,f.restaurant,f.code].join(' ')).includes(w))).slice(0,15)
  .map(f=>({...f,matchNote:['Saved correction',f.matchNote].filter(Boolean).join(' · ')}))
}
function sameCorrection(f,g){
 return !!g&&[...keys,'grams'].every(k=>num(f[k])===num(g[k]))&&
   (f.measure==='mL')===(g.measure==='mL')&&(!!f.grams||norm(f.unit||'1 serving')===norm(g.unit||'1 serving'))&&
   !!learnedCopy(f).carbsExcludeFibre===!!learnedCopy(g).carbsExcludeFibre;
}
function learnReview(d){
 if(!d.items.length)return '';
 const matches=d.items.map((f,i)=>({f,i,g:learnedFood(f,d.restaurant)})).filter(v=>v.g&&!sameCorrection(v.f,v.g));
 const next=matches[0];
 const offer=next?`<button class="ideaMatch" data-act="learnCompare:${next.i}">${ic('bookmark-check')}
 <span class="grow"><b>Saved correction available</b><small>${esc(next.f.name)} · ${nut(next.g,'kcal')} · ${esc(portion(next.g))}</small></span>${ic('chevron-right')}</button>`:'';
 return offer+btn('learnRemember','Remember a correction','link learnRemember','book-marked')
}
function learnSaved(){
 const items=db.corrections||[];
 if(!items.length)return '';
 return `<section class="learnShelf">${title('My corrections','<span class="badge">'+nice(items.length,0)+'</span>')}
 <small>These stay on this phone until you remove them.</small>
 <div class="group">${items.map((f,i)=>row('learnOpen:'+i,'book-check',f.name,[f.restaurant,portion(f)].filter(Boolean).join(' · '),nut(f,'kcal'))).join('')}</div></section>`
}
function learnSummary(f,label){
 return `<div class="box learnSummary"><span class="kicker">${esc(label)}</span>
 <div class="between"><strong>${esc(portion(f))}</strong><b>${nut(f,'kcal')}</b></div>
 <small>${nut(f,'protein')} protein · ${nut(f,'carbs')} carbs · ${nut(f,'fat')} fat</small></div>`
}
function learnRemember(){
 if(!draft?.items.length)return;
 sheet('Remember a correction',`<p class="note">Choose a food to keep its portion and nutrition for next time. You can remove it in Saved. Your photo and meal date stay out of this list.</p>
 <div class="group">${draft.items.map((f,i)=>{
  const saved=learnedFood(f,draft.restaurant);
  return row('learnKeep:'+i,'',f.name,portion(f)+' · '+nut(f,'kcal'),saved?(sameCorrection(f,saved)?'Saved':'Update'):'Remember')
 }).join('')}</div>`)
}
function learnKeep(i){
 const f=draft?.items[i];if(!f)return;
 const next=learnedCopy(f,draft.restaurant),old=learnedFood(f,draft.restaurant);
 if(!next.name)return toast('Name this food before saving a correction.');
 if(sameCorrection(next,old)){close();return toast('This portion is already in Saved.')}
 if(!old&&(db.corrections||[]).length>=1000)return toast('Remove an old correction before adding another.');
 const warning=PasteMeal.flag(next);
 sheet(old?'Update correction?':'Keep this correction?',`<h3>${esc(next.name)}</h3>
 <p class="note">${next.restaurant?esc(next.restaurant)+' · ':''}${next.code?'Match by barcode':'Match by food name and restaurant'}</p>
 ${old?learnSummary(old,'Previously saved'):''}${learnSummary(next,'Your values')}
 ${warning?'<p class="warn">'+esc(warning)+'</p>':''}
 <p class="note">You’ll choose whether to use these values each time. Existing entries stay the same.</p>
 ${btn('learnConfirmKeep',old?'Update correction':'Save correction','primary full','check')}`,
 {learnConfirmKeep:()=>{
  db.corrections=[next,...(db.corrections||[]).filter(g=>learnKey(g)!==learnKey(next))];
  if(save()){review();toast('Correction added to Saved.')}
 }})
}
function learnCompare(i){
 const f=draft?.items[i];if(!f)return;
 const g=learnedFood(f,draft.restaurant);
 if(!g)return review();
 const factor=f.grams&&g.grams&&f.grams!==g.grams&&
  (f.measure==='mL')===(g.measure==='mL')?f.grams/g.grams:0;
 const scaled=factor>0&&factor<1000&&g.kcal*factor<=1000000?scale(g,factor):null;
 const use=food=>{draft.items[i]=clone(food);review();toast('Correction applied to this meal.')};
 sheet('Compare values',`<h3>${esc(f.name)}</h3><p class="note">Choose the serving you ate.</p>
 ${learnSummary(f,'Current entry')+learnSummary(g,'Saved correction')}
 ${scaled?btn('learnScaled','Use '+esc(portion(scaled))+' · '+nut(scaled,'kcal'),'primary full','scale'):''}
 ${btn('learnUse','Use saved serving',scaled?'soft full':'primary full','check')}
 ${btn('close','Keep current entry','link full')}`,{learnUse:()=>use(g),learnScaled:()=>scaled&&use(scaled)})
}
function learnOpen(i){
 const f=db.corrections?.[i];if(!f)return;
 sheet('Saved correction',`<h3>${esc(f.name)}</h3><p class="note">${esc(f.restaurant||f.code||'Saved on this phone')}</p>
 ${learnSummary(f,'Saved serving')}${btn('learnLog','Review for today','primary full','plus')}
 ${btn('learnForget','Remove correction','link remove full','trash-2')}`,
 {learnLog:()=>past({name:f.name,restaurant:f.restaurant||'',items:[f]},false),
  learnForget:()=>ask('Remove correction?','Existing meals and favourites will keep their values.','Remove',()=>{
   db.corrections=(db.corrections||[]).filter(g=>learnKey(g)!==learnKey(f));
   if(save()){saved();toast('Correction removed.')}
  })})
}
// Detection uses foods and portions, regardless of the meal title or item order.
// A deliberate second helping can always be logged, including via Recent foods.
function learnDuplicate(item,exclude,proceed){
 const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
 const signature=m=>JSON.stringify(m.items.map(f=>learnKey(f,m.restaurant)).sort());
 const sig=signature(item),s=sum(item.items);
 const match=db.meals.slice().reverse().find(m=>{
  if(m.id===exclude||m.date!==item.date)return false;
  const sameTitle=norm(m.name)===norm(item.name);
  if(m.thumb&&m.thumb===item.thumb&&sameTitle)return true;
  if(Math.abs(minutes(m.time)-minutes(item.time))>30)return false;
  if(signature(m)!==sig)return sameTitle&&m.time===item.time&&norm(m.restaurant)===norm(item.restaurant);
  const prev=sum(m.items);
  return Math.abs(prev.kcal-s.kcal)<=Math.max(3,.04*s.kcal)
 });
 if(!match)return false;
 const before=sum(match.items);
 ask('Possible duplicate',match.name+' ('+nut(before,'kcal')+') was logged at '+showTime(match.time)+' on '+datestr(match.date)+'. Add this serving as well?','Log anyway',proceed);
 return true
}

// Rank ordinary portions against the user's chosen goals. An incomplete
// protein total stays unknown. No missing nutrient is silently treated as zero.
function learnBudget(){
 const dateOf=draft?.date||day();
 const logged=list(dateOf).filter(m=>m.id!==editing).flatMap(m=>m.items);
 const values=sum(logged.concat(draft?.items||[]));
 const energy=Math.max(0,db.goals.kcal-values.kcal);
 const protein=values.protein==null||values.partial?.protein?null:Math.max(0,db.goals.protein-values.protein);
 return {energy,protein,dateOf}
}
function learnTile(){
 const {energy,protein}=learnBudget();
 const sub=energy>0?[nice(energy,0)+' kcal',protein>0?nice(protein)+' g protein':''].filter(Boolean).join(' · ')+' left':'Explore portions and favourites';
 return `<button data-act="learnIdeas" class="ideaLaunch">
 <span class="ideaGlow">${ic('sparkles')}</span><span class="grow"><b>Meal ideas</b><small>${esc(sub)}</small></span>${ic('arrow-up-right')}</button>`
}
function ideaFoods(budget,mode,all=false){
 const options=[],seen=new Set();
 const push=(m,source,bonus)=>{
  if(!m.items.length||m.items.some(f=>PasteMeal.flag(f)))return;
  const s=sum(m.items);if(!(s.kcal>0))return;
  const key=JSON.stringify([norm(m.restaurant),m.items.map(f=>learnKey(f,m.restaurant)).sort(),Math.round(s.kcal)]);
  if(seen.has(key))return;
  const known=s.protein!=null&&!s.partial?.protein;
  const energy=budget.energy,protein=budget.protein;
  if(mode==='fit'&&s.kcal>energy)return;
  if(mode==='protein'&&(!known||!s.protein))return;
  seen.add(key);
  const target=Math.min(energy,600);
  const match=1-Math.abs(s.kcal-target)/Math.max(target,1);
  const contribution=protein>0&&known?Math.min(1,s.protein/protein):0;
  const density=known?s.protein/s.kcal:0;
  const score=mode==='protein'?density*100+s.protein*.03:
   bonus+Math.max(0,match)*.55+contribution*.65+(known ? .1 : 0);
  options.push({m,source,score,s,known})
 };
 for(const m of db.saved.slice(0,200))push(m,'Favourite',.84);
 for(const f of (db.corrections||[]).slice(0,100))push({name:f.name,restaurant:f.restaurant,items:[f]},'Correction',.76);
 const recent=db.meals.filter(m=>inHistory(m.date)).slice().reverse().sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time))
  .concat(db.recent.filter(m=>m.expires>day())).slice(0,160);
 for(const m of recent){
  push(m,'Recent',.55);
  if(m.items.length>1)for(const f of m.items)push({name:f.name,restaurant:f.restaurant||m.restaurant,items:[f]},'Recent',.45)
 }
 for(const f of db.custom.slice(0,120))push({name:f.name,restaurant:f.restaurant,items:[f]},'My food',.34);
 if(mode!=='mine'){
  const choices=[
   ['Yogurt & oats','Greek yogurt','oats','banana'],
   ['Chicken & rice bowl','chicken breast','rice','broccoli'],
   ['Tofu & lentils','tofu','lentils','spinach'],
   ['Salmon & greens','salmon','broccoli'],
   ['Hummus & pita','pita','hummus'],
   ['Tuna sandwich','tuna','2 slices of bread','spinach'],
   ['Peanut butter toast','peanut butter','bread'],
   ['Lentils & rice','lentils','rice'],
   ['Eggs on toast','2 eggs','bread'],
   ...['Greek yogurt','chicken breast','egg','tofu','lentils','banana','broccoli','tuna','edamame','salmon','cottage cheese','almonds','chickpeas','apple','hummus'].map(s=>['',s])
  ];
  for(const [name,...foods] of choices){
   const items=foods.map(s=>Foods.resolve(s));
   if(items.every(Boolean))push({name:name||items[0].name,items},'Food library',.02)
  }
 }
 return options.sort((a,b)=>b.score-a.score).slice(0,all?300:mode==='mine'?16:8)
}
function learnIdeas(mode='fit',origin=screen){
 const budget=learnBudget(),{energy,protein,dateOf}=budget;
 const choices=ideaFoods(budget,mode);
 const backTo=()=>origin==='log'?openLog():origin==='review'?review():origin==='saved'?saved():home();
 const indicator=(key,amount,total,sub)=>`<div><span>${key}</span><strong>${amount==null?'—':nice(amount,key==='Energy'?0:1)} <small>${sub}</small></strong><div class="meter"><i style="width:${amount==null?0:Math.max(0,100-amount/total*100)}%"></i></div></div>`;
 const buttons=[['fit','Fits today'],['mine','My foods'],['protein','Protein rich']];
 if(dateOf!==day())buttons[0][1]='Fits this day';
 const cards=choices.map(({m,source,s,known},i)=>{
  const iconName=({'Favourite':'bookmark','Correction':'book-check','Recent':'history','Food library':'utensils','My food':'chef-hat'})[source];
  const detail=m.items.length===1?portion(m.items[0]):m.items.map(f=>f.name).join(' + ');
  return `<button class="ideaOption" data-idea="${i}" aria-label="Review ${esc(m.name)}">
  <span class="ideaLine"><span class="ideaSource">${ic(iconName)}${source}</span><span class="ideaEnergy">${nut(s,'kcal')}</span></span>
  <span class="ideaLine"><span class="grow"><b>${esc(m.name)}</b><small>${esc([m.restaurant,detail].filter(Boolean).join(' · '))}</small></span><span class="ideaArrow">${ic('arrow-right')}</span></span>
  <span class="ideaLine ideaFacts"><span>${nut(s,'protein')} protein</span><span>${nut(s,'carbs')} carbs</span><span>${nut(s,'fat')} fat</span></span>
  </button>`
 }).join('');
 const emptyText=mode==='mine'?'Save a favourite or log a food and it will appear here.':energy<=0?'You’ve reached your calorie goal. You can still review your foods and adjust any portion.':'No full portion fits. Try My foods to adjust a portion.';
 mount('learnIdeas',header('Meal ideas')+`
 <section class="ideaBudget"><div class="ideaLine"><span class="kicker">Remaining · ${dateOf===day()?'Today':esc(datestr(dateOf))}</span>${ic('sparkles')}</div>
 <div class="cols">${indicator('Energy',energy,db.goals.kcal,'kcal')}${indicator('Protein',protein,db.goals.protein,'g')}</div>
 ${protein==null?'<small>Protein is missing for some foods. Matching uses calories.</small>':''}
 ${draft?.items.length?'<small>Includes the foods in your draft.</small>':''}</section>
 <div class="ideaTabs">${buttons.map(([id,t])=>`<button data-idea-mode="${id}" aria-pressed="${id===mode}">${t}</button>`).join('')}</div>
 <p class="note">${mode==='fit'?'These portions fit your remaining calories. Favourites and recent meals get priority.':mode==='mine'?'Your favourites, recent foods and corrections, in their saved portions.':'Ranked by protein per calorie. Check portions against your remaining calories.'}</p>
 ${cards||`<div class="box empty">${ic('salad')}<p class="note">${emptyText}</p></div>`}
 <small>Based on your logged foods and goals. Review ingredients and portions before saving.</small>`,null,backTo);
 for(const el of page.querySelectorAll('[data-idea-mode]'))el.onclick=()=>learnIdeas(el.dataset.ideaMode,origin);
 for(const el of page.querySelectorAll('[data-idea]'))el.onclick=()=>{
  if(day()!==lastDay){refresh();return learnIdeas(mode,origin)}
  const entry=choices[+el.dataset.idea].m;
  if(!draft)return past(recipe(entry),false);
  if(!draft.items.length&&!draft.name)draft.name=entry.name;
  if(!draft.restaurant&&entry.restaurant)draft.restaurant=entry.restaurant;
  draft.items.push(...clone(entry.items));review()
 }
}
function learnAction(a,param){
 switch(a){
 case 'learnIdeas':return learnIdeas();
 case 'learnRemember':return learnRemember();
 case 'learnKeep':return learnKeep(+param);
 case 'learnCompare':return learnCompare(+param);
 case 'learnOpen':return learnOpen(+param);
 }
}


// Voice and shares both create editable drafts. Only the normal save flow
// writes meals or publishes widget summaries.
let voiceSeq=0,voiceToken=0;
function endVoice(){
 if(!voiceToken)return;
 const token=voiceToken;voiceToken=0;
 try{A.cancelVoice(token)}catch{}
}
function voiceScreen(){
 const origin=screen;
 initDraft();
 let supported=false;try{supported=!!A.voiceAvailable?.()}catch{}
 const backTo=()=>{endVoice();if(origin==='home')goReturn();else if(origin==='log')openLog();else backToDraft()};
 mount('voice',header('Voice log')+`<section class="recordCard">
  <span class="recBadge">${ic('shield-check')} On this phone</span>
  <div class="voiceBars">${[8,18,34,20,42,65,34,54,31,72,90,52,34,58,43,26,53,28,16,24,10].map((h,i)=>`<i style="height:${h}%;animation-delay:-${i*.21}s"></i>`).join('')}</div>
  <button class="voiceTap" data-act="speak" ${supported?'':'disabled'}>${ic('mic')}<span>${supported?'Start speaking':'Voice unavailable'}</span></button>
  <p id="voiceStatus" role="status">${supported?'Say the amount and each food. Pause when finished.':'On-device speech recognition is unavailable. Enter your meal below.'}</p>
 </section>
 <div class="between"><h2>Describe a meal</h2>${btn('voiceDemo','Try example','link')}</div>
 <textarea id="spoken" rows="4" maxlength="1200" placeholder="Two eggs, a slice of toast and one banana" aria-label="Meal description"></textarea>
 <p class="note">Adjust the text as needed. Separate foods with commas or “and”. Check portions before you save.</p>
 ${btn('voiceReview','Review foods','primary full','list-checks')}
 <p class="note">Audio is processed by the on-device speech recognizer. FoodRings does not save recordings.</p>`,null,backTo);
 $('#spoken').oninput=()=>{$('[data-act="voiceReview"]').disabled=!$('#spoken').value.trim()};
 $('#spoken').oninput()
}
function voiceState(label,msg,locked=false){
 if(screen!=='voice')return;
 const b=$('[data-act="speak"]');
 $('#voiceStatus').textContent=msg;
 b.querySelector('span').textContent=label;b.disabled=locked;
 $('.recordCard').classList.toggle('speaking',!!voiceToken);
 $('#spoken').readOnly=!!voiceToken;
 $('[data-act="voiceDemo"]').disabled=!!voiceToken;
 $('[data-act="voiceReview"]').disabled=!!voiceToken||!$('#spoken').value.trim()
}
function speak(){
 if(voiceToken){
  voiceState('Finishing…','Reading your words on this phone.',true);
  try{A.stopVoice(voiceToken)}catch{endVoice();voiceState('Try again','You can also type the meal.')}
  return
 }
 voiceToken=++voiceSeq;voiceState('Starting…','Waiting for the microphone.',true);
 try{A.startVoice(voiceToken)}catch{endVoice();voiceState('Try again','You can also type the meal.')}
}
function voiceEvent(r){
 if(screen!=='voice'||!voiceToken||r.token!==voiceToken)return;
 if(r.stage==='listening')return voiceState('Finish','Listening…');
 if(r.stage==='processing')return voiceState('Finishing…','Reading your words on this phone.',true);
 if(r.stage==='result'||r.stage==='error'){
  voiceToken=0;
  if(r.stage==='result'&&r.text)$('#spoken').value=r.text.slice(0,1200);
  voiceState('Speak again',r.stage==='error'?r.message||'Could not hear that. Type or try again.':'Check the words below before continuing.')
 }
}
function voiceReview(){
 const input=$('#spoken');if(voiceToken||!input?.value.trim())return;
 const numbers={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
 const t=input.value.trim().toLowerCase().replace(/^(?:for (?:breakfast|lunch|dinner)[:, ]+)?(?:i (?:had|ate|drank|just ate|just had)|i've had|log|add)\s+/,'')
  .replace(/\b(?:half (?:of )?a |half (?:of )?an |half )/g,'0.5 ')
  .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g,x=>numbers[x])
  .replace(/(\d+) and a half\b/g,'$1.5').replace(/\b(?:a|an)\s+/g,'1 ')
  .replace(/\s+(?:plus|along with)\s+/g,', ').replace(/([a-z])\s+(?=\d+(?:\.\d+)?\s+)/g,'$1, ')
  .replace(/\s*(?:,|;|\. |\n)+\s*(?:and\s+)?/g,', ').replace(/[.!?]+$/,'');
 const {foods,missing}=Foods.split(t);
 if(foods.length+missing.length>20)return toast('Describe up to 20 foods at once.');
 for(const value of missing){
  const extraFood=db.custom.find(f=>norm(f.name)===norm(value))||world.resolve(value);
  if(extraFood)foods.push(clone(extraFood));
  else (draft.unmatched??=[]).push({name:value.slice(0,90),recognized:false,handled:true})
 }
 draft.items.push(...foods);
 if(!draft.items.length&&draft.unmatched?.length)return findMissing(0);
 if(!draft.items.length)return toast('Enter at least one food.');
 draft.warning='Check the food matches and serving sizes before saving.';
 review()
}
function takeShare(){
 const incoming=parse(A.consumeShare()||'{}');
 if(!screen)home();
 if(!['text','image'].includes(incoming.kind)){A.discardShare();return toast(incoming.message||'Share a screenshot or nutrition text.')}
 const receive=()=>{
  readFields();
  if(!draft||screen==='home'||screen==='saved'||screen==='history'||screen==='settings'){draft=null;editing=null;date=day();home()}
  if((screen==='pasteReview'||screen==='screenshot')&&pasteState){releaseImage();pasteState.src='';pasteEditor()}
  else if(screen!=='paste'){releaseImage();startPaste(incoming.kind==='text'?'external':'add')}
  if(incoming.kind==='image')return chooseImage(false,true);
  releaseImage();pasteState.src=String(incoming.text||'');pasteEditor();readPaste(false)
 };
 if(['paste','pasteReview','screenshot','voice'].includes(screen)||screen.startsWith('cook')||!layer.hidden){
  return sheet('Open shared nutrition?',`<p class="note">This will close the current editor. Unsaved edits to this screen will be lost.</p><div class="pair">${btn('dropShare','Cancel','soft')+btn('takeShareNow','Open','primary')}</div>`,{dropShare:()=>{A.discardShare();close()},takeShareNow:()=>{close();receive()}})
 }
 return receive()
}
function validLogExtras(x,realDate){
 return (x.drinks===undefined||Array.isArray(x.drinks)&&x.drinks.every(w=>w&&typeof w.id==='string'&&/^[a-z0-9]+$/.test(w.id)&&realDate(w.date)&&typeof w.time==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(w.time)&&Number.isInteger(w.ml)&&w.ml>=1&&w.ml<=10000))&&
 (x.completeDays===undefined||Array.isArray(x.completeDays)&&x.completeDays.every(realDate))&&
 (x.drinkGoal===undefined||Number.isInteger(x.drinkGoal)&&x.drinkGoal>0&&x.drinkGoal<=100000)
}

// Meal check-ins are device-specific. Nothing in the backup can enable them.
function reminderSettings(){
 const labels=['Breakfast','Lunch','Dinner'],glyphs=['sunrise','sun','moon-star'];
 let state={};
 try{state=parse(A.reminders())||{}}catch{}
 const slots=['09:30','14:00','20:00'].map((defaultTime,i)=>{
  const slot=state.slots?.[i];
  return {time:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(slot?.time)?slot.time:defaultTime,on:slot?.on===true}
 });
 const hours=[2,3,4].includes(state.hours)?state.hours:4;
 mount('reminderSettings',header('Meal reminders')+`
 <div class="remIntro"><span>${ic('bell-ring')}</span><div><b>Only when you miss a log</b><small>A meal logged in the time shown cancels that reminder. Alerts stay on this phone.</small></div></div>
 <div class="remSlots">${slots.map((slot,i)=>`<div class="remSlot">
   <label class="remSwitch"><span class="remSigil">${ic(glyphs[i])}</span>
   <b>${labels[i]}</b><input type="checkbox" role="switch" id="remOn${i}" ${slot.on?'checked':''}></label>
   <div class="remTime"><label for="remAt${i}"><span>Remind me at</span><small id="remWindow${i}"></small></label><input id="remAt${i}" aria-label="${labels[i]} reminder time" type="time" required value="${slot.time}"></div>
 </div>`).join('')}</div>
 <div class="remLength"><label for="remHours">Check the previous</label><select id="remHours">${[2,3,4].map(h=>`<option value="${h}" ${hours===h?'selected':''}>${h} hours</option>`).join('')}</select></div>
 <div id="remBlocked" hidden></div>
 <p class="note">Each check starts no earlier than midnight. Android can delay alerts to save battery. A meal logged during a delay also counts.</p>
 ${btn('remindSave','Save reminders','primary full','check')}`,null,settings);
 for(let i=0;i<3;i++){
  $('#remOn'+i).onchange=refreshReminderStatus;
  $('#remAt'+i).oninput=refreshReminderStatus;
 }
 $('#remHours').onchange=refreshReminderStatus;
 refreshReminderStatus()
}
function refreshReminderStatus(){
 const issue=$('#remBlocked');if(!issue||screen!=='reminderSettings')return;
 const hours=Number($('#remHours').value);let enabled=false;
 for(let i=0;i<3;i++){
  const control=$('#remOn'+i),at=$('#remAt'+i);
  enabled=enabled||control.checked;
  control.closest('.remSlot').classList.toggle('remActive',control.checked);
  const [h,m]=at.value.split(':').map(Number),start=Math.max(0,(h-hours)*60+m);
  $('#remWindow'+i).textContent=at.value?'Checks from '+showTime(pad(Math.floor(start/60))+':'+pad(start%60)):'Choose a time';
 }
 let ok=false;try{ok=A.reminderAlerts()}catch{}
 issue.hidden=!enabled||ok;
 if(!issue.hidden)issue.innerHTML='<p>Notifications are off. Allow meal reminders to receive alerts.</p>'+btn('remindPermission','Allow notifications','link')
}
function reminderAction(a){
 if(a==='remindOpen')return reminderSettings();
 if(screen!=='reminderSettings')return;
 if(a==='remindPermission'){
  try{A.reminderPermission()}catch{toast('Open FoodRings notification settings on your phone.')}
  return
 }
 if(a!=='remindSave')return;
 const slots=[];
 for(let i=0;i<3;i++){
  const at=$('#remAt'+i);
  if(!at.value||!at.validity.valid){at.focus();return toast('Choose a time for each meal.')}
  slots.push({on:$('#remOn'+i).checked,time:at.value.slice(0,5)})
 }
 const active=slots.some(s=>s.on);
 const picked=slots.filter(s=>s.on).map(s=>s.time);
 if(picked.length!==new Set(picked).size)return toast('Choose a different time for each active reminder.');
 let saved=false,allowed=false;
 try{
  saved=A.saveReminders(JSON.stringify({hours:Number($('#remHours').value),slots}));
  if(saved&&active)allowed=A.reminderAlerts()
 }catch{}
 if(!saved)return toast('Could not schedule reminders. Please try again.');
 if(active&&!allowed){refreshReminderStatus();return toast('Schedule saved. Allow notifications for alerts.')}
 settings();toast(active?'Meal reminders saved':'Meal reminders are off')
}

function go(a,param){
 readFields();
 if(Object.prototype.hasOwnProperty.call(extra,a)&&typeof extra[a]==='function')return extra[a](param);
 if(a.startsWith('ask'))return askAction(a,param);
 if(/^pr[A-Z]/.test(a))return privacyAction(a);
 if(a==='undoOrder'&&justAdded){db.meals=db.meals.filter(m=>m.id!==justAdded);if(save()){home();toast('Order removed.')}return}
 if(a.startsWith('remind'))return reminderAction(a,param);
 if(a.startsWith('cook'))return cookAction(a,param);
 if(a.startsWith('report'))return reportAction(a,param);
 if(a.startsWith('learn'))return learnAction(a,param);
 switch(a){
 case 'water':return waterPanel(param||date);
 case 'waterQuick':return recordDrink(param||date,250);
 case 'voice':return voiceScreen();
 case 'speak':return speak();
 case 'voiceDemo':$('#spoken').value='Two eggs, a slice of toast and one banana';return $('#spoken').oninput();
 case 'voiceReview':return voiceReview();
 case 'close':return close();
 case 'back':return back();
 case 'home':editing=null;draft=null;return home();
 case 'history':date=day();draft=null;return history();
 case 'saved':case 'showRecent':individual=false;return saved();
 case 'jumpFav':return $('#favourites').scrollIntoView();
 case 'pickRecent':individual=false;return pickRecent();
 case 'recent':case 'repeat':return useRecent(+param,a==='repeat');
 case 'byFood':case 'byMeal':individual=a==='byFood';return renderRecents();
 case 'undoRepeat':return undoRepeat();
 case 'retention':return retentionInfo();
 case 'refreshWidgets':return refreshMyWidgets();
 case 'alertSettings':return A.manageAlerts();
 case 'browser':return openWeb();
 case 'world':case 'canada':return changeRegion(a==='world');
 case 'searchPlaces':return startLookup($('#goWeb').dataset.global==='1'?'worldPlace':'place');
 case 'searchProducts':return startLookup('food');
 case 'place':{const v=webRows[+param];if(v)selectPlace(v.name,v.location);return}
 case 'product':return chooseResult(webRows[+param]);
 case 'altName':return chooseAlternative(+param);
 case 'findMissing':return findMissing(+param);
 case 'later':if(draft?.holdShot)goReturn();return;
 case 'attachPlace':return restaurants(true);
 case 'settings':return settings();
 case 'todayhist':date=day();return history();
 case 'prev':if(date>firstDay())date=shift(date,-1);return history();
 case 'next':date=date<day()?shift(date,1):date;return history();
 case 'hist':date=param;return history();
 case 'designer':return designer();
 case 'about':return about();
 case 'licenses':return sheet('Credits and licences','<pre>'+esc(A.notices())+'</pre>');
 case 'goals':return editGoals();
 case 'status':{
  const s=parse(A.status());const ago=n=>n?new Date(n).toLocaleString():'Ready';
  return sheet('Service status',`<h3>FreeAPI Vision</h3><p class="note">${db.pref.online?esc(ago(s.retryAt)):'Disabled'}</p><h3>Food-101 backup</h3><p class="note">${db.pref.backup?esc(ago(s.backupRetryAt)):'Disabled'}</p><h3>Last online attempt</h3><p class="note">${esc(s.last)}</p><p class="note">A time indicates when the next photo can try that service. Your phone can also suggest a food offline.</p>`)
 }
 case 'privacy':if($('#hint'))photoHint=$('#hint').value;return privacy();
 case 'export':if(save())A.exportData();return;
 case 'transfer':return A.importDiary();
 case 'hideTransfer':db.dismissTransfer=true;if(save())home();return;
 case 'import':return A.importData();
 case 'screenshot':return screen==='paste'?chooseImage():startPaste('add',true);
 case 'readScreenshot':return readImage();
 case 'recrop':return cropImage();
 case 'cancelShot':return pasteState?.shot?.cancel();
 case 'paste':return startPaste();
 case 'pasteReplace':return startPaste('one');
 case 'pasteMeal':return startPaste('meal');
 case 'parsePaste':return readPaste();
 case 'clipboard':return readPaste(true);
 case 'editPaste':return pasteEditor();
 case 'clearPaste':case 'examplePaste':{
  if(pasteState?.shot){releaseImage();pasteState.src='';pasteEditor()}
  const input=$('#pasteText');input.value=a==='clearPaste'?'':pasteExample;input.oninput();
  if(!input.value)input.focus();return
 }
 case 'applyPaste':return applyPaste();
 case 'log':return openLog();
 case 'quickcam':return scan('meal','camera');
 case 'quickgal':return scan('meal','gallery');
 case 'photo':return scan('meal');
 case 'label':case 'receipt':case 'barcode':return scan(a);
 case 'camera':case 'gallery':return capture(a);
 case 'progress':return progress();
 case 'retry':{
   if(db.pref.online&&!blockedNet()&&typeof A.reviewRetry==='function')return A.reviewRetry(!!db.pref.backup,photoHint);
   if(A.retry(!!db.pref.online,!!db.pref.backup,photoHint)){
     if(draft?.holdShot){delete draft.holdShot;delete draft.unmatched}
     curr=null;done='';poll(true)
   }else toast('A scan is still running. Please try again shortly.');
   return
 }
 case 'lookup':return lookup($('#digits').value);
 case 'discard':return discard();
 case 'scanlabel':scanCode=curr?.code||scanCode;clearScan();return scan('label');
 case 'editlabel':return manual({...curr.items[0],source:'Nutrition label',name:''},-1,true,'Check the serving and nutrition values.');
 case 'scanmanual':scanCode=curr?.code||scanCode;clearScan();openLog();return manual();
 case 'scansearch':case 'guess':{
   const q=a==='guess'?parsed[+param]:'';if(curr?.thumb)draft.thumb=curr.thumb;scanCode='';clearScan();return search(q,'',false)
 }
 case 'addlines':{
  let picked=Array.from(document.querySelectorAll('[data-line]:checked'),el=>curr.lines[el.dataset.line]);
  if(!picked.length)return toast('Select at least one receipt line.');
  let missing=[];for(let line of picked){let food=Foods.resolve(line); if(food)draft.items.push(food);else missing.push(line)}
  clearScan();draft.warning='Check receipt portions.'+(missing.length?' Unmatched items to add manually: '+missing.join(', '):'');
  if(!draft.items.length){search(missing[0],'',false);toast('No exact matches. Search by food name.');return}
  return review();
 }
 case 'restaurant':return restaurants();
 case 'restuse':case 'rest':return selectPlace(a==='restuse'?$('#rest').value.trim():found[+param]);
 case 'search':return search();
 case 'norest':return search($('#query')?.value||'','',true);
 case 'manual':return manual({name:screen==='search'?$('#query').value.trim():''});
 case 'replace':return search(draft.items[portionIndex]?.name||'','',false,portionIndex);
 case 'choose':return chooseResult(found[+param]);
 case 'custom':initDraft();return choose(db.custom[+param]);
 case 'parsed':draft.items.push(...parsed);return review();
 case 'mult':$('#times').value=param;return $('#times').oninput();
 case 'correct':if(selected)return manual(selected,portionIndex,false);return;
 case 'include':{
   if(!selected)return toast('Enter a positive serving size.');
   if(selected.restaurant){
     if(brand(selected.restaurant)!==brand(draft.restaurant))delete draft.branch;
     if(!draft.branch)draft.restaurant=selected.restaurant;
   }
   if(portionIndex>=0)draft.items[portionIndex]=selected;else draft.items.push(selected);
   if(curr?.kind==='label')clearScan();matchedGap();scanCode='';
   return review()
 }
 case 'drop':draft.items.splice(portionIndex,1);return backToDraft();
 case 'review':return review();
 case 'edit':return choose(draft.items[+param],+param);
 case 'bookmark':return favourite();
 case 'commit':return commit();
 case 'abandon':return abandon();
 case 'copy':editing=null;draft={...recipe(draft),date:day(),time:time(),id:id()};return review();
 case 'delete':return ask('Delete meal?',mealName()+' will be removed from your diary.','Delete',()=>{db.meals=db.meals.filter(x=>x.id!==editing);if(save())goReturn()});
 case 'nutrients':return screen==='review'?details(sum(draft.items),draft.items):details(summ(date),date);
 case 'meal':case 'fav':{let m=(a==='fav'?db.saved:db.meals).find(x=>x.id===param);if(m)return past(m,a==='meal');return}
 }
}

function blockedNet(){try{return !!A.offline?.()}catch{return true}}
// Calculate diary and Canadian menu questions directly from the local records.
function localAnswer(question){
 const q=norm(question).replace(/(\d),(\d{3})\b/g,'$1$2').replace(/[’]/g,"'");
 const d=/\byesterday\b/.test(q)?shift(day(),-1):day(),when=d===day()?'today':'yesterday';
 const meals=list(d),summary=summ(d);
 const say=t=>{askRemember('assistant',t);return true};
 const sourceMenu=()=>menuItems.concat(Foods.restaurants().flatMap(n=>Foods.search('',100,n)));
 const chain=menuNames.find(n=>brand(q).includes(brand(n)));
 const metric=/sodium|salt/.test(q)?'sodium':/protein/.test(q)?'protein':/carb/.test(q)?'carbs':/fibre|fiber/.test(q)?'fibre':/sugar/.test(q)?'sugar':/\bfats?\b/.test(q)?'fat':'kcal';
 function present(titleText,desc,arr,edit=false){
  const actions={},display=arr.slice(0,10);
  const lines=display.map((m,i)=>{
   const s=sum(m.items),id='pickIdea'+i;
   actions[id]=()=>{
    close();
    if(edit)return past(m,true);
    if(draft?.items?.length){
     draft.items.push(...cookFoods(m.items));
     if(!draft.restaurant&&m.restaurant)draft.restaurant=m.restaurant;
     return review()
    }
    past(m,false);
   };
   const sub=[m.restaurant,edit||m.date?showTime(m.time):m.items.length===1?portion(m.items[0]):'',info[metric==='kcal'?'protein':metric]+' '+nut(s,metric==='kcal'?'protein':metric)].filter(Boolean).join(' · ');
   return row(id,edit?'chart-column':m.restaurant?'store':'utensils',m.name,sub,nut(s,'kcal'));
  }).join('');
  say(desc+' '+display.slice(0,4).map(m=>m.name+' ('+nut(sum(m.items),'kcal')+(metric==='kcal'?'':', '+nut(sum(m.items),metric)+' '+info[metric].toLowerCase())+')').join(', '));
  sheet(titleText,'<p class="note">'+esc(desc)+'</p><div class="group">'+lines+'</div><p class="note">'+(edit?'Select a meal to check its original entry.':'Select a meal to review before adding it.')+'</p>',actions);
  return true
 }
 if(/\b(most|highest|largest|biggest|contributed|top)\b/.test(q)&&/\b(meals?|today|yesterday|sodium|logged|ate|eaten)\b/.test(q)&&!/\brestaurant\b/.test(q)){
  if(!meals.length)return say('No meals are logged for '+when+'.');
  const scores=meals.map(m=>({m,s:sum(m.items)})),sorted=scores.filter(x=>x.s[metric]!=null).sort((a,b)=>b.s[metric]-a.s[metric]);
  if(!sorted.length)return say('None of the meals from '+when+' have a recorded '+info[metric].toLowerCase()+' amount.');
  const missing=scores.some(x=>x.s[metric]==null||x.s.partial?.[metric]);
  return present(info[metric]+' by meal','Highest recorded '+info[metric].toLowerCase()+' '+when+' first.'+(missing?' Some values are missing, so the order could change.':''),sorted.map(x=>x.m),true)
 }
 if(/\b(yesterday|today)\b/.test(q)&&/\b(repeat|what did i (eat|have)|ate|yesterday.s meals|logged meals|yesterday again)\b/.test(q)&&!/\b(total|how (many|much))\b/.test(q)){
  if(!meals.length)return say('No meals are logged for '+when+'.');
  return present('Repeat a meal','You logged '+nut(summary,'kcal')+' '+when+'. Pick a meal to use again.',meals)
 }
 const menuQuery=!!chain||/\b(restaurants?|takeout|fast food|menus?)\b/.test(q);
 const cals=q.match(/(\d+(?:\.\d+)?)\s*(?:kcal|calories?|cals?)\b/);
 const grams=q.match(/(\d+(?:\.\d+)?)\s*(?:g|grams?)\s*(?:of\s+)?protein\b/);
 const wantsIdeas=/\b(eat|meal ideas?|suggest|recommend|options?|ideas?|have for|snacks?|fits?|high[- ]protein)\b/.test(q)||!!cals&&/\b(with|below|under|left|remaining)\b/.test(q);
 if(!menuQuery&&!wantsIdeas&&/\b(left|remaining|remain|how many more|how much more|still need)\b/.test(q)){
  if(summary[metric]==null||summary.partial?.[metric])return say('Some '+info[metric].toLowerCase()+' values are missing. Check All nutrients before using the remaining amount.');
  const delta=db.goals[metric]-summary[metric];
  return say(info[metric]+' '+when+' · '+nut(summary,metric)+' logged. '+nice(Math.abs(delta))+' '+unit(metric)+(delta<0?' above your target.':' left in your target.'))
 }
 if(!menuQuery&&/\b(how (many|much)|total|did i have)\b/.test(q)&&/\b(today|yesterday|so far)\b/.test(q)){
  if(!meals.length)return say('No meals are logged for '+when+'.');
  return say(info[metric]+' logged '+when+' · '+nut(summary,metric)+(summary[metric]==null||summary.partial?.[metric]?' (some amounts are missing).':'.'))
 }
 const max=cals?Number(cals[1]):/\b(remaining|left|fits?)\b/.test(q)||!menuQuery?Math.max(0,db.goals.kcal-summary.kcal):Infinity;
 const min=grams?Number(grams[1]):/high[- ]protein|protein[- ]rich/.test(q)?25:0;
 const passes=s=>s.kcal>0&&s.kcal<=max&&(!min||s.protein!=null&&!s.partial?.protein&&s.protein>=min);
 if(menuQuery&&(min||cals||wantsIdeas||/which|list|show me/.test(q))){
  const possible=sourceMenu().filter(f=>(!chain||f.restaurant===chain)&&passes(f)&&!PasteMeal.flag(f)&&!/\b(sauces?|dips?|toppings?)\b/i.test(f.name));
  const chains=new Set(),displayed=new Set(),ranked=[],extraMenus=[];
  possible.sort((a,b)=>min?a.kcal-b.kcal||(b.protein||0)-(a.protein||0):((b.protein||0)/b.kcal)-((a.protein||0)/a.kcal));
  for(const f of possible){
   const key=brand(f.restaurant)+'/'+brand(f.name);
   if(displayed.has(key))continue;
   displayed.add(key);
   (chains.has(f.restaurant)?extraMenus:ranked).push({name:f.name,restaurant:f.restaurant,items:[f]});
   chains.add(f.restaurant)
  }
  ranked.push(...extraMenus);
  if(!ranked.length)return say('No matching portion in the saved Canadian menus. Try Online to check a current menu.');
  return present('Canadian menu matches','Saved menu portions'+(min?' with at least '+nice(min)+' g protein':'')+(isFinite(max)?' up to '+nice(max)+' kcal':'')+'. Check current sizes and extras.',ranked)
 }
 if(wantsIdeas&&!menuQuery&&!/\b(how (many|much)|did i eat)\b/.test(q)){
  if(max<=0)return say('You have reached your calorie target. You can still explore foods in Search.');
  const options=ideaFoods({energy:max,protein:Math.max(0,db.goals.protein-(summary.protein||0))},'fit',true)
   .filter(x=>passes(x.s)).map(x=>x.m);
  if(!options.length)return say('No saved portions match that combination. Try a smaller serving or a different target.');
  return present('Food ideas','Example portions up to '+nice(max)+' kcal'+(min?' with at least '+nice(min)+' g protein':'')+'.',options)
 }
 const savedOrders=(db.places||[]).flatMap(p=>p.orders.map(o=>({...o,restaurant:p.name,branch:p.branch})));
 if(/\b(usual|orders?|favourites?|favorites?)\b/.test(q)&&savedOrders.length){
  const hits=savedOrders.filter(o=>brand(q).includes(brand(o.restaurant)));
  return present('Regular orders','Your saved orders include the portions you last saved.',hits.length?hits:savedOrders)
 }
 const clean=q.replace(/^(?:please\s+)?(?:how many (?:k?calories|kcal|carbs)(?: are there| are| is)? (?:in|for)|how much protein (?:in|is in|does)|what(?:'s| is) (?:in|the nutrition for)|(?:calories|nutrition|macros) (?:in|for)|log|i (?:had|ate))\s+/,'').replace(/^(?:a|an|the)\s+/,'').replace(/[.?!]+$/g,'').trim();
 if(!clean||/[\n?]/.test(clean))return false;
 const text=brand(clean);
 const matched=sourceMenu().find(f=>brand(f.name)===text||[brand(f.name)+'at',brand(f.name)+'from',brand(f.name)].some(k=>k+brand(f.restaurant)===text)||brand(f.restaurant)+brand(f.name)===text);
 if(matched)return present('Menu entry','Canadian menu estimate for '+portion(matched)+'.',[{name:matched.name,restaurant:matched.restaurant,items:[matched]}]);
 if(menuQuery||/\b(from|at|with|no|without|extra|half|less|more|remove|instead|today|yesterday|i|would|should)\b/.test(clean))return false;
 const exact=learnSearch(clean,'').concat(db.custom).find(f=>norm(f.name)===clean);
 const result=exact?{foods:[exact],missing:[]}:Foods.split(clean);
 if(!result.foods.length||result.missing.length||result.foods.length>12)return false;
 if(!exact&&!/\d/.test(clean)&&result.foods.length===1&&!norm(result.foods[0].name).includes(clean))return false;
 const items=result.foods;
 return present('Check serving sizes','From your on-device library. Check the matches and portions.',[{name:items.map(f=>f.name).join(' + '),items}])
}
function externalText(raw,source='Pasted from outside browser'){
 startPaste('external',false,{text:cleanAnswer(raw),source});
}
function accuracyWarnings(items){
 return items.map(f=>{
  let why=PasteMeal.flag(f);
  if(why&&f.carbs>0&&/high for the calories/.test(why))why+=' Listed carbs '+nice(f.carbs)+' g, energy '+nice(f.kcal)+' kcal. Check for a misplaced decimal or a per-100 g column.';
  if(!why&&[f.carbs,f.fat,f.protein,f.kcal].every(v=>num(v)!=null)){
   const approx=f.carbs*4+f.protein*4+f.fat*9;
   if(approx>0&&f.kcal>approx*1.6+80)why='Calories look high relative to the listed protein, carbohydrate and fat. Check for missing ingredients or mixed serving sizes.'
  }
  return why?f.name+' — '+why:''
 }).filter(Boolean)
}

function privacyDashboard(backTo){
 const prior=typeof backTo==='function'?backTo:screen==='ask'?()=>askChat():screen==='settings'?settings:home;
 let state={offline:false,events:[]};try{state=parse(A.networkHistory(),state)}catch{}
 const off=!!state.offline;
 const activity=(state.events||[]).slice(0,128),logged=activity.length,chat=askRead().length;
 mount('privacyPanel',header('Privacy dashboard')+`
 <div class="box privGlow">
 <div class="between"><div class="kicker">${off?'OFFLINE ONLY':'HYBRID'}</div>${ic(off?'shield-check':'shield')}</div>
 <h2>${off?'Connections blocked':'You choose what goes online'}</h2>
 <label class="fieldline remSwitch"><span><b>Offline only</b><small class="block">Block app requests, model downloads and opening websites.</small></span><input id="frOffline" type="checkbox" ${off?'checked':''}></label>
 <p class="note">On-phone chat, saved menus, screenshots and pasted nutrition work offline. Android, your gallery and websites already open in the browser have their own connections.</p></div>
 <div class="group">
 ${row('prChats','messages-square','Local conversations',chat+(chat===1?' message':' messages')+' · 24-hour limit','Clear')}
 ${row('prNetwork','globe','Network activity',logged+(logged===1?' event':' events')+' · up to 24 hours','View')}
 ${row('privacy','scan-line','Photo recognition',off?'On device while offline':db.pref.online?'Review and blur before every upload':'On this phone')}
 ${row('prExplain','info','What leaves this phone?','See what each service receives')}
 </div>
 ${title('Recent connections')}
 ${activity.length?`<div class="group">${prRows(activity.slice(0,4))}</div>`+btn('prNetwork','View all activity','link full','history'):'<p class="note">No requests recorded in the last 24 hours.</p>'}
 ${title('Remove history')}<p class="note">Emergency delete clears local food and chat data from FoodRings AI. It leaves your other apps, online accounts, gallery, exported files and downloaded Qwen model alone.</p>
 ${btn('prDelete','Emergency delete','soft full remove','trash-2')}
 `,null,prior);
 privacyDashboard.back=prior;
 privacyDashboard.expiry=activity.length?Math.min(...activity.map(e=>Number(e.at)))+86400000:0;
 $('#frOffline').onchange=e=>{
  const next=e.target.checked;
  if(!A.setOffline(next)){privacyDashboard(prior);return toast('Could not save offline preference. Check storage.')}
  if(next){db.pref.online=false;db.pref.backup=false;db.pref.autoNames=false;save()}
  privacyDashboard(prior);toast(next?'App connections blocked':'Online tools available. Photos stay local until enabled.')
 }
}
function prRows(arr){
 return arr.map(e=>`<div class="prEvent"><div class="between"><b>${esc(e.kind)}</b><small>${esc(new Date(e.at).toLocaleString('en-CA',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'}))}</small></div><div class="prHost">${esc(e.host)}</div><p>${esc(e.detail)}</p><small>${esc(e.status)}</small></div>`).join('')
}
function privacyAction(a){
 const refresh=()=>privacyDashboard(privacyDashboard.back);
 if(a==='prHome')return privacyDashboard();
 if(a==='prBlocked')return toast('Offline only is on. See Privacy dashboard.');
 if(a==='prNetwork'){
  const state=parse(A.networkHistory(),{events:[]});
  return sheet('Network activity',`<p class="note">Latest 128 events from this app for up to 24 hours. Details include queries and data types. No image copies or browser chat contents are kept here. Failed requests may have already sent data.</p>
  ${state.events.length?btn('clearNetworkNow','Clear this list','link remove full','trash-2')+'<div class="group">'+prRows(state.events)+'</div>':'<p>No activity.</p>'}`,
  {clearNetworkNow:()=>ask('Clear network history?','Remove these local records. External services keep their own records.','Clear',()=>{A.clearNetwork();refresh()})})
 }
 if(a==='prChats')return ask('Clear local conversations?','Delete your local questions and replies now. Saved food entries stay in your diary.','Clear',()=>{A.askClear();refresh()});
 if(a==='prExplain')return sheet('What goes online?',`
 <h3>On this phone</h3><p class="note">The diary, Qwen chat, screenshot reader, nutrition text and voice input are local. Local chat keeps up to 80 messages for 24 hours. Photos, backups and online chats outside this app have their own retention.</p>
 <h3>Browser</h3><p class="note">An AI shortcut copies your online question and a short nutrition prompt. FoodRings opens only the service’s website. The browser handles login and sending. A Google food search opens with the search words in the URL.</p>
 <h3>Lookups</h3><p class="note">Open Food Facts receives a typed food search, an uncached barcode, or the first unmatched label if enabled. Photon receives the name and optional city. No GPS is used.</p>
 <h3>Pictures and downloads</h3><p class="note">FreeAPI Vision and its AI provider receive the reviewed picture and food hint. If selected, Food-101 can get the reviewed picture after failure. Retention is unknown. Qwen installation contacts a model host. Services see your connection IP address.</p>`);
 if(a==='prDelete')return A.eraseLocal()
}
function repeatOrder(store,order){
 close();
 const m={...recipe(order),restaurant:store.name,branch:store.branch,customizations:order.customizations||'',date:day(),time:time(),id:id()};
 const act=()=>{
  if(accuracyWarnings(m.items).length)return past(m,false);
  if(learnDuplicate(m,null,()=>write()))return;
  write()
 };
 const write=()=>{
  db.meals.push(m);
  if(!save())return;
  draft=null;editing=null;home();justAdded=m.id;lastRepeat=performance.now();
  const t=$('#toast');t.classList.add('undoToast');
  t.innerHTML=`<span>Added to Today · ${nut(sum(m.items),'kcal')}</span>${btn('undoOrder','Undo','undoBtn')}`;
  t.hidden=false;timer=setTimeout(dismissToast,8000)
 };
 act()
}

// Ask FoodRings. Browser and on-device composers are deliberately separate.
// Only text typed in the online box and a fixed prompt can reach askWeb.
const askProviders=['ChatGPT','Gemini','Claude','Qwen'];
// Distinguish model estimates from FoodRings' diary and menu summaries. A
// daily calorie total or list of recommendations must never become a meal.
const askQwenLabel='Qwen · On-device estimate\n';
const askExamples=[
 ['utensils','What can I eat with 500 calories left?'],
 ['store','Which restaurant meals have at least 40 g of protein?'],
 ['history','What did I eat yesterday?'],
 ['chart-no-axes-column','Which meal had the most sodium today?']
];
let askSeq=0,askToken=0,askTimer=null,askModelMessage='',askLastExpiry=0;
function askOffline(){try{return !!A.offline()}catch{return true}}
function askModel(){
 try{
  const m=parse(A.qwenStatus(),null);
  if(m&&typeof m.ready==='boolean')return m
 }catch{}
 return {ready:false,unavailable:true}
}
function askRead(){
 let arr=[];
 try{arr=parse(A.askMessages(),[])}catch{}
 const now=Date.now();
 return Array.isArray(arr)?arr.filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.text==='string'&&Number(m.time)>now-86400000&&Number(m.time)<=now+10000):[]
}
function askRemember(role,text){
 try{A.askRemember(role,text)}catch{}
}
function askLeave(){
 clearInterval(askTimer);askTimer=null;askLastExpiry=0;
 if(askToken){askToken=0;try{A.qwenAction('cancel')}catch{}}
}
function askResume(){
 if(screen!=='ask')return;
 askStatus();askTranscript();
 if($('#askLog'))askHistory();
}
function askChat(prefer='local'){
 askLeave();
 const backTo=draft?.items?.length||draft?.unmatched?.length?backToDraft:screen==='log'?openLog:home;
 mount('ask',`<section class="askRoom">
 <div class="head">${icon('back','arrow-left','Back')}<h1>Ask FoodRings</h1>${icon('askHistory','history','Chat history')+icon('askPrivacy','shield-check','Privacy dashboard')}</div>
 <div class="askTabs" role="group" aria-label="Answer mode">
  <button data-act="askMode:local" aria-pressed="true">${ic('smartphone')}On phone</button>
  <button data-act="askMode:online" aria-pressed="false">${ic('globe')}Online</button>
 </div>
 <div id="askLocal">
   <div class="between askLocalTop"><span class="row">${ic('shield-check')}<span id="askLabel">On this phone</span></span>${btn('askModel','Qwen setup','link','settings-2')}</div>
   <div id="askReply" aria-live="polite"></div>
   <div id="askWrite" class="askCompose">
     <textarea aria-label="Ask about food on this phone" id="askQuestion" maxlength="12000" rows="2" spellcheck="false" autocomplete="off" placeholder="What can I eat with my remaining calories?"></textarea>
     <button aria-label="Ask on this phone" disabled data-act="askSend">${ic('arrow-up')}</button>
   </div>
   <div id="askWait" class="between" hidden><div class="row"><i class="spin"></i><span class="sub">Qwen is thinking on this phone…</span></div>${btn('askCancel','Stop','link')}</div>
   <div class="askFoot"><span id="askReadHelp" class="sub"></span></div>
 </div>
 <div id="askOnline" hidden>
   <label class="askChoose"><b>AI assistant</b><select id="askProvider">${askProviders.map(n=>`<option>${n}</option>`).join('')}</select></label>
   <p class="note" id="askSignIn"></p>
   <label class="askWebLabel">Meal question<textarea id="askWebText" maxlength="12000" rows="3" autocomplete="off" spellcheck="false" placeholder="How many calories in a chicken rice bowl at my restaurant?"></textarea></label>
   <details class="askDetail"><summary>Instructions included with your question</summary>
     <p class="note">${esc(askPrompt())}</p>
   </details>
   <p class="askInfo">${ic('globe')}<span id="askWebHelp"></span></p>
   <button id="askOpen" class="primary full" disabled data-act="askOpen"></button>
   <div id="askBlocked" hidden class="box"><b>Offline only is on</b><p class="note">Online chat is turned off. You can still use local tools or paste an answer.</p>${btn('askPrivacy','Privacy dashboard','soft full','shield-check')}</div>
   <p class="note">Copy the reply text, then tap Paste &amp; read below. You can also share selected text to FoodRings AI. A link alone won’t work.</p>
 </div>
 <div class="askExtras">
   <div class="outsideLabel between"><span class="kicker">From outside browser</span>${btn('askManual','Enter text','link')}</div>
   <button class="askPaste" data-act="askPaste">${ic('clipboard-paste')}<span><b id="outsideTitle">Paste &amp; read</b><small id="outsideHelp">Read the copied reply on this phone</small></span>${ic('chevron-right')}</button>
   <div class="askTwo">${btn('askCompare','Compare answers','link','columns-2')+btn('askShot','Screenshot','link','scan-text')}</div>
 </div>
 <div id="askSuggestions">
   <div class="between askExamples"><div class="kicker">Try a question</div>${btn('askHistory','24h history','link','history')}</div>
   <div class="group">${askExamples.map(([glyph,q],i)=>row('askTry:'+i,glyph,q)).join('')}</div>
 </div></section>`,null,backTo);
 $('#askProvider').onchange=askProviderUI;
 for(const [field,act] of [[$('#askQuestion'),askInput],[$('#askWebText'),askWebInput]]){
  field.oninput=e=>{
   if(e?.inputType==='insertFromPaste')field.dataset.pasted='yes';
   if(!field.value.trim())delete field.dataset.pasted;
   act();showAnswerChoice()
  }
 }
 askMode(prefer==='online');
 askTranscript();askStatus();
 // Promptly remove expired replies from an open page without stealing focus.
 askTimer=setInterval(()=>{
  if(screen!=='ask'){askLeave();return}
  if(askLastExpiry&&Date.now()>=askLastExpiry){
   askTranscript();
   if($('#askLog'))askHistory()
  }
 },2000)
}
function askMode(online){
 $('#askLocal').hidden=online;$('#askOnline').hidden=!online;
 $('#askSuggestions').hidden=online;
 for(const name of ['local','online'])$('[data-act="askMode:'+name+'"]').setAttribute('aria-pressed',String((name==='online')===online));
 if(online)askProviderUI();else askInput();showAnswerChoice()
}
function askInput(){
 const el=$('#askQuestion');if(!el)return;
 $('[data-act="askSend"]').disabled=!!askToken||!el.value.trim()
}
function askPrompt(){
 return 'Look for this item on the restaurant’s official Canadian menu first. If you cannot verify it, label the result as an estimate and explain the portion. Give the food name, serving, calories in kcal, protein, carbs, fat, fibre and sugar in g, and sodium in mg. List one nutrient per line. Leave unknown amounts blank and cite sources when available.'
}
function askWebInput(){
 const input=$('#askWebText');if(!input)return;
 $('#askOpen').disabled=askOffline()||!input.value.trim()
}
function askProviderUI(){
 const p=$('#askProvider');if(!p)return;
 const name=p.value,offline=askOffline();
 $('#askSignIn').textContent=({
  ChatGPT:'Use ChatGPT as a guest where available. ChatGPT may ask you to sign in.',
  Gemini:'If you sign in, use Google’s official page in your browser. Your password stays with Google.',
  Claude:'You may need to sign in to Claude in your browser.',
  Qwen:'Qwen’s website may require sign-in. On-phone Qwen works without an account.'
 })[name]||'';
 $('#askOpen').innerHTML='Copy &amp; open '+esc(name)+ic('arrow-up-right');
 $('#askWebHelp').textContent='Copies your question and instructions. Paste them in '+name+' and send. Your diary stays here.';
 $('#askBlocked').hidden=!offline;$('#askOpen').hidden=offline;
 $('#askWebHelp').parentElement.hidden=offline;
 askWebInput();icons()
}
function askLaunch(){
 const m=$('#askWebText').value.trim(),p=$('#askProvider').value;
 if(m.length>1000)return toast('Shorten the question or review the pasted answer below.');
 if(!m||!askProviders.includes(p)||askOffline())return askProviderUI();
 try{if(A.askWeb(p,m+'\n\n'+askPrompt()))return}catch{}
 toast('Could not open the browser. Check your privacy settings.')
}
function askHistoryRow(m){
 const user=m.role==='user';
 const model=!user&&m.text.startsWith(askQwenLabel);
 const body=model?m.text.slice(askQwenLabel.length):m.text;
 const useful=model&&askNutrition(body);
 const timeLabel=new Date(+m.time).toLocaleTimeString('en-CA',{hour:'numeric',minute:'2-digit'});
 return `<div class="askMessage ${user?'askUser':'askBot'}"><div class="askWho">${user?'You':ic('sparkles')+(model?'Qwen estimate':'FoodRings')} · ${esc(timeLabel)}</div>
 <div class="askBody">${esc(body)}</div>
 ${useful?btn('askRead:'+m.time,'Review estimate','link','list-checks'):''}</div>`
}
function askNutrition(text){
 if(!text||text.length>PasteMeal.limit)return false;
 try{return !!PasteMeal.read(text).rows.some(r=>num(r.food.kcal)!=null)}catch{return false}
}
function askTranscript(){
 const node=$('#askReply');if(!node)return;
 const messages=askRead();
 askLastExpiry=messages.length?Math.min(...messages.map(m=>Number(m.time)))+86400000:0;
 const last=messages[messages.length-1];
 const count=last?.role==='assistant'&&messages[messages.length-2]?.role==='user'?2:1;
 node.innerHTML=last?messages.slice(-count).map(askHistoryRow).join(''):
 `<div class="askIntro"><div class="askStar">${ic('sparkles')}</div>
 <div><h2>What’s on your plate?</h2><p class="sub">Check a meal, find a menu item or explore your day.</p></div></div>`;
 icons()
}
function askHistory(){
 const messages=askRead();
 sheet('Local chat history',`<p class="note">Messages expire after 24 hours. Clearing them leaves saved meals and browser chats alone.</p>
 <div id="askLog">${messages.length?messages.slice().reverse().map(askHistoryRow).join(''):'<p class="note">No local messages yet.</p>'}</div>
 ${messages.length?btn('askClear','Clear local chats','soft full remove','trash-2'):''}`)
}
function askReadReply(stamp){
 const answer=askRead().find(m=>String(m.time)===stamp&&m.role==='assistant'&&m.text.startsWith(askQwenLabel));
 if(!answer){close();askTranscript();return toast('This message has expired.')}
 close();externalText(answer.text.slice(askQwenLabel.length),'On-device estimate')
}
function askStatus(){
 if(screen!=='ask')return;
 const status=askModel(),ready=status.ready,down=['download','import'].includes(status.stage);
 $('#askLabel').textContent=ready?'Food library + Qwen':down?'Preparing Qwen…':'Local food library';
 $('[data-act="askModel"]').innerHTML=(ready?'Qwen':down?'Progress':'Qwen setup')+ic('settings-2');
 $('#askReadHelp').textContent=ready?'Qwen estimates can be wrong. Check names, portions and values.':'Built-in answers work now. Add Qwen for other meal questions.';
 $('#askWait').hidden=!askToken;$('#askWrite').hidden=!!askToken;
 askInput();askProviderUI();
 if($('#askManage'))askManage()
}
function askManage(){
 const m=askModel(),down=m.stage==='download'||m.stage==='import',prog=Math.min(100,Math.max(0,num(m.progress)||0));
 const status=m.ready?'Ready on this phone':m.unavailable?'Unavailable in this build':'Optional · 1.12 GB';
 sheet('Qwen on this phone',`<div id="askManage"><div class="box hero"><div class="kicker">Qwen2.5 · 1.5B Instruct</div><h3>${status}</h3>
 <p class="note">Qwen runs locally. Food estimates may be inaccurate. No account or payment is required.</p>
 ${m.busy||askToken?`<p class="sub" role="status">${down?(m.stage==='download'?'Downloading':'Importing')+' · '+nice(prog,0)+'%':'Answering…'}</p>${down?'<div class="meter"><i style="width:'+prog+'%;background:var(--mint)"></i></div>':''}`:''}</div>
 ${askModelMessage?'<p class="note" role="status">'+esc(askModelMessage)+'</p>':''}
 ${m.unavailable?'':m.busy||askToken?btn('askCancel','Stop','soft full'):m.ready?
 btn('askRemove','Remove model','soft full remove','trash-2'):
 `<p class="note">Download once over Wi-Fi, or import the official qwen2.5-1.5b-instruct-q4_k_m.gguf file. Keep the app open until setup finishes.</p>
 ${askOffline()?'<p class="warn">Offline only is on. File import is still available.</p>':btn('askDownload','Download model · 1.12 GB','primary full','download')}
 ${btn('askImport','Choose model file','soft full','folder-open')}`}
 ${btn('close','Done','link full')}</div>`)
}
function askCancel(){
 askToken=0;
 try{A.qwenAction('cancel')}catch{}
 if($('#askQuestion'))askStatus()
}
function askAsk(text){
 if(text.trim().length>1000)return toast('Shorten the question or review the pasted answer below.');
 const q=text.trim();
 if(!q||askToken||!$('#askQuestion'))return;
 $('#askQuestion').value='';$('#askQuestion').blur();askInput();showAnswerChoice();scrollTo(0,0);
 const prior=askRead();
 askRemember('user',q);
 if(localAnswer(q)){
  if(screen==='ask')askTranscript();
  return
 }
 const m=askModel();
 if(!m.ready||m.busy){
  askRemember('assistant',m.busy?'Qwen is busy. Please try again shortly.':'I couldn’t find an exact match in the food library. Try a shorter food name, paste nutrition or install Qwen.');
  askTranscript();return
 }
 let prompt=q;
 if(prior.length&&/^(?:what about|how about|how much|actually|i ate|remove|add|half|instead|change|make (?:it|that))\b/i.test(q)&&prior[prior.length-1]?.role==='assistant'){
  const context=prior.slice(-2).map(m=>(m.role==='user'?'User':'Reply')+': '+m.text.slice(0,430)).join('\n');
  prompt='Previous exchange for context:\n'+context+'\nCurrent meal question:\n'+q
 }
 askToken=++askSeq;
 askTranscript();askStatus();
 try{A.qwenAsk(prompt.slice(0,2000),askToken)}catch{
  askToken=0;askRemember('assistant','Could not start Qwen. You can still use the food library.');askTranscript();askStatus()
 }
}
function askEvent(raw){
 const ev=typeof raw==='string'?parse(raw,{}):raw;
 if(!ev||!ev.stage)return;
 if(ev.token){
  if(!askToken||+ev.token!==askToken||screen!=='ask'){
   if(!askToken&&$('#askManage'))askStatus();
   return
  }
  if(ev.stage==='thinking')return;
  if(!['error','done','result'].includes(ev.stage))return;
  askToken=0;
  const answer=String(ev.stage==='result'&&ev.text||ev.message||'I couldn’t generate a reply. Try a shorter question.');
  askRemember('assistant',(ev.stage==='result'&&ev.text?askQwenLabel:'')+answer);
  askTranscript()
 }else{
  if(ev.stage==='error'||ev.stage==='done')askModelMessage=String(ev.message||'');
  if(ev.stage==='download'||ev.stage==='import')askModelMessage='';
  if((ev.stage==='download'||ev.stage==='import')&&!$('#askManage'))return;
 }
 askStatus()
}

// Compare answers in the open dialog only. Do not record them in chat history.
function askCompareSheet(){
 const pane=i=>`<div class="askComparePane">
  <label class="askChoose"><b>Answer ${i+1}</b><select id="askSource${i}">${[...askProviders,'Other'].map((v,j)=>'<option '+(j===i?'selected':'')+'>'+v+'</option>').join('')}</select></label>
  <textarea id="askText${i}" rows="3" aria-label="Answer ${i+1} nutrition" placeholder="Paste the nutrition text for one meal" spellcheck="false" autocomplete="off"></textarea>
  <div class="between">${btn('askClipboard:'+i,'Paste answer','link','clipboard-paste')+btn('askEmpty:'+i,'Clear','link')}</div>
 </div>`;
 sheet('Compare answers',`<div id="askCompareBox">
 <div id="askEnter"><p class="note">Use answers for the same meal and portion. This comparison stays on your phone.</p>
 ${pane(0)+pane(1)}
 <div class="warn" id="askErr" role="alert"></div>
 ${btn('askEvaluate','Compare answers','primary full','columns-2')}
 </div>
 <div id="askBreakdown" hidden>
 <div class="between"><span class="sub">Check both servings.</span>${btn('askEditAnswers','Edit text','link','pencil')}</div>
 <div id="askChoices"></div><div id="askNumbers"></div></div></div>`)
}
function askCompareInputs(){
 return [0,1].map(i=>({source:$('#askSource'+i).value,raw:$('#askText'+i).value}))
}
function askCompareRead(){
 if(!$('#askCompareBox'))return;
 const err=$('#askErr');err.textContent='';
 const entries=askCompareInputs();
 for(const [i,entry] of entries.entries()){
  try{entry.result=PasteMeal.read(entry.raw)}catch{entry.result={error:'Could not read this format. Use one nutrient per line.'}}
  if(entry.result.error||!entry.result.rows?.length){
   err.textContent='Answer '+(i+1)+' · '+(entry.result.error||'Include calories and nutrient amounts.');
   $('#askText'+i).focus();return
  }
 }
 $('#askChoices').innerHTML=entries.map(({source,result},i)=>{
  const suggested=Math.max(0,result.rows.findIndex(r=>r.total));
  const choices=result.rows.map((r,j)=>{
   const meta=[r.food.name||'Food '+(j+1),r.basis||portion(r.food),nut(r.food,'kcal')].filter(Boolean);
   return '<option value="'+j+'" '+(j===suggested?'selected':'')+'>'+esc(meta.join(' · '))+'</option>'
  }).join('');
  return `<label class="askCmpChoice"><b>${i+1} · ${esc(source)}</b>${result.rows.length===1?'<span>'+esc([result.rows[0].food.name||'Pasted meal',result.rows[0].basis||portion(result.rows[0].food)].join(' · '))+'</span>':''}
  <select id="askPick${i}" ${result.rows.length===1?'hidden':''}>${choices}</select></label>`
 }).join('');
 const selected=()=>entries.map((e,i)=>({...e,row:e.result.rows[+$('#askPick'+i).value]}));
 const render=()=>{
  const [x,y]=selected(),a=x.row.food,b=y.row.food;
  const warns=[x,y].flatMap((e,i)=>[...e.row.warnings,PasteMeal.flag(e.row.food)].filter(Boolean).map(w=>'<p class="warn">Answer '+(i+1)+' · '+esc(w)+'</p>'));
  if(a.grams&&b.grams&&(a.grams!==b.grams||a.measure!==b.measure))warns.unshift('<p class="warn">Serving sizes differ. Check the amounts before choosing.</p>');
  const rows=keys.filter(k=>['kcal','protein','carbs','fat'].includes(k)||num(a[k])!=null||num(b[k])!=null);
  const gap=k=>num(a[k])==null||num(b[k])==null?null:Math.abs(Math.round((a[k]-b[k])*1000)/1000);
  const amount=(v,k)=>v==null?'—':nice(v,k==='kcal'?0:2);
  $('#askNumbers').innerHTML=`<table class="askTable">
  <thead><tr><th>Nutrient</th><th>1</th><th>2</th><th>Gap</th></tr></thead>
  <tbody>${rows.map(k=>`<tr><th>${info[k]} <small>${unit(k)}</small></th><td>${amount(a[k],k)}</td><td>${amount(b[k],k)}</td><td class="${gap(k)>0?'askDiff':''}">${amount(gap(k),k)}</td></tr>`).join('')}</tbody></table>
  <p class="note">Gap is the difference between amounts. A dash means unknown. Review one answer before saving.</p>
  ${warns.join('')}<div class="pair">${btn('askPickOne:0','Review 1','primary')+btn('askPickOne:1','Review 2','soft')}</div>`;
  icons()
 };
 for(const i of [0,1])$('#askPick'+i).onchange=render;
 // Keeping the handler on this dialog releases all parsed text on dismissal.
 extra.askPickOne=which=>{
  if(!['0','1'].includes(which))return;
  const entry=selected()[+which],r=entry.row,parsed=entry.result;
  close();
  if(parsed.rows.length===1)return externalText(entry.raw,'Pasted from outside browser · '+entry.source);
  startPaste('external');
  if(!r.food.name)r.food.name='Pasted meal';r.food.source='Pasted from outside browser · '+entry.source;
  if(askProviders.includes(entry.source))r.food.estimated=true;
  pasteState.src=entry.raw;pasteState.source=r.food.source;
  pasteState.result={mode:'single',warnings:['Selected one entry from '+entry.source+'. Check the serving and values.'],rows:[r]};
  pastePreview()
 };
 $('#askEnter').hidden=true;$('#askBreakdown').hidden=false;
 render();$('.panel').scrollTop=0;
}
function askClipboard(index){
 if(!['0','1'].includes(index)||!$('#askCompareBox'))return;
 const node=$('#askText'+index);
 let raw='';try{raw=String(A.clipboardText()||'')}catch{}
 if(!raw.trim())return toast('Copy the nutrition text first.');
 if(raw.length>PasteMeal.limit)return toast('Copy just the nutrition section.');
 node.value=raw;$('#askErr').textContent=''
}
function askAction(a,param){
 if(a==='ask'||a==='askChat')return askChat();
 if(screen!=='ask')return;
 switch(a){
 case 'askMode':return askMode(param==='online');
 case 'askPrivacy':return privacyDashboard();
 case 'askModel':return askManage();
 case 'askDownload':
  if(askOffline())return toast('Offline only is on.');
  return ask('Download Qwen?','The official Qwen model on Hugging Face uses about 1.12 GB of data and storage. Your questions and diary stay on this phone.','Download',()=>{
   if(askOffline())return toast('Offline only is on.');
   askModelMessage='';A.qwenAction('download');askManage()
  });
 case 'askImport':askModelMessage='';A.qwenAction('import');return;
 case 'askRemove':return ask('Remove Qwen?','The local model file will be removed. Your meals and local chat history will stay.','Remove',()=>{
  askModelMessage='';A.qwenAction('remove');askStatus()
 });
 case 'askCancel':return askCancel();
 case 'askSend':return askAsk($('#askQuestion').value);
 case 'askTry':if(askExamples[+param])return askAsk(askExamples[+param][1]);return;
 case 'askOpen':return askLaunch();
 case 'askPaste':case 'askManual':return askOutside(a);
 case 'askShot':return startPaste('external',true);
 case 'askRead':return askReadReply(param);
 case 'askHistory':return askHistory();
 case 'askClear':return ask('Clear local chats?','Messages on this phone will be deleted. This leaves your saved meals and browser history alone.','Clear chats',()=>{
  if(askToken)askCancel();
  A.askClear();askTranscript();toast('Local chats cleared')
 });
 case 'askCompare':return askCompareSheet();
 case 'askClipboard':return askClipboard(param);
 case 'askEmpty':if($('#askText'+param))$('#askText'+param).value='';return;
 case 'askEvaluate':return askCompareRead();
 case 'askEditAnswers':$('#askBreakdown').hidden=true;$('#askEnter').hidden=false;$('.panel').scrollTop=0;return;
 }
}

document.addEventListener('click',e=>{
 if(e.target===layer){close();return}
 const t=e.target.closest('[data-act]');if(!t)return;
 if(day()!==lastDay){refresh();if(!t.isConnected)return}
 const [a,p]=t.dataset.act.split(':');go(a,p)
});
function refresh(resume=false){
 if(screen==='privacyPanel'&&layer.hidden&&(resume||privacyDashboard.expiry&&Date.now()>=privacyDashboard.expiry))privacyDashboard(privacyDashboard.back);
 const now=day(),changed=now!==lastDay;
 if(!changed&&!resume)return;
 const stored=loadDiary();
 if(!valid(stored)){ledgerOK=false;lastDay=now;return logIntent()}
 const reload=!ledgerOK||stored.rev!==db.rev;ledgerOK=true;lastDay=now;
 if(!changed&&!reload)return;
 db=stored;theme();dismissToast();recentView=[];
 if(changed)A.update(JSON.stringify(summ(now)));
 // Never keep a deleted diary image open past its retention window.
 if(editing&&!db.meals.some(m=>m.id===editing)){
  draft=null;editing=null;history();toast('This meal is outside your history.');return;
 }
 if(draft&&!inHistory(draft.date)){draft.date=now;draft.time=time();delete draft.thumb}

 if(screen==='home'||screen==='error')home();
 else if(screen==='history')history();
 else if(screen==='saved')saved();
 else if(screen==='picker')pickRecent();
 else if(screen==='log')openLog();
 else if(screen==='review'&&changed)review();
 else if(screen==='settings')settings();
 else if(screen==='restaurant')restaurants(placeOnly);
 else if(screen==='progress'&&changed)poll();
}
window.frEvent=(event,content)=>{
 switch(event){
 case 'qwen':return askEvent(content);
 case 'screenshot':return imageEvent(content);
 case 'voice':return voiceEvent(parse(content));
 case 'lookup':{const [token,scope,body]=parse(content,[]);finishLookup(token,scope,parse(body,{}));break}
 case 'info':toast(content);break;
 case 'back':back();break;
 case 'intent':refresh(true);return logIntent();
 case 'alerts':refreshAlertControl();refreshReminderStatus();break;
 case 'scan':if(draft?.holdShot){delete draft.holdShot;delete draft.unmatched}curr=null;done='';poll(true);break;
 case 'resume':{
   if(settingsId>0)break;theme();refresh(true);refreshAlertControl();askResume();refreshReminderStatus();if(ledgerOK)A.update(JSON.stringify(summ(day())));poll();break;
 }
 case 'transfer':return previewTransfer(content);
 case 'restore':restore(content);break
 }
};
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&ledgerOK&&settingsId<=0&&(busy||openScanOnResume||screen==='home'))poll();
});
matchMedia('(prefers-color-scheme: light)').addEventListener('change',theme);
theme();logIntent();A.ready();
setInterval(()=>{if(!document.hidden){refresh();if(busy||openScanOnResume)poll()}},1100);
})();

