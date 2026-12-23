/* FoodRings widget designer. All changes stay local until Save. */
(function () {
  "use strict";
  const styles = { orbit: "Orbit", compact: "Compact", detailed: "Detailed", rings: "Rings", bars: "Bars" };
  const themes = { dark: "Dark", light: "Light", auto: "System" };
  const shortcuts = { ask: "Ask AI", outside: "Paste external nutrition", photo: "Camera", barcode: "Barcode", search: "Search", favourites: "Favourites", screenshot: "Screenshot", paste: "Paste nutrition", voice: "Voice log", water: "Log water", quickFav: "Saved meal", none: "None" };
  const nutrients = { protein: "Protein", carbs: "Carbs", fat: "Fat", fibre: "Fibre", sugar: "Sugar", sodium: "Sodium" };
  const icons = { ask: "sparkles", outside: "clipboard-paste", photo: "camera", barcode: "barcode", search: "search", favourites: "bookmark", screenshot: "scan-text", paste: "clipboard-paste", voice: "mic", water: "droplet", quickFav: "star" };
  const swatches = ["#94f5c5", "#d2b9ff", "#ffbe85", "#a5d6ff", "#ff9fbc", "#e8e06e", "#2cd8d0", "#eaacfb"];
  const shadeNames = ["Mint", "Lilac", "Peach", "Sky blue", "Rose", "Lemon", "Turquoise", "Orchid"];
  const sample = { kcal: 1260, protein: 88, carbs: 137, fat: 40, fibre: 15, sugar: 23, sodium: 1250 };
  const sampleGoals = { kcal: 2000, protein: 120, carbs: 230, fat: 67, fibre: 25, sugar: 80, sodium: 2300 };
  function own(list, key) { return Object.prototype.hasOwnProperty.call(list, key); }
  function rgb(value) { return typeof value === "string" && /^#[a-f0-9]{6}$/i.test(value); }
  function enumOr(value, choices, fallback) { return typeof value==="string" && own(choices, value) ? value : fallback; }
  function clean(c) {
    c = c || {};
    const keys = [];
    for (let i=0; i<3; i++) {
      const key = c.metrics && c.metrics[i];
      keys.push(typeof key==="string" && own(nutrients,key) && !keys.includes(key)
        ? key : Object.keys(nutrients).find(k=>!keys.includes(k)));
    }
    return {
      style: enumOr(c.style, styles, "orbit"),
      theme: enumOr(c.theme, themes, "dark"),
      transparency: Number.isFinite(c.transparency) ? Math.max(0, Math.min(100, Math.round(c.transparency))) : 30,
      remaining: c.remaining===true, square: c.square===true, privacy: c.privacy===true,
      shortcut: enumOr(c.shortcut, shortcuts, "ask"),
      favouriteId: c.shortcut==="quickFav" && typeof c.favouriteId==="string" && /^[a-z0-9]{1,96}$/.test(c.favouriteId) ? c.favouriteId : "",
      metrics: keys, colors: keys.map((_,i)=> c.colors && rgb(c.colors[i]) ? c.colors[i].toLowerCase() : swatches[i])
    };
  }
  function loadConfig(id) {
    try { return clean(JSON.parse(window.Android.config(id))); } catch(e) { return clean(); }
  }
  function installed() {
    try { return Array.from(new Set(JSON.parse(window.Android.ids()).filter(n => Number.isSafeInteger(n) && n > 0))); }
    catch(e) { return []; }
  }
  function today() {
    const d = new Date();
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  }
  function icon(name) { return '<i aria-hidden="true" data-lucide="'+name+'"></i>'; }
  function updateIcons() {
    if (window.lucide && window.lucide.createIcons) {
      window.lucide.createIcons({attrs:{width:20,height:20}});
    }
  }
  function button(text, cls, attr) {
    return '<button type="button" class="frd-'+cls+'" '+attr+'>'+text+'</button>';
  }
  function choices(target, items) {
    return Object.keys(items).map(key=>button(items[key],"seg",'data-frd-'+target+'="'+key+'"')).join("");
  }
  function options(items, value) {
    return Object.keys(items).map(k=>'<option value="'+k+'"'+(k===value?' selected':'')+'>'+items[k]+'</option>').join("");
  }
  function toggle(field, title, hint) {
    return '<label class="frd-row"><span>'+title+(hint?'<small>'+hint+'</small>':'')+'</span>'+
      '<input type="checkbox" role="switch" data-frd-flag="'+field+'"></label>';
  }
  function ink(color, light) {
    if (!light) return color;
    const index=swatches.indexOf(color);
    if (index>=0 && index<3) return ["#006444","#67449a","#944006"][index];
    const parts=color.slice(1).match(/../g).map(x=>parseInt(x,16));
    const [r,g,b]=parts.map(x=>x/255).map(x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4));
    if (.2126*r+.7152*g+.0722*b<=.38) return color;
    return "rgb("+parts.map(x=>Math.floor(x*0.56)).join(",")+")";
  }
  function valueText(n) { return n == null ? "—" : Math.round(n).toLocaleString("en-CA"); }
  function measure(data, k, remaining) {
    const goal = data.goals[k] > 0 ? data.goals[k] : null;
    const partial=!!data.partial?.[k];
    const qty = data[k] == null || (remaining && (!goal||partial)) ? null : (remaining ? goal-data[k] : data[k]);
    return {
      text: qty!=null&&partial ? "≥"+valueText(Math.floor(qty)) : valueText(qty), goal: valueText(goal), unit: k==="kcal" ? "kcal" : k==="sodium" ? "mg" : "g",
      labelPercent: !goal || qty==null ? null : Math.round(100*qty/goal),
      percent: !goal || qty==null ? 0 : Math.min(100, Math.max(0,qty*100/goal)),
      label: k==="kcal" ? "Calories" : nutrients[k]
    };
  }
  function orbitPreview(c, all, light, cam) {
    const start=129, span=282, x=74, y=101, r=52;
    const green=light?'#006444':'#94f5c5', sub=light?'#405e54':'#b3c8c3';
    const track=light?'#12443727':'#e6fff535', bg=light?['#e9fcf5','#fffefd']:['#18372f','#0a1717'];
    const ring=light?['#01624e','#14a873']:['#28c9aa','#b4ffd6'];
    const n=all[0], opacity=1-c.transparency/100;
    const text=(content,xx,yy,fs,fill,anchor='start',weight=700,max=220)=>{
      const size=Math.min(fs,max/(Math.max(1,content.length)*.564));
      return `<text x="${xx}" y="${yy}" dominant-baseline="central" text-anchor="${anchor}" font-weight="${weight}" font-size="${size}" fill="${fill}">${content}</text>`;
    };
    const p=(a,d)=>[x+Math.cos(a*Math.PI/180)*d,y+Math.sin(a*Math.PI/180)*d];
    function arc(degrees,color){
      return `<path d="M${p(start,r)} A${r} ${r} 0 ${degrees>180?1:0} 1 ${p(start+degrees,r)}" fill="none" stroke="${color}" stroke-width="7.5" stroke-linecap="round"/>`;
    }
    let chart=`<svg class="frd-orbitArt" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 174" aria-hidden="true">
       <defs>
         <linearGradient id="frdSurface"><stop stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient>
         <linearGradient id="frdRing" y1="1" y2="0" x1="0" x2="1"><stop stop-color="${ring[0]}"/><stop offset="1" stop-color="${ring[1]}"/></linearGradient>
         <radialGradient id="frdHaze"><stop stop-color="${green}" stop-opacity=".104"/><stop offset="1" stop-color="${green}" stop-opacity="0"/></radialGradient>
       </defs>
       <rect x=".5" y=".5" width="329" height="173" rx="${c.square?0:24}" fill="url(#frdSurface)" opacity="${opacity}" stroke="#ffffff33"/>
       <circle cx="74" cy="101" r="72" fill="url(#frdHaze)" opacity="${opacity}"/>
       <circle cx="23" cy="23" r="7" fill="none" stroke="${green}" stroke-width="2.4" stroke-dasharray="34.5 44" stroke-linecap="round" transform="rotate(-90 23 23)"/>
       <circle cx="23" cy="23" r="3" fill="none" stroke="${light?'#7451ad':'#c7afff'}" stroke-width="2.2" stroke-dasharray="11.36 19" stroke-linecap="round" transform="rotate(-90 23 23)"/>
       ${text("FoodRings",38,23,14.5,'currentColor')}
       ${arc(span,track)}`;
    if(n.percent>0){
      chart+=arc(span*n.percent/100,'url(#frdRing)');
      const [ex,ey]=p(start+span*n.percent/100,r);
      chart+=`<circle cx="${ex}" cy="${ey}" r="5.5" fill="${light?'#006e4e':'#bcffde'}"/><circle cx="${ex}" cy="${ey}" r="2.4" fill="${light?'#ecfff6':'#095947'}"/>`;
    }
    for(let i=0;i<=36;i++){
      const a=start+i/36*span;
      chart+=`<path d="M${p(a,r*1.13)} L${p(a,r*(i%6?1.165:1.205))}" stroke="${n.percent>0&&i/36<=n.percent/100?green:track}" stroke-width="${i%6?1:1.25}" stroke-linecap="round"/>`;
    }
    chart+=text(n.text,x,y-5.7,26.8,'currentColor','middle',700,82)+text(c.remaining?'kcal left':'kcal eaten',x,y+13.5,10.7,sub,'middle',500);
    if(n.labelPercent!=null)chart+=text(n.labelPercent+'%',x,y+44.7,12.9,green,'middle',700,45);
    all.slice(1).forEach((m,i)=>{
      const cy=55+(i*40),val=m.text+(m.goal==="—"||m.text==="—"?"":" / "+m.goal)+' '+m.unit;
      chart+=text(m.label,154,cy,13.5,'currentColor')+text(val,314,cy,13.5,ink(c.colors[i],light),'end',700,98);
      chart+=`<rect x="154" y="${cy+12}" width="160" height="6" rx="3" fill="${track}"/><rect x="154" y="${cy+12}" width="${1.6*m.percent}" height="6" rx="3" fill="${ink(c.colors[i],light)}"/>`;
    });
    return '<div class="frd-panel frd-preview-orbit">'+chart+'</svg>'+cam+'</div>';
  }

  // Browsers and older builds without the native drawing bridge get a functional preview.
  function webPreview(c, data, light) {
    const all = ["kcal"].concat(c.metrics).map(k=>measure(data,k,c.remaining));
    const colors = [light?"#1c597f":"#a5d6ff"].concat(c.colors.map(v=>ink(v,light)));
    const cam = c.shortcut==="none" ? "" : '<span class="frd-lens">'+icon(icons[c.shortcut])+'</span>';
    if(c.style==="orbit"&&!c.privacy)return orbitPreview(c,all,light,cam);
    let head='<div class="frd-logo">FoodRings</div>', body="";
    const energy = all[0].text+' kcal '+(c.remaining?"left":"eaten");
    if(c.privacy) head+='<strong>Open diary</strong>';
    else if (c.style==="bars") {
      if(c.remaining) head='<div class="frd-logo">FoodRings · Left</div>';
      body = all.map((m,i)=>'<div class="frd-progress"><span>'+m.label+'</span><span>'+
        m.text+(m.goal==="—"||m.text==="—"?"":" / "+m.goal)+' '+m.unit+'</span><div><div style="width:'+m.percent+'%;background:'+colors[i]+'"></div></div></div>').join("");
    } else if (c.style==="compact") {
      head+='<div class="frd-inline"><b>'+energy+'</b> <span style="color:'+colors[1]+'">'+all[1].text+' '+all[1].unit+' '+all[1].label.toLowerCase()+'</span></div>';
    } else {
      head+='<strong>'+energy+'</strong>';
      if(c.style==="detailed") {
        body='<div class="frd-three">'+all.slice(1).map((m,i)=>'<span><b style="color:'+colors[i+1]+'">'+m.text+" "+m.unit+'</b> '+m.label+'</span>').join("")+'</div>';
      } else {
        body='<div class="frd-three">'+all.slice(1).map((m,i)=>'<div class="frd-ring"><svg viewBox="0 0 100 100" aria-hidden="true">'+
         '<circle cx="50" cy="50" r="45" fill="none" stroke="var(--frd-track)" stroke-width="8"/>'+
         '<circle cx="50" cy="50" r="45" fill="none" pathLength="100" stroke="'+colors[i+1]+'" stroke-linecap="round" stroke-width="8" stroke-dasharray="'+m.percent+' 100" opacity="'+(m.percent?1:0)+'"/></svg>'+
         '<span><b>'+m.text+' '+m.unit+'</b>'+m.label+'</span></div>').join("")+'</div>';
      }
    }
    return '<div class="frd-panel frd-preview-'+c.style+'" style="--frd-opacity:'+(1-c.transparency/100)+';border-radius:'+(c.square?0:18)+'px"><div class="frd-split"><div>'+head+'</div>'+cam+'</div>'+body+'</div>';
  }
  window.showDesigner = function(container,id,summary,save,cancel,saved=[]) {
    const meals=Array.isArray(saved)?saved.filter(m=>typeof m?.name==="string"&&typeof m.id==="string"&&/^[a-z0-9]{1,96}$/.test(m.id)):[];
    const fixed = Number.isSafeInteger(id) && id>=0;
    const ids = installed();
    let target = fixed ? id : 0;
    let c = loadConfig(target);
    const sampleMode = !summary || !(Number(summary.kcal)>0);
    const data = {date:today(),goals:{},partial:sampleMode?{}:(summary.partial||{})};
    Object.keys(sample).forEach(k=>{
      const g = summary && summary.goals && summary.goals[k];
      data.goals[k]=Number.isFinite(g) && g>0 ? g : sampleMode ? sampleGoals[k] : null;
      data[k]= sampleMode ? sample[k] : Number.isFinite(summary[k]) ? summary[k] : null;
    });
    const root = document.createElement("div");
    root.className = "frd-designer";
    const self = s => root.querySelector(s);
    root.innerHTML =
      '<div class="frd-header">'+button(icon("arrow-left"),"back",'aria-label="Back"')+
      '<div>Widget design</div>'+button("Save","save","")+'</div>'+
      (!fixed && ids.length ? '<label class="frd-target"><span>Editing</span><select aria-label="Widget to edit"><option value="0">New widgets</option>'+
        ids.map(n=>'<option value="'+n+'">Widget '+n+' · '+styles[loadConfig(n).style]+'</option>').join("")+'</select></label>' : "")+
      '<div class="frd-previewbox"><div class="frd-scene" role="img" aria-label="FoodRings preview"></div>'+
        '<div class="frd-caption"><span>'+(sampleMode?"Sample day":"Today")+'</span><span class="frd-size"></span></div></div>'+
      '<div class="frd-styles" role="group" aria-label="Widget style">'+Object.keys(styles).map((v,i)=>
          button(icon(["orbit","rectangle-horizontal","rows-2","chart-pie","chart-no-axes-column"][i])+styles[v],"style",'data-frd-style="'+v+'"')).join("")+'</div>'+
      '<div class="frd-settings">'+
       '<div class="frd-row"><span>Theme</span><div class="frd-segments" role="group" aria-label="Theme">'+choices("theme",themes)+'</div></div>'+
       '<label class="frd-slide"><span>Background transparency</span><output></output><input type="range" min="0" max="100" step="1" aria-label="Background transparency"></label>'+
       '<div class="frd-row"><span>Amounts</span><div class="frd-segments" role="group" aria-label="Amounts">'+choices("tally",{eaten:"Eaten",left:"Left"})+'</div></div>'+
       '<label class="frd-row"><span>Shortcut</span><select aria-label="Widget shortcut" class="frd-quick">'+options(shortcuts,c.shortcut)+'</select></label>'+
       '<label class="frd-row frd-favrow" hidden><span>Favourite</span><select aria-label="Favourite meal" class="frd-fav"></select></label>'+
       '<p class="frd-quicksupport" hidden></p>'+
       toggle("square","Square corners","Your launcher may still round the edges.")+
       toggle("privacy","Privacy mode","Hide amounts and progress on this widget.")+
      '</div>'+
      '<div class="frd-sub">Nutrients &amp; colours</div><div class="frd-settings frd-edit"></div>'+
      '<div class="frd-note"></div>'+
      '<div class="frd-tail">'+button("Reset style","reset","")+button("See preview","jump","")+'</div>';
    container.textContent=""; container.appendChild(root);
    const stage=self(".frd-scene"), output=self("output"), slider=self("input[type=range]");
    const lists=self(".frd-fav");
    lists.add(new Option(meals.length?"Choose a meal":"No meals saved",""));
    for(const m of meals)lists.add(new Option(m.name+(m.restaurant?" · "+m.restaurant:""),m.id));
    let raf=0, revision=0;
    function preview() {
      const token=++revision;
      if(raf) cancelAnimationFrame(raf);
      raf=requestAnimationFrame(()=>{
        raf=0;
        if (!root.isConnected || token!==revision) return;
        const light=c.theme==="light" || (c.theme==="auto" && (window.Android.isDark ? !window.Android.isDark() : !matchMedia("(prefers-color-scheme: dark)").matches));
        stage.classList.toggle("frd-day",light);
        self(".frd-size").textContent = styles[c.style]+" · "+(c.style==="compact"?"4 × 1":"4 × 2");
        const desc=c.privacy ? "Amounts hidden" :
          ["kcal"].concat(c.metrics.slice(0,c.style==="compact"?1:3)).map(k=>{
            const v=measure(data,k,c.remaining);
            return v.label+' '+v.text+' '+v.unit;
          }).join(", ")+(c.remaining?" left":" eaten");
        stage.setAttribute("aria-label",styles[c.style]+" preview. "+desc);
        const web=()=>{
          if(!root.isConnected || token!==revision) return;
          stage.innerHTML=webPreview(c,data,light);
          updateIcons();
        };
        let uri="";
        try {
          if(window.Android && window.Android.previewWidget) {
            uri=window.Android.previewWidget(JSON.stringify(c),JSON.stringify(data));
          }
        } catch(e) { /* Use the local fallback. */ }
        if(typeof uri!=="string" || uri.indexOf("data:image/png;base64,")!==0) return web();
        const img=new Image();
        img.className="frd-art"; img.alt="";
        img.onload=()=>{ if(root.isConnected && token===revision) { stage.textContent=""; stage.appendChild(img); } };
        img.onerror=web;
        img.src=uri;
      });
    }
    function selected(){
      root.querySelectorAll("[data-frd-style]").forEach(b=>b.setAttribute("aria-pressed",String(c.style===b.dataset.frdStyle)));
      root.querySelectorAll("[data-frd-theme]").forEach(b=>b.setAttribute("aria-pressed",String(c.theme===b.dataset.frdTheme)));
      root.querySelectorAll("[data-frd-tally]").forEach(b=>b.setAttribute("aria-pressed",String(c.remaining===(b.dataset.frdTally==="left"))));
      slider.value=c.transparency;
      output.textContent=c.transparency+"%";
      self(".frd-quick").value=c.shortcut;
      const quick=c.shortcut==="quickFav", matched=meals.some(m=>m.id===c.favouriteId);
      self(".frd-favrow").hidden=!quick;
      lists.value=matched?c.favouriteId:"";
      const helper=self(".frd-quicksupport");
      helper.hidden=!quick;
      helper.textContent=!meals.length?"Bookmark a meal before choosing this shortcut.":!matched?"Choose a saved meal to enable this shortcut.":"The star opens this meal for review before logging.";
      self(".frd-save").disabled=quick&&!matched;
      root.querySelectorAll("[data-frd-flag]").forEach(b=>b.checked=!!c[b.dataset.frdFlag]);
      self(".frd-note").textContent=(target ? "Only widget "+target+" will change." : "These defaults apply when you add a widget.")+
        " Tap the FoodRings title on an installed widget to edit it. Resize it on your screen if the layout looks tight.";
      preview();
    }
    function nutrientsEditor() {
      const ed=self(".frd-edit");
      ed.innerHTML=c.metrics.slice(0,c.style==="compact"?1:3).map((k,i)=>{
        const color=c.colors[i];
        return '<div class="frd-metric"><div class="frd-mhead"><label>Position '+(i+1)+'<select data-frd-nutrient="'+i+'">'+options(nutrients,k)+'</select></label>'+
          '<label class="frd-hex"><span style="background:'+color+'"></span><input type="text" spellcheck="false" autocomplete="off" maxlength="7" aria-label="Hex colour for '+nutrients[k]+'" data-frd-hex="'+i+'" value="'+color+'"></label></div>'+
          '<div class="frd-palette" role="group" aria-label="'+nutrients[k]+' colour">'+swatches.map((v,j)=>
            button('<span style="background:'+v+'">'+(v===color?icon("check"):"")+'</span>',"tone",'data-frd-slot="'+i+'" data-frd-colour="'+v+'" aria-pressed="'+(v===color)+'" aria-label="'+shadeNames[j]+'"')).join("")+'</div></div>';
      }).join("");
      updateIcons();
    }
    root.addEventListener("click",e=>{
      const b=e.target.closest("button");
      if(!b || !root.contains(b)) return;
      const a=b.dataset;
      if(b.classList.contains("frd-back")) {cancel();return;}
      if(b.classList.contains("frd-save")) {save(target,clean(c));return;}
      if(b.classList.contains("frd-jump")) {root.scrollIntoView({block:"start"});return;}
      if(b.classList.contains("frd-reset")) {c=clean();nutrientsEditor();root.scrollIntoView({block:"start"});}
      if(a.frdStyle) {c.style=a.frdStyle;nutrientsEditor();}
      if(a.frdTheme) c.theme=a.frdTheme;
      if(a.frdTally) c.remaining=a.frdTally==="left";
      if(a.frdColour) {c.colors[+a.frdSlot]=a.frdColour;nutrientsEditor();}
      selected();
    });
    root.addEventListener("input",e=>{
      const b=e.target;
      if (b===slider) {
        c.transparency=Number(b.value); output.textContent=b.value+"%"; preview();
      } else if (b.hasAttribute("data-frd-hex")) {
        const v=b.value.replace(/^#?/,"#").toLowerCase();
        b.setAttribute("aria-invalid",String(!rgb(v)));
        if (rgb(v)) {
          c.colors[+b.dataset.frdHex]=v;
          b.parentNode.firstChild.style.background=v;
          b.closest(".frd-metric").querySelectorAll(".frd-tone").forEach(t=>{
            const active=t.dataset.frdColour===v;
            t.setAttribute("aria-pressed",String(active));
            t.firstChild.innerHTML=active?icon("check"):"";
          });
          updateIcons();
          preview();
        }
      }
    });
    root.addEventListener("change",e=>{
      const b=e.target,a=b.dataset;
      if(b===slider) return;
      if(a.frdFlag) c[a.frdFlag]=b.checked;
      if(b.classList.contains("frd-quick")) c.shortcut=b.value;
      if(b===lists) c.favouriteId=lists.value;
      if(b.closest(".frd-target")) {
        const next=Number(b.value);
        if(self(".frd-switchcheck")) self(".frd-switchcheck").remove();
        if(next===target) return;
        if (JSON.stringify(c)!==JSON.stringify(loadConfig(target))) {
          b.value=target;
          const p=self(".frd-target");
          const warning=document.createElement("div");
          warning.className="frd-switchcheck";
          warning.innerHTML='<span>Discard unsaved changes?</span>'+button("Keep editing","keep","")+button("Discard","discard","");
          p.after(warning);
          warning.querySelector(".frd-keep").onclick=()=>warning.remove();
          warning.querySelector(".frd-discard").onclick=()=>{
            target=next;b.value=next;c=loadConfig(target);warning.remove();nutrientsEditor();selected();
          };
          return;
        }
        target=next;c=loadConfig(target);nutrientsEditor();
      }
      if(b.hasAttribute("data-frd-nutrient")) {
        const i=+a.frdNutrient, old=c.metrics.indexOf(b.value);
        if(old>=0) c.metrics[old]=c.metrics[i];
        c.metrics[i]=b.value;nutrientsEditor();
      }
      if(b.hasAttribute("data-frd-hex")) {
        b.value=c.colors[+a.frdHex]; b.removeAttribute("aria-invalid");
      }
      selected();
    });
    nutrientsEditor();
    selected();
    window.scrollTo(0,0);
  };
})();
