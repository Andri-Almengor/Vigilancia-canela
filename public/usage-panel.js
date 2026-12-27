import {api} from './rtc.js';
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const format=n=>n>=1e9?(n/1e9).toFixed(2)+' GB':n>=1e6?(n/1e6).toFixed(2)+' MB':n>=1e3?(n/1e3).toFixed(1)+' KB':n+' B';
export function createUsagePanel(devices){
 const panel=make('section',undefined,'panel usage-report'),controls=make('div',undefined,'usage-filters'),period=make('select'),device=make('select'),content=make('div',undefined,'usage-content');
 panel.append(make('h2','Estadísticas de consumo'),make('p','Tráfico medido en los monitores, no facturación del proveedor.'),controls,content);
 for(const [value,label] of [['today','Hoy'],['week','Últimos 7 días'],['month','Mes actual']]){const option=make('option',label);option.value=value;period.append(option);}
 period.value='week';period.setAttribute('aria-label','Período de consumo');
 const all=make('option','Todas las cámaras');all.value='';device.append(all);
 for(const d of devices){const option=make('option',d.name);option.value=d.id;device.append(option);}
 device.setAttribute('aria-label','Cámara para consumo');
 const reload=make('button','Actualizar');reload.type='button';controls.append(period,device,reload);
 let generation=0;
 async function refresh(){
  const current=++generation;content.replaceChildren();content.setAttribute('aria-busy','true');
  const loading=make('div',undefined,'skeleton sk-card');content.append(loading);
  try{
   const result=await api('/usage/report?'+new URLSearchParams({period:period.value,...(device.value?{device:device.value}:{})}));
   if(current!==generation||!panel.isConnected)return;
   content.replaceChildren();
   const totals=result.totals,summary=make('div',undefined,'usage-summary');
   for(const [label,value] of [['Total',totals.total],['Recibido',totals.received],['Enviado',totals.sent]]){const block=make('div');block.append(make('span',label),make('strong',format(value)));summary.append(block);}
   content.append(summary);
   const route=make('div',undefined,'usage-routes');
   for(const [label,key,cls] of [['Directa','direct','route-direct'],['TURN','relay','route-relay'],['Sin identificar','unknown','route-unknown']]){
    const row=make('div',undefined,'usage-route'),dot=make('span',undefined,'usage-dot '+cls);row.append(dot,make('span',label),make('strong',format(totals[key])));route.append(row);
   }
   const stack=make('div',undefined,'usage-stack');stack.setAttribute('aria-hidden','true');
   for(const [key,cls] of [['direct','route-direct'],['relay','route-relay'],['unknown','route-unknown']])if(totals[key]>0){const segment=make('span',undefined,cls);segment.style.flexGrow=String(totals[key]);stack.append(segment);}
   content.append(stack,route,make('h3','Consumo por día'));
   const chart=make('div',undefined,'usage-chart'),max=Math.max(1,...result.days.map(d=>d.total));
   for(const d of result.days){const col=make('div',undefined,'usage-day'),bar=make('div',undefined,'usage-bar'),fill=make('span');fill.style.height=(d.total/max*100)+'%';bar.append(fill);const name=d.day.slice(5).split('-').reverse().join('/');col.append(bar,make('small',name));col.title=name+' · '+format(d.total);chart.append(col);}
   chart.setAttribute('aria-hidden','true');content.append(chart);
   const detail=make('details'),heading=make('summary','Valores diarios');detail.append(heading);
   for(const d of result.days){const row=make('div',undefined,'usage-table-row');row.append(make('span',d.day),make('strong',format(d.total)));detail.append(row);}
   content.append(detail,make('h3','Consumo por cámara'));
   if(!result.devices.length)content.append(make('p','Todavía no hay tráfico registrado en este período.'));
   for(const d of result.devices){const row=make('div',undefined,'usage-table-row');row.append(make('span',d.name),make('strong',format(d.total)));content.append(row);}
   content.append(make('p','Días en hora de Costa Rica. Los datos se atribuyen al momento de recibir cada reporte; los históricos anteriores a esta versión se asignan al último reporte. Una desconexión puede perder los últimos segundos de medición. TURN es una estimación, no un límite de facturación.','small'));
  }catch(error){if(current===generation)content.replaceChildren(make('p',error.message,'error'));}
  finally{if(current===generation)content.setAttribute('aria-busy','false');}
 }
 period.onchange=device.onchange=reload.onclick=refresh;
 queueMicrotask(refresh);
 return panel;
}
