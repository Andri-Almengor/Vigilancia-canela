import {templates} from './stitch-generated/templates.js';
const narrow=()=>matchMedia('(max-width: 767px)').matches;
function mount(name,kind){
 const source=templates[name];if(!source)throw Error('Missing Stitch screen '+name);
 const wrapper=document.createElement('div');wrapper.id='stitch-view';wrapper.dataset.kind=kind;wrapper.dataset.stitchSource=name;wrapper.className='dark';
 const body=document.createElement('div');body.className='stitch-body '+source.classes;body.innerHTML=source.html;wrapper.append(body);
 return {wrapper,body};
}
function moveStyled(real,slot){
 if(!real||!slot)throw Error('Stitch control slot missing');
 real.className=slot.className;
 if(slot.id)real.id=slot.id;
 slot.replaceWith(real);return real;
}
function art(body){
 for(const image of body.querySelectorAll('img')){
  if(/logotipo|^Vigilancia Canela$/i.test(image.alt))continue;
  const frame=image.parentElement;frame.classList.add('stitch-private-art');image.alt='Logotipo de Vigilancia Canela';
  for(const badge of frame.querySelectorAll('div'))if(/Sala · Cámara 01/.test(badge.textContent))badge.remove();
 }
 for(const node of body.querySelectorAll('footer span,footer p'))if(/v2\.4/.test(node.textContent)&&!node.querySelector('span'))node.textContent=node.textContent.replace(/\s*·?\s*v2\.4/,'');
 for(const node of body.querySelectorAll('p,span'))if(!node.children.length&&/cifrada de extremo a extremo/i.test(node.textContent))node.textContent='Monitoreo privado';
}
export function renderStitchAuth(root,{setup,setupConfigured,form,user,password,token,submit,reveal,recover,pair}){
 const name=setup?(narrow()?'configuraci_n_inicial_m_vil':'configuraci_n_inicial'):(narrow()?'inicio_de_sesi_n_m_vil':'inicio_de_sesi_n');
 const {wrapper,body}=mount(name,'auth');art(body);
 const target=body.querySelector('form'),fields=target.querySelectorAll('input');
 const originalSubmit=target.querySelector('button[type=submit]'),originalToggle=target.querySelector('button[type=button]');
 if(fields.length!==(setup?3:2)||!originalSubmit||!originalToggle)throw Error('Unexpected Stitch authentication markup');
 moveStyled(user,fields[0]);moveStyled(password,fields[1]);if(setup)moveStyled(token,fields[2]);
 moveStyled(submit,originalSubmit);
 originalToggle.onclick=()=>{reveal.click();originalToggle.setAttribute('aria-label',password.type==='password'?'Mostrar contraseña':'Ocultar contraseña');const icon=originalToggle.querySelector('.material-symbols-outlined');if(icon)icon.textContent=password.type==='password'?'visibility':'visibility_off';};
 target.onsubmit=form.onsubmit;target.removeAttribute('novalidate');
 if(setup){
  const hint=token.parentElement.parentElement.querySelector('p')||token.parentElement.querySelector('p');if(hint)hint.textContent='Copia el valor de SETUP_TOKEN de Render, sin comillas.';
  if(!setupConfigured){const warning=document.createElement('p');warning.className='stitch-feedback';warning.textContent='El servidor no tiene un SETUP_TOKEN válido. Configúralo en Render y vuelve a desplegar.';target.prepend(warning);}
 }else{
  const anchor=target.querySelector('a');if(anchor)anchor.onclick=e=>{e.preventDefault();recover.click();};
  const actions=document.createElement('div');actions.className='stitch-extra-actions';if(!anchor)actions.append(recover);actions.append(pair);target.append(actions);
 }
 root.replaceChildren(wrapper);
}
export function renderStitchStation(root,{name}){
 const active=root.querySelector('.station-state:not(.detection-panel)'),detector=root.querySelector('.detection-panel');if(!active)return;
 const {wrapper,body}=mount(narrow()?'modo_c_mara_estaci_n_activa_m_vil':'modo_c_mara_estaci_n_activa','station');
 const main=body.querySelector('main'),status=active.querySelector('#camera-state');
 const badge=body.querySelector('#status-text')||[...main.querySelectorAll('div')].find(n=>n.textContent.trim()==='Disponible, esperando conexión');
 const sections=main.querySelectorAll('section'),card=narrow()?sections[1]:sections[0];
 if(!badge||!card||!status)return;
 if(badge.id==='status-text'){status.className+=' '+badge.className;badge.replaceWith(status);}else{badge.replaceChildren(status);}
 status.classList.add('station-status-text');
 const deviceName=[...card.querySelectorAll('span')].find(n=>n.textContent.trim()==='Habitación de Canela');if(deviceName)deviceName.textContent=name||'Esta estación';
 const details=document.createElement('div');details.className='stitch-state-details';
 for(const id of ['voice-state','voice-details','station-recovery'])details.append(active.querySelector('#'+id));
 const firstRow=card.firstElementChild;[...firstRow.querySelectorAll('span')].find(n=>/transmisiones activas/.test(n.textContent))?.remove();
 const persistence=document.createElement('p');persistence.textContent='Modo cámara guardado: se restaurará automáticamente cuando vuelva el servidor, mientras la autorización siga vigente.';persistence.className='small';details.append(persistence);
 card.replaceChildren(firstRow,details);
 const originalButtons=[...main.querySelectorAll('button')];
 for(const label of ['Habilitar audio','Probar bocinas','Detener modo cámara']){
  const slot=originalButtons.find(n=>n.textContent.includes(label)),real=[...active.querySelectorAll('button')].find(n=>n.textContent===label);
  if(slot&&real){const icon=slot.querySelector('.material-symbols-outlined')?.cloneNode(true);moveStyled(real,slot);if(icon){icon.setAttribute('aria-hidden','true');real.prepend(icon);}}
  else slot?.remove();
 }
 if(detector)body.append(detector);root.replaceChildren(wrapper);
}

