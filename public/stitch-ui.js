// Temporary responsive workspace. Keep the original Stitch files intact for the
// next design pass; existing app controls retain their event handlers and media.
const element=(tag,text,cls)=>{
 const node=document.createElement(tag);
 if(text!==undefined)node.textContent=text;
 if(cls)node.className=cls;
 return node;
};
function action(label,fn,cls){
 const b=element('button',label,cls);b.type='button';b.onclick=fn;return b;
}
function workspace(root,kind,title){
 const host=element('div',undefined,'responsive-workspace');
 host.dataset.ui='responsive';host.dataset.kind=kind;
 if(title)host.append(element('h1',title,'workspace-title'));
 root.replaceChildren(host);return host;
}
export function renderStitchAuth(root,{form}){
 const host=workspace(root,'auth');host.append(form);
}
export function renderStitchStation(root,{name}){
 const children=[...root.children];
 const host=workspace(root,'station');
 host.append(...children);
 const hero=host.querySelector('.station-hero');
 if(name&&hero)hero.append(element('strong',name,'station-name'));
}

export function renderStitchDevices(root,{devices,ready,error,register,approve,retry,makePrimary,disable,configure,localId}){
 const host=workspace(root,'devices','Mis cámaras');
 const controls=element('div',undefined,'workspace-actions');controls.append(register,approve);host.append(controls);
 const list=element('div',undefined,'registered-list');host.append(list);
 if(!ready){const loader=element('div',undefined,'skeleton sk-video');loader.setAttribute('role','status');loader.setAttribute('aria-label','Cargando cámaras');list.append(loader);return;}
 if(error){list.append(element('p',error,'error'),retry);return;}
 if(!devices.length){list.append(stitchState('empty',{action:action('Registrar esta computadora',()=>register.click())}));return;}
 for(const d of devices){
  const row=element('article',undefined,'device registered-camera');row.dataset.deviceId=d.id;
  const title=element('div',undefined,'device-title');
  title.append(element('h2',d.name),element('span',d.online?'Disponible':d.enabled?'Sin conexión':'Deshabilitada',d.online?'presence online':'presence offline'));
  if(d.primary_audio)title.append(element('span','Voz principal','primary-receiver'));
  const last=d.last_seen_at?new Date(d.last_seen_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica'}):'Sin registro';
  title.append(element('p','Última conexión: '+last,'small'));
  const caps=element('div',undefined,'device-capabilities');
  for(const [label,available] of [['Video',d.video],['Micrófono',d.microphone],['Bocinas',d.speaker]])caps.append(element('span',label+(available?'':' · No disponible'),available?'capability-on':'capability-off'));
  title.append(caps);row.append(title);
  const actions=element('div',undefined,'actions');
  if(d.id===localId&&d.enabled)actions.append(configure(),configure('Renovar autorización'));
  if(!d.primary_audio&&d.speaker&&d.enabled)actions.append(makePrimary(d));
  if(d.enabled)actions.append(disable(d));
  if(actions.childElementCount)row.append(actions);
  list.append(row);
 }
}
const eventLabels={camara_disponible:'Cámara conectada',camara_desconectada:'Cámara desconectada',monitor_conectado:'Monitoreo iniciado',monitor_desconectado:'Monitoreo finalizado',credencial_renovada:'Credencial renovada',movimiento_detectado:'Movimiento detectado',sonido_detectado:'Sonido fuerte detectado'};
function eventGroup(type){return /movimiento|sonido/.test(type)?'detection':/monitor/.test(type)?'stream':/voz|talk/.test(type)?'voice':'system';}
const dateKey=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Costa_Rica',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
function selectField(id,label,values){
 const field=element('label',label),select=element('select');select.id=id;select.setAttribute('aria-label',label);
 for(const [value,title] of values){const option=element('option',title);option.value=value;select.append(option);}
 field.append(select);return {field,select};
}
export function renderStitchActivity(root,loadActivity){
 const host=workspace(root,'activity','Actividad');
 const filters=element('div',undefined,'activity-filters');
 const device=selectField('device-filters','Cámara',[['','Todas']]);
 const type=selectField('type-filter','Tipo de evento',[['all','Todos'],['voice','Comunicación de voz'],['stream','Monitoreo'],['system','Conexión y sistema'],['detection','Detección local']]);
 const date=selectField('date-filter','Fecha',[['all','Todos los registros'],['today','Hoy'],['yesterday','Ayer']]);
 filters.append(device.field,type.field,date.field);
 const count=element('p','Cargando eventos…','small');count.id='event-count';count.setAttribute('role','status');
 const timeline=element('div',undefined,'activity-timeline');timeline.id='timeline-list';timeline.setAttribute('aria-label','Línea temporal de eventos');host.append(filters,count,timeline);
 const loading=element('div',undefined,'skeleton sk-card');timeline.append(loading);
 let items=[];
 function paint(){
  if(!host.isConnected)return;
  const today=dateKey(new Date()),yesterday=dateKey(new Date(Date.now()-86400000));
  const shown=items.filter(i=>(!device.select.value||i.name===device.select.value)&&(type.select.value==='all'||eventGroup(i.event_type)===type.select.value)&&(date.select.value==='all'||dateKey(new Date(i.created_at))===(date.select.value==='today'?today:yesterday)));
  count.textContent=shown.length+' registros';timeline.replaceChildren();
  if(!shown.length){timeline.append(element('p','No hay eventos que coincidan con los filtros.','empty-message'));return;}
  for(const i of shown){
   const row=element('article',undefined,'activity-event'),copy=element('div',undefined,'event-copy');
   copy.append(element('strong',eventLabels[i.event_type]||i.event_type.replaceAll('_',' ')),element('span',i.name||'Dispositivo','small'));
   const time=element('time',new Date(i.created_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}),'small');time.dateTime=i.created_at;
   row.append(copy,time);timeline.append(row);
  }
 }
 for(const field of [device,type,date])field.select.onchange=paint;
 loadActivity().then(result=>{
  if(!host.isConnected)return;items=result;
  for(const name of [...new Set(items.map(i=>i.name).filter(Boolean))]){const opt=element('option',name);opt.value=name;device.select.append(opt);}
  paint();
 }).catch(e=>{if(!host.isConnected)return;count.textContent='No se pudo cargar la actividad';timeline.replaceChildren(element('p',e.message,'error'),action('Reintentar',()=>renderStitchActivity(root,loadActivity)));});
}

