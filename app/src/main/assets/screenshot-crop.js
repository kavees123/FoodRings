/* A selection in normalized image coordinates. Android reads just this rectangle.
   The preview stays in memory. The original gallery image never changes. */
(function(root){
 'use strict';
 function bind(frame,box){
  const outline=frame.querySelector('.shotRegion');
  const fit=(v,a,b)=>Math.min(b,Math.max(a,v));
  const redraw=()=>{
   const [l,t,r,b]=box;
   Object.assign(outline.style,{left:l*100+'%',top:t*100+'%',width:(r-l)*100+'%',height:(b-t)*100+'%'});
   const detail=document.getElementById('shotStatus');
   if(detail)detail.textContent=l===0&&t===0&&r===1&&b===1?'Full screenshot':Math.round((r-l)*100)+'% wide · '+Math.round((b-t)*100)+'% high';
  };
  function adjust(initial,dir,dx,dy){
   let [l,t,r,b]=initial;
   const minW=Math.min(.35,54/Math.max(1,frame.clientWidth));
   const minH=Math.min(.35,54/Math.max(1,frame.clientHeight));
   if(dir==='move'){
    const x=fit(dx,-l,1-r), y=fit(dy,-t,1-b);l+=x;r+=x;t+=y;b+=y
   }else{
    if(dir.includes('w'))l=fit(l+dx,0,r-minW);
    if(dir.includes('e'))r=fit(r+dx,l+minW,1);
    if(dir.includes('n'))t=fit(t+dy,0,b-minH);
    if(dir.includes('s'))b=fit(b+dy,t+minH,1);
   }
   box.splice(0,4,...[l,t,r,b].map(v=>fit(v,0,1)));redraw()
  }
  let drag=null;
  frame.onpointerdown=e=>{
   if(drag||!e.isPrimary)return;
   const dir=e.target.closest('[data-edge]')?.dataset.edge;
   if(!dir)return;
   e.preventDefault();
   drag={id:e.pointerId,dir,start:box.slice(),x:e.clientX,y:e.clientY,rect:frame.getBoundingClientRect()};
   frame.setPointerCapture(drag.id);
  };
  frame.onpointermove=e=>{
   if(!drag||e.pointerId!==drag.id)return;
   adjust(drag.start,drag.dir,(e.clientX-drag.x)/drag.rect.width,(e.clientY-drag.y)/drag.rect.height);
  };
  frame.onpointercancel=frame.onpointerup=frame.onlostpointercapture=e=>{if(e.pointerId===drag?.id)drag=null};
  frame.onkeydown=e=>{
   const dir=e.target.dataset.edge;
   if(!dir||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
   e.preventDefault();
   const delta=e.shiftKey ? .05 : .01;
   adjust(box.slice(),dir,e.key==='ArrowLeft'?-delta:e.key==='ArrowRight'?delta:0,
        e.key==='ArrowUp'?-delta:e.key==='ArrowDown'?delta:0);
  };
  document.getElementById('resetShot').onclick=()=>{box.splice(0,4,0,0,1,1);redraw()};
  redraw();
 }
 root.ScreenshotCrop={bind};
})(window);