function workspace(name,kind){
 const {wrapper,body}=mount(name,kind),main=body.querySelector('main');
 if(!main)throw Error('Missing Stitch workspace '+name);
 // Navigation and connection indicators remain under the authenticated application's control.
 body.replaceChildren(main);body.className='stitch-body';
 main.classList.add('stitch-workspace');
 return {wrapper,main};
}
const byText=(nodes,text)=>[...nodes].find(n=>n.textContent.trim()===text);
const set=(node,value)=>{if(node)node.textContent=value;};
function labeledButton(real,slot){
 if(!slot||!real)return;
 const icon=slot.querySelector('.material-symbols-outlined')?.cloneNode(true);
 real.className=slot.className;real.removeAttribute('onclick');
 if(icon){icon.setAttribute('aria-hidden','true');real.prepend(icon);}
 slot.replaceWith(real);
}
export function renderStitchDevices(root,{devices,ready,error,register,approve,retry,makePrimary,disable,configure,localId}){
 const mobile=narrow(),{wrapper,main}=workspace(mobile?'mis_c_maras_m_vil':'mis_c_maras_escritorio','devices');
 const sample=main.querySelector('article'),list=sample.parentElement;
 const header=main.firstElementChild,cta=header.querySelector('button');
 labeledButton(register,cta);approve.className=register.className;approve.classList.add('stitch-secondary-action');header.append(approve);
 list.replaceChildren();
 if(!ready){const loader=document.createElement('div');loader.className='skeleton sk-video';loader.setAttribute('role','status');loader.setAttribute('aria-label','Cargando cámaras');list.append(loader);}
 else if(error){const message=document.createElement('p');message.textContent=error;message.className='error';list.append(message,retry);}
 else if(!devices.length){list.append(specialCard('empty',register.cloneNode(true),()=>register.click()));}
 else for(const d of devices){
  const row=sample.cloneNode(true);row.dataset.deviceId=d.id;
  set(row.querySelector('h2'),d.name);
  const badge=[...row.querySelectorAll('span,div')].find(n=>n.textContent.trim()==='Receptor principal de voz'&&n.querySelector('.material-symbols-outlined,span'));
  if(badge&&!d.primary_audio)badge.remove();
  if(d.primary_audio){const h=row.querySelector('h2');const tag=document.createElement('span');tag.className='sr-only';tag.textContent='Voz principal';h.append(tag);}
  const state=d.online?'Disponible':d.enabled?'Sin conexión':'Deshabilitada';
  const last=d.last_seen_at?new Date(d.last_seen_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica'}):'Sin registro de conexión';
  if(mobile){
   const status=row.children[1];status.replaceChildren();
   const value=document.createElement('span');value.textContent=state+' · '+last;value.className=d.online?'text-primary':'text-text-secondary';status.append(value);
   const dot=row.querySelector('[title="En línea"]');if(dot){dot.title=state;dot.classList.toggle('bg-primary-container',!!d.online);dot.classList.toggle('bg-border-subtle',!d.online);}
  }else{
   const status=row.querySelector('h2').parentElement.nextElementSibling;status.replaceChildren();
   const value=document.createElement('span');value.textContent=state;value.className=d.online?'text-primary':'text-text-secondary';
   const time=document.createElement('span');time.textContent='Última conexión: '+last;status.append(value,time);
  }
  for(const [icon,available] of [['videocam',d.video],['mic',d.microphone],['volume_up',d.speaker]])for(const glyph of row.querySelectorAll('.material-symbols-outlined'))if(glyph.textContent.trim()===icon){glyph.parentElement.classList.toggle('opacity-60',!available);if(!available){glyph.classList.remove('text-primary','text-primary-container');glyph.classList.add('text-text-secondary');glyph.parentElement.append(document.createTextNode(' · No disponible'));}}
  const buttons=[...row.querySelectorAll('button')];
  const config=buttons.find(b=>b.textContent.includes('Configurar modo cámara'));
  if(config){if(d.id===localId)labeledButton(configure(),config);else config.remove();}
  const principal=buttons.find(b=>b.textContent.includes('Receptor principal activo'));
  if(principal&&!d.primary_audio){if(d.speaker&&d.enabled)labeledButton(makePrimary(d),principal);else principal.remove();}
  const renew=buttons.find(b=>b.textContent.includes('Renovar'));if(renew){if(d.id===localId)labeledButton(configure('Renovar autorización'),renew);else renew.remove();}
  const deactivate=buttons.find(b=>b.textContent.includes('Deshabilitar'));if(deactivate){if(d.enabled)labeledButton(disable(d),deactivate);else deactivate.remove();}
  list.append(row);
 }
 root.replaceChildren(wrapper);
}
const eventLabels={camara_disponible:'Cámara conectada',camara_desconectada:'Cámara desconectada',monitor_conectado:'Monitoreo iniciado',monitor_desconectado:'Monitoreo finalizado',credencial_renovada:'Credencial renovada',movimiento_detectado:'Movimiento detectado',sonido_detectado:'Sonido fuerte detectado'};
function eventGroup(type){return /movimiento|sonido/.test(type)?'detection':/monitor/.test(type)?'stream':/voz|talk/.test(type)?'voice':'system';}
function eventIcon(type){return /movimiento/.test(type)?'directions_run':/sonido|voz|talk/.test(type)?'mic':/monitor/.test(type)?'videocam':/credencial/.test(type)?'verified_user':'wifi';}
const dateKey=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Costa_Rica',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
export function renderStitchActivity(root,loadActivity){
 const mobile=narrow(),{wrapper,main}=workspace(mobile?'actividad_m_vil':'actividad_escritorio','activity');
 const filters=main.querySelector('#device-filters'),chips=[...filters.querySelectorAll('button')],timeline=main.querySelector('#timeline-list')||main.querySelector('[aria-label="Línea temporal de eventos"]'),sample=timeline.querySelector('article'),count=main.querySelector('#event-count');
 const empty=main.querySelector('#empty-state');if(empty)empty.remove();
 // The original demo's "future features" is obsolete; real detection events now appear in the timeline.
 if(mobile)main.lastElementChild?.remove();else main.querySelector('aside[aria-label="Funciones futuras"]')?.remove();
 if(!mobile)timeline.parentElement.classList.replace('lg:col-span-8','lg:col-span-12');
 const types=[['all','Todos los eventos'],['voice','Comunicación de voz'],['stream','Monitoreo'],['system','Conexión y sistema'],['detection','Detección local']];
 const dates=[['all','Todos los registros disponibles'],['today','Hoy'],['yesterday','Ayer']];
 function selector(id,label,values){
  let s=main.querySelector('#'+id);
  if(!s){s=document.createElement('select');s.id=id;s.className='min-h-[44px] px-3 rounded-xl bg-surface-secondary border border-border-subtle text-text-primary font-label-md text-label-md';}
  s.setAttribute('aria-label',label);s.replaceChildren();
  for(const [v,t] of values){const opt=document.createElement('option');opt.value=v;opt.textContent=t;s.append(opt);}return s;
 }
 const type=selector('type-filter','Tipo de evento',types),date=selector('date-filter','Fecha',dates);
 if(mobile)filters.nextElementSibling.replaceChildren(type,date);
 filters.replaceChildren();timeline.querySelectorAll('article').forEach(n=>n.remove());root.replaceChildren(wrapper);
 const loading=document.createElement('div');loading.className='skeleton sk-video';loading.setAttribute('role','status');loading.setAttribute('aria-label','Cargando eventos');timeline.append(loading);
 const dateToday=dateKey(new Date()),dateYesterday=dateKey(new Date(Date.now()-86400000));
 let selected='',items=[];
 function paint(){
  if(!wrapper.isConnected)return;
  timeline.querySelectorAll('article,.stitch-activity-message').forEach(n=>n.remove());
  const shown=items.filter(i=>(!selected||i.name===selected)&&(type.value==='all'||eventGroup(i.event_type)===type.value)&&(date.value==='all'||dateKey(new Date(i.created_at))===(date.value==='today'?dateToday:dateYesterday)));
  set(count,shown.length+' registros');
  if(!shown.length){const msg=document.createElement('p');msg.className='stitch-activity-message text-text-secondary';msg.textContent='No hay eventos que coincidan con los filtros seleccionados.';timeline.append(msg);}
  for(const i of shown){
   const row=sample.cloneNode(true);row.removeAttribute('data-device');row.removeAttribute('data-date');row.removeAttribute('data-type');
   set(row.querySelector('h2,h3'),eventLabels[i.event_type]||i.event_type.replaceAll('_',' '));set(row.querySelector('p'),i.name||'Dispositivo');set(row.querySelector('.material-symbols-outlined'),eventIcon(i.event_type));
   const time=row.querySelector('time')||row.lastElementChild;set(time,new Date(i.created_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}));timeline.append(row);
  }
 }
 type.onchange=date.onchange=paint;
 loadActivity().then(result=>{
  if(!wrapper.isConnected)return;loading.remove();items=result;
  const names=[...new Set(items.map(i=>i.name).filter(Boolean))];
  for(const name of ['',...names]){
   const chip=chips[0].cloneNode(true);chip.textContent=name||'Todas';chip.removeAttribute('data-device');chip.removeAttribute('data-filter');chip.onclick=()=>{selected=name;for(const b of filters.children){b.className=b===chip?chips[0].className:chips[1].className;b.setAttribute('aria-pressed',String(b===chip));}paint();};chip.className=name?chips[1].className:chips[0].className;chip.setAttribute('aria-pressed',String(!name));filters.append(chip);
  }paint();
 }).catch(e=>{loading.remove();const message=document.createElement('p');message.className='error';message.textContent=e.message;timeline.append(message);});
}
function specialCard(kind,action,callback){
 const name=narrow()?'estados_especiales_y_carga_m_vil':'estados_especiales_y_carga_escritorio';
 const {body}=mount(name,'special'),sections=body.querySelectorAll('main section'),index={loading:0,reconnect:1,mic:2,offline:3,expiry:4,empty:5}[kind];
 const card=sections[index].cloneNode(true);
 if(action){const slot=card.querySelector('button');if(slot){if(callback)action.onclick=callback;labeledButton(action,slot);}}
 return card;
}
export function renderStitchSettings(root,groups,logout){
 const {wrapper,main}=workspace(narrow()?'ajustes_y_consumo_de_datos_m_vil':'ajustes_y_consumo_de_datos_escritorio','settings');
 const sections=[...main.querySelectorAll('section')].slice(0,4);
 if(sections.length!==4)throw Error('Missing Stitch settings groups');
 for(let i=0;i<4;i++){
  const section=sections[i],heading=section.querySelector('h2');section.replaceChildren(heading);
  const content=document.createElement('div');content.className='stitch-real-settings';content.append(...groups[i]);section.append(content);
 }
 const originalLogout=[...main.querySelectorAll('button')].find(b=>b.textContent.includes('Cerrar sesión'));
 if(originalLogout)labeledButton(logout,originalLogout);else main.append(logout);
 root.replaceChildren(wrapper);
}