const settingsTitles=['General y notificaciones','Conexión y diagnóstico','Consumo de datos','Seguridad y cuenta'];
const settingsDescriptions=['Instalación, pantalla y avisos','Modo de conexión y diagnóstico técnico','Tráfico, estadísticas y TURN','Sesiones, contraseña y recuperación'];
const openSettings=new Set();
export function renderStitchSettings(root,groups,logout){
 const host=workspace(root,'settings','Ajustes');
 const list=element('div',undefined,'settings-categories');
 for(const [i,group] of groups.entries()){
  const section=element('details',undefined,'settings-category');section.open=openSettings.has(i);
  const summary=element('summary'),copy=element('span',undefined,'settings-category-copy');copy.append(element('strong',settingsTitles[i]),element('small',settingsDescriptions[i]));summary.append(copy);
  const content=element('div',undefined,'settings-content');content.append(...group);
  section.append(summary,content);section.addEventListener('toggle',()=>{if(section.open)openSettings.add(i);else openSettings.delete(i);});list.append(section);
 }
 host.append(list,logout);
}
export function renderStitchLive(root,{multi,toggle}){
 const toolbar=root.querySelector('.toolbar'),summary=root.querySelector('.overview'),layout=root.querySelector('.live-layout');
 const host=workspace(root,multi?'multi':'live',multi?'Multicámara':'En vivo');
 toolbar.append(toggle);toggle.setAttribute('aria-pressed',String(multi));
 host.append(toolbar,summary,layout);
}
export function styleStitchTile(tile){
 // The native select is the sole quality control; keep the same video and
 // controls when switching layout or resizing.
 tile.classList.add('responsive-stream');
}
export function styleStitchLiveCamera(row){row.classList.add('responsive-camera');}
export function styleStitchLoading(node){node.setAttribute('role','status');}
export function stitchState(kind,{name='',message='',action:control}={}){
 const titles={loading:'Cargando…',reconnect:'Reconectando con '+name+'…',mic:'Permiso de micrófono necesario',offline:name+' · Sin conexión',expiry:'Renueva la autorización local',empty:'Aún no hay cámaras'};
 const defaults={mic:'Permite el acceso al micrófono en tu navegador para hablar.',empty:'Registra una computadora para empezar a monitorear.'};
 const card=element('div',undefined,'responsive-state');card.dataset.stitchState=kind;
 card.append(element('h3',titles[kind]||'Estado de conexión'));
 if(message||defaults[kind])card.append(element('p',message||defaults[kind],'small'));
 if(control)card.append(control);
 return card;
}
export function showStitchMicPermission(root,retry){
 const host=root.querySelector('.voice-panel')||root;
 host.querySelector('[data-stitch-state="mic"]')?.remove();
 const card=stitchState('mic',{action:retry});card.setAttribute('role','alert');host.append(card);
}
export function applyStitchNavigation(nav){
 // The application's SVG icons, labels and handlers already provide the
 // accessible navigation, independent of viewport or template markup.
 nav.id='stitch-nav';
}
