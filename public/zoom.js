export const MAX_ZOOM=4;
export const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
export function constrainView(view,width,height){
 const scale=clamp(view.scale,1,MAX_ZOOM);
 if(scale===1)return {scale:1,x:0,y:0};
 const maxX=Math.max(0,width*(scale-1)/2),maxY=Math.max(0,height*(scale-1)/2);
 return {scale,x:clamp(view.x,-maxX,maxX)||0,y:clamp(view.y,-maxY,maxY)||0};
}
export function changeZoom(view,scale,width,height,anchorX=0,anchorY=0){
 scale=clamp(scale,1,MAX_ZOOM);
 const ratio=scale/view.scale;
 return constrainView({scale,x:anchorX+(view.x-anchorX)*ratio,y:anchorY+(view.y-anchorY)*ratio},width,height);
}
export function attachZoom(media,viewport,controls){
 let view={scale:1,x:0,y:0},pointers=new Map(),gesture=null;
 const make=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
 const out=make('output','1×');out.setAttribute('aria-live','polite');out.setAttribute('aria-label','Zoom digital actual');
 const btn=(text,name,fn)=>{const b=make('button',text);b.type='button';b.setAttribute('aria-label',name);b.onclick=fn;return b;};
 const minus=btn('−','Alejar cámara',()=>zoom(view.scale-.5)),plus=btn('+','Acercar cámara',()=>zoom(view.scale+.5));
 const reset=btn('1×','Restablecer zoom',()=>{view={scale:1,x:0,y:0};draw();});
 function draw(){
  view=constrainView(view,viewport.clientWidth,viewport.clientHeight);
  media.style.transform='translate('+view.x+'px,'+view.y+'px) scale('+view.scale+')';
  out.textContent=Number(view.scale.toFixed(1))+'×';minus.disabled=view.scale<=1;plus.disabled=view.scale>=MAX_ZOOM;
  viewport.classList.toggle('zoomed',view.scale>1);viewport.dataset.zoom=String(view.scale);
 }
 function zoom(scale,x=0,y=0){view=changeZoom(view,scale,viewport.clientWidth,viewport.clientHeight,x,y);draw();}
 function relative(e){const r=viewport.getBoundingClientRect();return {x:e.clientX-r.left-r.width/2,y:e.clientY-r.top-r.height/2};}
 function snapshot(){
  const pts=[...pointers.values()];
  if(pts.length===2)return {view:{...view},center:{x:(pts[0].x+pts[1].x)/2,y:(pts[0].y+pts[1].y)/2},distance:Math.max(1,Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y))};
  return pts.length===1?{view:{...view},center:pts[0]}:null;
 }
 viewport.onpointerdown=e=>{
  if(e.target!==media&&e.target!==viewport||e.pointerType==='mouse'&&e.button!==0||pointers.size>=2)return;
  pointers.set(e.pointerId,relative(e));gesture=snapshot();
  try{viewport.setPointerCapture(e.pointerId);}catch{}
 };
 viewport.onpointermove=e=>{
  if(!pointers.has(e.pointerId)||!gesture)return;
  pointers.set(e.pointerId,relative(e));const current=snapshot();
  if(pointers.size===2&&gesture.distance){
   const next=changeZoom(gesture.view,gesture.view.scale*current.distance/gesture.distance,viewport.clientWidth,viewport.clientHeight,gesture.center.x,gesture.center.y);
   view={...next,x:next.x+current.center.x-gesture.center.x,y:next.y+current.center.y-gesture.center.y};
  }else if(pointers.size===1){view={...gesture.view,x:gesture.view.x+current.center.x-gesture.center.x,y:gesture.view.y+current.center.y-gesture.center.y};}
  draw();
 };
 const end=e=>{pointers.delete(e.pointerId);gesture=snapshot();};
 viewport.onpointerup=viewport.onpointercancel=viewport.onlostpointercapture=end;
 viewport.addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();const at=relative(e);zoom(view.scale+(e.deltaY<0?.25:-.25),at.x,at.y);},{passive:false});
 controls.append(minus,out,plus,reset);draw();
 const observer=new ResizeObserver(draw);observer.observe(viewport);
 return ()=>observer.disconnect();
}