function originalSection(name){
 const {body}=mount(name,'fragment');return body.querySelector('main');
}
function liveSource(multi=false){return (multi?'multic_mara_y_calidad':'en_vivo')+(narrow()?'_m_vil':'_escritorio');}
export function renderStitchLive(root,{multi,toggle}){
 const mobile=narrow(),name=liveSource(multi),{wrapper,main}=workspace(name,multi?'multi':'live');
 const player=root.querySelector('.player-column'),voice=root.querySelector('.voice-panel'),cams=root.querySelector('.camera-list'),tools=root.querySelector('.toolbar'),summary=root.querySelector('.overview');
 const talk=voice.querySelector('#talk-button'),prepare=voice.querySelector('.prepare-mic'),target=voice.querySelector('#voice-target'),tap=voice.querySelector('.tap-talk'),progress=voice.querySelector('#voice-progress');
 const liveMain=multi?originalSection(liveSource()):main;
 const originalSections=[...liveMain.querySelectorAll(':scope > section')];
 // Exact mobile voice card, with all interactive elements retained from the live application.
 if(mobile){
  const voiceSection=originalSections[2],slot=voiceSection.querySelector('#btn-ptt'),prepSlot=voiceSection.querySelector('#btn-prep-mic');
  const card=slot.closest('.bg-surface-secondary'),targetSlot=voiceSection.querySelector('#voice-receptor').parentElement;
  target.className=targetSlot.className;targetSlot.replaceWith(target);
  const caption=voiceSection.querySelector('#ptt-title');caption.removeAttribute('id');caption.textContent='Mantén pulsado para hablar';
  talk.className+=' '+slot.className;slot.replaceWith(talk);
  labeledButton(prepare,prepSlot);card.append(tap,progress);
  voice.replaceChildren(voiceSection);voice.classList.remove('panel');voice.classList.add('stitch-voice-host');
 }
 const display=player.querySelector('#streams');display.classList.add('stitch-streams');
 const title=main.querySelector('h1')||document.createElement('h1');title.textContent=multi?'Multicámara':'En vivo';
 if(!title.className)title.className='font-headline-sm text-headline-sm text-text-primary';
 const heading=title.parentElement&&title.parentElement.querySelector('p')?title.parentElement:document.createElement('div');
 if(!heading.contains(title))heading.append(title);
 for(const p of heading.querySelectorAll('p'))p.textContent='Monitoreo privado en tiempo real.';
 const layout=mobile?main:main.querySelector('section.lg\\:col-span-9')?.parentElement||main.querySelector(':scope > section');
 // Keep only original structural containers, never the prototype video, captions or actions.
 if(!mobile&&!multi&&layout&&layout!==main){
  const primary=layout.querySelector('section'),secondary=layout.querySelector('aside');
  if(primary&&secondary){primary.replaceChildren(player,voice);secondary.replaceChildren(cams);main.replaceChildren(heading,tools,summary,layout);}
  else main.replaceChildren(heading,tools,summary,player,cams,voice);
 }else if(!mobile&&multi&&layout&&layout!==main){
  const first=layout.firstElementChild,second=first.nextElementSibling;
  if(first&&second){first.replaceChildren(player);second.replaceChildren(cams);main.replaceChildren(heading,tools,summary,layout,voice);}
  else main.replaceChildren(heading,tools,summary,player,cams,voice);
 }else{
  const primary=multi?main.querySelector('section'):originalSections[0];
  const secondary=multi?primary.nextElementSibling:originalSections[1];
  primary.replaceChildren(player);primary.classList.remove('aspect-video','overflow-hidden','group','relative');primary.classList.add('stitch-player-host');
  secondary.replaceChildren(cams);secondary.classList.remove('flex','items-center','justify-between');secondary.classList.add('stitch-camera-host');
  main.replaceChildren(heading,tools,summary,primary,secondary,voice);
 }
 tools.append(toggle);root.replaceChildren(wrapper);
}
export function styleStitchTile(tile,multi=false){
 const viewport=tile.querySelector('.video-viewport'),body=tile.querySelector('.body'),viewer=tile.querySelector('.video-viewer');
 if(!viewport||!viewer||!body)return;
 const mobile=narrow(),live=originalSection(liveSource()),prototype=mobile?live.querySelector('section'):live.querySelector('#player-container');
 const frameClasses=prototype.className;viewport.classList.add(...frameClasses.split(/\s+/).filter(Boolean));
 viewport.classList.remove('overflow-hidden');viewport.classList.add('stitch-video-frame');
 const actualOverlay=viewport.querySelector('.video-overlay'),realBadge=actualOverlay.querySelector('.video-live-badge'),realMeta=actualOverlay.querySelector('.video-overlay-meta');
 const badgeSample=[...prototype.querySelectorAll('span')].find(n=>n.textContent.trim()==='EN VIVO');
 const metaSample=mobile?prototype.querySelector('#active-camera-label'):[...prototype.querySelectorAll('span')].find(n=>n.textContent.trim()==='Habitación de Canela');
 if(badgeSample&&metaSample){
  const badgeFrame=badgeSample.parentElement.cloneNode(true);badgeFrame.querySelectorAll('span').forEach(n=>{if(n.textContent.trim()==='EN VIVO'){realBadge.className+=' '+n.className;n.replaceWith(realBadge);}else n.remove();});
  const metaFrame=metaSample.parentElement.cloneNode(false);realMeta.className+=' '+metaSample.className;metaFrame.append(realMeta);
  actualOverlay.replaceChildren(badgeFrame,metaFrame);
 }
 const controls=body.querySelector('.actions'),listen=[...controls.querySelectorAll('button')].find(b=>b.textContent==='Escuchar'),stop=[...controls.querySelectorAll('button')].find(b=>b.textContent==='Detener'),voice=viewer.querySelector('.video-voice-shortcut'),zoom=viewer.querySelector('.zoom-controls');
 const listenSlot=prototype.querySelector(mobile?'#btn-audio':'#listen-btn'),stopSlot=prototype.querySelector(mobile?'#btn-stop':'#stop-stream-btn'),talkSlot=prototype.querySelector('#talk-btn');
 if(listen&&listenSlot)listen.classList.add(...listenSlot.className.split(/\s+/).filter(Boolean));
 if(stop&&stopSlot)stop.classList.add(...stopSlot.className.split(/\s+/).filter(Boolean));
 if(voice&&talkSlot)voice.classList.add(...talkSlot.className.split(/\s+/).filter(Boolean));
 const quality=controls.querySelector('.quality-control');
 if(quality){const select=quality.querySelector('select');const panel=makeQualityPanel(select);quality.append(panel);}
 if(zoom)zoom.classList.add('stitch-zoom-controls');
}
function makeQualityPanel(select){
 const mobile=narrow(),name=liveSource(true),{body}=mount(name,'quality'),sample=mobile?body.querySelector('.quality-option')?.closest('[role="radiogroup"]')||body.querySelector('.quality-option')?.parentElement:body.querySelector('#quality-panel [role="radiogroup"]');
 const sourceOptions=[...body.querySelectorAll('.quality-option')];
 const details=document.createElement('details');details.className='stitch-quality-details';
 const summary=document.createElement('summary');summary.textContent='Calidad de transmisión';details.append(summary);
 const list=sample?.cloneNode(false)||document.createElement('div');list.removeAttribute('id');list.setAttribute('role','group');list.setAttribute('aria-label','Perfiles de calidad');
 const entries=[...select.options];
 for(const opt of entries){
  const match=sourceOptions.find(n=>opt.value==='auto'?n.textContent.includes('Automática'):n.textContent.includes(opt.value+'p'));
  const node=(match||sourceOptions[0]).cloneNode(true);node.removeAttribute('id');node.removeAttribute('data-quality');node.removeAttribute('data-pill');node.type='button';
  if(!match)node.textContent=opt.textContent;node.dataset.profile=opt.value;
  node.onclick=()=>{select.value=opt.value;select.dispatchEvent(new Event('change'));details.open=false;paint();};list.append(node);
 }
 function paint(){for(const node of list.querySelectorAll('button')){const selected=node.dataset.profile===select.value;node.setAttribute('aria-pressed',String(selected));node.classList.toggle('stitch-quality-selected',selected);const icon=node.querySelector('.check-icon');if(icon)icon.textContent=selected?'check_circle':'radio_button_unchecked';}}
 select.addEventListener('change',paint);paint();details.append(list);return details;
}
export function styleStitchLiveCamera(row,multi=false){
 const mobile=narrow(),main=originalSection(liveSource(multi)),sample=multi?(mobile?main.querySelectorAll('section')[1]:main.querySelector('section').children[1]):(mobile?main.querySelector('.cam-pill'):main.querySelector('aside').firstElementChild);
 if(!sample)return;
 if(!mobile||multi)row.classList.add(...sample.className.split(/\s+/).filter(Boolean));
 else row.classList.add('stitch-camera-pill');
}
export function styleStitchLoading(node){
 const {body}=mount(narrow()?'estados_especiales_y_carga_m_vil':'estados_especiales_y_carga_escritorio','special');
 const sample=body.querySelector('main section');if(!sample)return;
 node.classList.add('stitch-original-loading');
 const clone=sample.cloneNode(true);clone.querySelectorAll('h2,h3,p').forEach(n=>n.remove());clone.querySelectorAll('button,a,img').forEach(n=>n.remove());
 for(const span of clone.querySelectorAll('span'))if(span.textContent.trim()&&!/cargando/i.test(span.textContent))span.remove();
 node.replaceChildren(clone);
}

export function stitchState(kind,{name='',message='',action}={}){
 const card=specialCard(kind,action);
 card.classList.add('stitch-state-card');card.dataset.stitchState=kind;
 if(kind==='offline'){const h=card.querySelector('h3')||card.querySelector('h2');h.textContent=name+' · Sin conexión';}
 if(kind==='reconnect'){const h=narrow()?card.querySelector('h2'):card.querySelector('p');h.textContent='Reconectando con '+name+'…';}
 if(message){const ps=card.querySelectorAll('p');if(ps.length)ps[ps.length-1].textContent=message;}
 return card;
}
export function showStitchMicPermission(root,retry){
 const host=root.querySelector('.voice-panel')||root;
 host.querySelector('[data-stitch-state="mic"]')?.remove();
 const card=stitchState('mic',{action:retry});card.setAttribute('role','alert');host.append(card);
}
export function applyStitchNavigation(nav,screen){
 const {body}=mount(liveSource(),'navigation'),original=body.querySelector('nav');
 if(!original)return;
 const links=[...original.querySelectorAll('a')],buttons=[...nav.querySelectorAll('button')];
 if(links.length!==buttons.length)return;
 nav.id='stitch-nav';nav.classList.add('dark');
 const keys=['live','devices','activity','settings'];
 for(let i=0;i<buttons.length;i++){
  const b=buttons[i],link=links[i],isActive=screen===keys[i];
  b.className=(isActive?links[0]:links[1]).className;
  b.replaceChildren(...[...link.childNodes].map(n=>n.cloneNode(true)));
  for(const icon of b.querySelectorAll('.material-symbols-outlined'))icon.setAttribute('aria-hidden','true');
  if(isActive)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 }
}
