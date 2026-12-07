import {api,emit,Peer,readStats,delta} from './rtc.js';
import {adapt,applyQuality} from './quality.js';
import {retryDelay,recoveryAction,mediaStall} from './recovery.js';
import {attachZoom} from './zoom.js';
import {SignalMailbox,ClosedStreams} from './signal-mailbox.js';
import {createPushPanel} from './push-settings.js';
import {createUsagePanel} from './usage-panel.js';
import {createSecurityPanel} from './security-panel.js';
import {createRecoverySettings,createRecoveryForm} from './account-recovery.js';
import {pairingId,createPairingRequest,createPairingApproval} from './pairing.js';
import {LocalDetector,acquireStationMedia} from './local-detector.js';
import {voiceReceiver,MAX_TAP_TALK_MS} from './voice.js';
import {STATION_KEY,saveStation,readStation,hardwareFor,saveStationDetection,resumableDetection} from './station.js';
const root=document.querySelector('#app'),connection=document.querySelector('#connection');
let socket,devices=[],screen='live',cameraId=null,cameraActive=false,cameraHardware=null,voiceContext=null,ptt=null,listenId=null,nav,micPrepared=false;
const peers=new Map(),pending=new SignalMailbox(),cancelled=new ClosedStreams(),intents=new Map();
const intentKey=(device,kind)=>device+':'+kind;
let devicesReady=false,devicesError='',renderVersion=0,previousPage='',refreshGeneration=0;
let liveAlerts=false,alertTimes=new Map();try{liveAlerts=localStorage.getItem('vc_live_alerts')==='true';}catch{}
let detector=null,detectionStatus='Desactivada',detectionConfig={motion:false,sound:false,sensitivity:60,resume:false};
let stationBlocked='',stationBootRetry=null,stationBootAttempt=0,bootGeneration=0,stationPreference=null;
let stationReady=false,stationRetry=null,handshakeRetry=null,handshakeSince=0,handshakeAttempts=0,stationSince=0,stationAttempt=0,stationLastReady=null,stationReconnects=0,monitorRecoveries=0;
let currentMode='auto',ownerAuthenticated=false,registeredCamera=null,connectionMode='monitor',installPrompt=null,wakeLock=null,wakeRequested=false;
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(text,fn,cls)=>{const b=el('button',text,cls);b.type='button';b.onclick=async()=>{try{await fn();}catch(e){notify(e.message);}};return b;};
function lineIcon(pathData){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','line-icon');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',pathData);svg.append(path);return svg;}
function setTalkLabel(b,text){const label=b.querySelector('.talk-label');if(label)label.textContent=text;else b.textContent=text;}
const panel=(title)=>{const s=el('section',undefined,'panel');s.append(el('h2',title));return s;};
const label=(text,input)=>{const l=el('label',text);l.append(input);return l;};
const input=(type,placeholder)=>{const e=el('input');e.type=type;e.placeholder=placeholder||'';return e;};
const add=(p,...children)=>{p.append(...children);return p;};
function notify(message){const m=el('p',message,'notice');root.prepend(m);setTimeout(()=>m.remove(),9000);}
function activityAlert({device,type}={}){
 if(!ownerAuthenticated||cameraActive||!liveAlerts||document.hidden||typeof device!=='string')return;
 const labels={movimiento_detectado:'Movimiento detectado',sonido_detectado:'Sonido fuerte detectado',camara_disponible:'Cámara conectada',camara_desconectada:'Cámara desconectada'};
 if(!Object.hasOwn(labels,type))return;
 const now=Date.now(),key=device+':'+type;if(now-(alertTimes.get(key)||0)<60000)return;
 for(const [id,time] of alertTimes)if(now-time>60000)alertTimes.delete(id);
 if(alertTimes.size>=100)alertTimes.clear();alertTimes.set(key,now);
 const d=devices.find(x=>x.id===device),message=labels[type]+(d?' · '+d.name:'');
 let region=document.querySelector('#live-alerts');if(!region){region=el('div',undefined,'live-alerts');region.id='live-alerts';region.setAttribute('role','status');region.setAttribute('aria-live','polite');document.body.append(region);}
 const toast=el('div',undefined,'live-alert');toast.append(el('strong',message),button('Cerrar',()=>toast.remove()));region.append(toast);while(region.children.length>3)region.firstChild.remove();setTimeout(()=>toast.remove(),8000);
}
function status(s){connection.textContent=s;connection.dataset.state=s==='Servidor conectado'?'online':s==='Acceso privado'?'idle':'offline';}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;if(screen==='settings')render();});
window.addEventListener('appinstalled',()=>{installPrompt=null;if(screen==='settings')render();});
async function updateWakeLock(){
 if(!wakeRequested||document.hidden){await wakeLock?.release().catch(()=>{});wakeLock=null;return;}
 if(wakeLock&&!wakeLock.released)return;
 if(!navigator.wakeLock)return;
 try{wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null;},{once:true});}catch{notify('El dispositivo no permitió mantener la pantalla activa');}
}
function heading(kicker,title,sub){const head=el('div',undefined,'page-heading');head.append(el('div',kicker,'eyebrow'),el('h1',title),el('p',sub));root.append(head);}
function setPage(page){if(cameraActive&&page!=='camera')return notify('Detén el modo cámara antes de cambiar de sección');if(page!=='live')stopMonitors();screen=page;render();}
async function boot(){
 const generation=++bootGeneration;clearTimeout(stationBootRetry);stationBootRetry=null;
 stationPreference=readStation(localStorage);
 if(stationPreference?.detection){detectionConfig={...stationPreference.detection};detectionStatus='Esperando autorización para restaurar detección…';}
 else{detectionConfig={motion:false,sound:false,sensitivity:60,resume:false};detectionStatus='Desactivada';}
 if(stationPreference){
  cameraActive=true;cameraId=stationPreference.id;screen='camera';stationReady=false;stationBlocked='';cameraHardware=null;
  render();status('Reconectando…');
 }else root.setAttribute('aria-busy','true');
 try{
  const [s]=await Promise.all([api('/auth/status'),document.fonts?.ready||Promise.resolve()]);
  if(generation!==bootGeneration)return;
  ownerAuthenticated=s.authenticated;registeredCamera=s.camera;
  if(stationPreference&&cameraActive){
   cameraHardware=hardwareFor(s.camera,stationPreference);
   if(!cameraHardware){blockStation('Autorización no válida o vencida. Detén el modo y vuelve a autorizar esta computadora.');return;}
   // No automatic capture; playback may need a user gesture after reload.
   if(cameraHardware.speaker)try{ensureVoiceContext();}catch{}
   stationBootAttempt=0;connect('camera');render();
  }else if(s.authenticated){devicesReady=false;screen=pairingId()?'pair-approve':'live';connect();render();refresh();}
  else if(s.camera){screen='camera';render();}
  else authForm(s.setup,s.setupConfigured);
 }catch{
  if(generation!==bootGeneration)return;
  if(cameraActive&&stationPreference){status('Reconectando…');renderCameraState();stationBootRetry=setTimeout(boot,retryDelay(++stationBootAttempt));}
  else{root.replaceChildren(el('h1','Despertando el servicio…'),el('p','El servidor puede tardar en iniciar. Comprueba tu conexión.'),button('Reintentar',boot,'primary'));status('Sin respuesta');document.body.dataset.page='error';}
 }
 finally{if(generation===bootGeneration){delete document.body.dataset.booting;root.setAttribute('aria-busy','false');}}
}
function blockStation(message){
 stopDetection('Detenida: autorización no válida',{forget:true});
 stationBlocked=message;stationReady=false;clearTimeout(stationRetry);clearTimeout(handshakeRetry);clearTimeout(stationBootRetry);stationRetry=handshakeRetry=stationBootRetry=null;
 for(const id of [...peers.keys()])closePeer(id,false);
 socket?.disconnect();status('Autorización requerida');renderCameraState();
}
function retryHandshake(client,mode){
 if(socket!==client||handshakeRetry||(mode==='camera'?(!cameraActive||stationBlocked):!ownerAuthenticated))return;
 handshakeSince||=Date.now();
 if(mode!=='camera'&&Date.now()-handshakeSince>=90000)return notify('El servidor sigue sin responder. Vuelve a conectar manualmente.');
 handshakeRetry=setTimeout(()=>{handshakeRetry=null;if(socket===client&&(mode==='camera'?cameraActive&&!stationBlocked:ownerAuthenticated)&&!client.connected)client.connect();},retryDelay(++handshakeAttempts));
}
async function stopStation({external=false}={}){
 stopDetection();detectionConfig={motion:false,sound:false,sensitivity:60,resume:false};
 ++bootGeneration;clearTimeout(stationBootRetry);clearTimeout(stationRetry);clearTimeout(handshakeRetry);stationBootRetry=stationRetry=handshakeRetry=null;
 cameraActive=false;stationReady=false;stationBlocked='';stationPreference=null;
 let storageError=false;
 if(!external)try{localStorage.removeItem(STATION_KEY);}catch{storageError=true;}
 for(const id of [...peers.keys()])closePeer(id,false);
 const current=socket;socket=null;
 if(current){current.removeAllListeners();current.disconnect();}
 cameraId=null;cameraHardware=null;stationBootAttempt=0;
 const context=voiceContext;voiceContext=null;if(context){context.onstatechange=null;context.close().catch(()=>{});}pending.clear();
 if(ownerAuthenticated)connect();
 screen='camera';render();
 if(storageError)notify('Se detuvo esta sesión, pero el navegador no permitió borrar la preferencia. Elimina los datos del sitio antes de volver a abrirlo.');
}
function authForm(setup,setupConfigured=true){
 document.querySelector('#live-alerts')?.remove();alertTimes.clear();
 nav?.remove();previousPage='auth';refreshGeneration++;document.body.dataset.page='auth';document.body.classList.remove('has-nav');root.replaceChildren();root.setAttribute('aria-busy','false');status('Acceso privado');
 const f=el('form',undefined,'panel auth'),u=input('text','Nombre de usuario'),p=input('password','Mínimo 12 caracteres'),t=input('password','Credencial de instalación');
 u.autocomplete='username';p.autocomplete=setup?'new-password':'current-password';u.required=p.required=true;p.minLength=12;
 const logo=el('img');logo.src='/icon.svg';logo.alt='';logo.width=64;logo.height=64;logo.className='auth-logo';
 add(f,logo,el('div','TU HOGAR, EN DIRECTO','eyebrow'),el('h1',setup?'Configura tu hogar':'Bienvenido a casa'),el('p',setup?'Accede de forma privada a tus cámaras.':'Mantente cerca de quienes más quieres.'),label('Usuario',u),label('Contraseña',p));
 const reveal=button('Mostrar contraseña',()=>{p.type=p.type==='password'?'text':'password';reveal.textContent=p.type==='password'?'Mostrar contraseña':'Ocultar contraseña';},'reveal-password');f.append(reveal);
 if(setup){t.required=true;t.autocomplete='off';t.spellcheck=false;f.append(label('Token de instalación',t),el('p','Copia únicamente el valor de SETUP_TOKEN, sin el nombre de la variable ni comillas.','small'));if(!setupConfigured)f.append(el('p','El servidor no tiene un SETUP_TOKEN válido. Configúralo en Render y vuelve a desplegar.','notice'));}
 const submit=el('button',setup?'Crear propietario':'Iniciar sesión','primary');submit.type='submit';f.append(submit);if(!setup)f.append(button('Olvidé mi contraseña',()=>{root.replaceChildren(createRecoveryForm(()=>authForm(false),()=>{authForm(false);notify('Contraseña restablecida. Inicia sesión y genera un nuevo código de emergencia.');}));}),button('Vincular esta computadora como cámara',()=>{screen='pair-request';render();}));
 f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await api(setup?'/auth/setup':'/auth/login',{username:u.value,password:p.value,...(setup?{token:t.value.trim()}:{})});ownerAuthenticated=true;devicesReady=false;screen=pairingId()?'pair-approve':'live';connect();render();refresh();}catch(err){notify(err.message);}finally{submit.disabled=false;}};
 const authLayout=el('div',undefined,'auth-layout');authLayout.append(f);if(!setup){const art=el('aside',undefined,'auth-art'),mark=el('img');mark.src='/icon.svg';mark.alt='';mark.width=128;mark.height=128;art.append(mark,el('h2','Siempre cerca, estés donde estés'),el('p','Monitoreo privado de tu hogar, en tiempo real. Sin grabaciones.'));authLayout.append(art);}else authLayout.classList.add('setup-layout');root.append(authLayout);
}
function endOwnerSession(message='Sesión cerrada. Inicia sesión nuevamente.'){
 if(cameraActive)return;
 ownerAuthenticated=false;stopMonitors();clearTimeout(handshakeRetry);handshakeRetry=null;
 const current=socket;socket=null;if(current){current.removeAllListeners();current.disconnect();}
 devices=[];devicesReady=false;devicesError='';wakeRequested=false;updateWakeLock();authForm(false);notify(message);
}
function connect(mode='monitor'){
 clearTimeout(stationRetry);clearTimeout(handshakeRetry);stationRetry=handshakeRetry=null;handshakeSince=0;handshakeAttempts=0;stationReady=false;
 if(socket){socket.removeAllListeners();socket.disconnect();}
 pending.clear();
 connectionMode=mode;
 socket=window.io({auth:{mode},transports:['websocket'],reconnectionDelayMax:10000});
 socket.on('connect',async()=>{
  clearTimeout(handshakeRetry);handshakeRetry=null;handshakeSince=0;handshakeAttempts=0;
  status('Servidor conectado');
  if(cameraActive&&mode==='camera'){stationSince=Date.now();stationAttempt=0;restoreStation(socket);}
  if(mode==='monitor')await refresh();else renderCameraState();
 });
 socket.on('connect_error',error=>{
  status('Reconectando…');const current=socket;
  if(mode==='monitor'&&error.message==='No autorizado'){endOwnerSession();return;}
  if(mode==='camera'&&cameraActive&&error.message==='Cámara no autorizada')blockStation('Autorización no válida o vencida. Detén el modo y vuelve a autorizar esta computadora.');
  else if(!current.active&&error.message==='Servidor no disponible')retryHandshake(current,mode);
  else if(mode==='camera'&&cameraActive&&!current.active&&!stationBlocked)retryHandshake(current,mode);
  renderCameraState();
 });
 socket.on('disconnect',reason=>{
  if(detector||stationPreference?.detection)stopDetection(stationPreference?.detection?'En pausa · esperando recuperar el servidor':'Detenida por desconexión. Vuelve a habilitarla cuando regrese el servidor.');
  stationReady=false;clearTimeout(stationRetry);stationRetry=null;status('Sin conexión');stopTalk(false);
  for(const id of [...peers.keys()])closePeer(id,false,true);pending.clear();
  if(reason==='io server disconnect'&&mode==='camera'&&cameraActive&&!stationBlocked)retryHandshake(socket,mode);
  else if(reason==='io server disconnect'&&mode==='monitor'&&ownerAuthenticated){const current=socket;api('/auth/status').then(result=>{if(socket!==current)return;if(!result.authenticated)endOwnerSession();else current.connect();}).catch(()=>retryHandshake(current,mode));}
  else if(screen==='live')render();
  renderCameraState();
 });
 socket.on('devices:changed',()=>{if(connectionMode==='monitor')refresh();});
 socket.on('activity:new',activityAlert);
 socket.on('auth:revoked',()=>{if(mode==='monitor')endOwnerSession();});
 socket.on('stream:incoming',incoming);
 socket.on('stream:quality',({id,level})=>{const p=peers.get(id);if(p?.camera&&p.kind==='video'){p.level=level;applyQuality(p.pc,level).catch(()=>{});}});
 socket.on('rtc:signal',d=>{
  const p=peers.get(d.id);
  if(p)p.signal(d).catch(()=>closePeer(d.id,true));
  else if(!cancelled.has(d.id))pending.push(d.id,d);
 });
 socket.on('stream:stop',({id,reason})=>closePeer(id,false,['camera-offline','lease-expired','media-ended'].includes(reason)));
 socket.on('stream:lease',({id})=>{const p=peers.get(id);if(p?.camera)renewCameraLease(p);});
 socket.on('audio:ready',({id,ready})=>{
  const p=peers.get(id);if(!p||p.camera||p.kind!=='talk'||ptt?.id!==id)return;
  if(!ready){stopTalk();notify('El navegador de la computadora bloqueó el audio. En la estación pulsa Habilitar audio y vuelve a probar.');return;}
  p.receiverReady=true;enableTalk(ptt,p);
 });
 socket.on('audio:lease',({id,active})=>{
  const p=peers.get(id);if(!p||p.kind!=='talk'||!p.camera)return;
  clearTimeout(p.voiceExpiry);p.voiceAllowed=active;
  if(p.gain)p.gain.gain.value=active ? 1 : 0;
  if(active)p.voiceExpiry=setTimeout(()=>{p.voiceAllowed=false;if(p.gain)p.gain.gain.value=0;renderCameraState();},3300);
  renderCameraState();
 });
}
async function restoreStation(activeSocket){
 if(!cameraActive||stationBlocked||socket!==activeSocket||!activeSocket.connected)return;
 try{
  await emit(activeSocket,'camera:activate',{id:cameraId});
  if(!cameraActive||socket!==activeSocket||!activeSocket.connected)return;
  stationReady=true;if(stationLastReady)stationReconnects++;stationLastReady=Date.now();stationAttempt=0;if(cameraHardware?.speaker)tryResumeSpeaker();renderCameraState();restoreDetection();
 }catch{
  if(!cameraActive||socket!==activeSocket||!activeSocket.connected)return;
  stationReady=false;renderCameraState();
  stationRetry=setTimeout(()=>{stationRetry=null;restoreStation(activeSocket);},retryDelay(++stationAttempt));
 }
}
async function refresh(){
 const generation=++refreshGeneration;
 try{const result=await api('/devices');if(generation!==refreshGeneration)return;devices=result;devicesReady=true;devicesError='';if(screen==='live'){renderLiveList();for(const intent of intents.values())scheduleRecovery(intent);}if(screen==='devices')render();if(screen==='camera')renderCameraState();}catch(e){if(generation!==refreshGeneration)return;devicesReady=true;devicesError=e.message;status(e.message);if(screen==='live')renderLiveList();if(screen==='devices')render();}
}
function navbar(){
 nav?.remove();document.body.classList.toggle('has-nav',ownerAuthenticated&&!cameraActive);if(!ownerAuthenticated||cameraActive)return;nav=el('nav',undefined,'nav');nav.setAttribute('aria-label','Navegación principal');const brand=el('div',undefined,'sidebar-brand'),logo=el('img');logo.src='/icon.svg';logo.alt='';logo.width=44;logo.height=44;const words=el('div');words.append(el('strong','Vigilancia Canela'),el('small','Monitoreo privado'));brand.append(logo,words);nav.append(brand);
 for(const [key,text] of [['live','En vivo'],['devices','Cámaras'],['activity','Actividad'],['settings','Ajustes']]){
  const b=button(text,()=>setPage(key));const glyph=el('span',undefined,'nav-symbol');
  const paths={live:'M3 6h18v12H3z M9 21h6 M12 18v3',devices:'M3 6h13v12H3z M16 10l5-3v10l-5-3',activity:'M3 12h4l3-7 4 14 3-7h4',settings:'M4 7h16 M4 12h16 M4 17h16 M8 5v4 M16 10v4 M10 15v4'};
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',paths[key]);svg.append(path);glyph.append(svg);b.prepend(glyph);
  if(screen===key)b.setAttribute('aria-current','page');nav.append(b);
 }
 const privacy=el('div',undefined,'sidebar-footer');privacy.append(el('strong','Monitoreo privado'),el('small','Sin grabaciones'));nav.append(privacy);document.body.append(nav);
}
function render(){
 renderVersion++;const changed=previousPage!==screen;previousPage=screen;document.body.dataset.page=screen;root.classList.toggle('page-enter',changed);root.replaceChildren();navbar();
 if(screen==='pair-request'){heading('VINCULACIÓN','Nueva cámara','Registro sin contraseña del propietario.');root.append(createPairingRequest(()=>boot(),()=>ownerAuthenticated?setPage('devices'):authForm(false)));return;}
 if(screen==='pair-approve'){if(!ownerAuthenticated){authForm(false);return;}heading('VINCULACIÓN','Autorizar computadora','Revisa la solicitud temporal.');root.append(createPairingApproval(()=>setPage('devices')));return;}
 if(screen==='camera'){renderCamera();return;}
 if(screen==='devices'){renderDevices();return;}
 if(screen==='activity'){renderActivity();return;}
 if(screen==='settings'){renderSettings();return;}
 heading('MI HOGAR','En vivo','Observa, escucha y habla desde donde estés.');
 const tools=el('div',undefined,'toolbar'),list=el('span',undefined,'small');list.id='availability';tools.append(list,button('Configurar esta cámara',()=>setPage('camera')));
 root.append(tools);
 const summary=el('section',undefined,'overview');summary.setAttribute('aria-label','Resumen de monitoreo');
 for(const [id,title] of [['count-online','Disponibles'],['count-active','En transmisión'],['count-total','Registradas']]){
  const stat=el('div',undefined,'overview-stat'),value=el('strong','—');value.id=id;stat.append(value,el('span',title));summary.append(stat);
 }
 root.append(summary);
 const layout=el('div',undefined,'live-layout'),player=el('div',undefined,'player-column');layout.append(player);root.append(layout);
 const grid=el('div',undefined,'grid');grid.id='streams';player.append(grid);
 const empty=el('div',undefined,'live-empty');empty.id='live-empty';empty.append(el('div','◉','empty-symbol'),el('h2','Todo tranquilo por aquí'),el('p','Selecciona Ver o Solo audio en una cámara disponible para iniciar el monitoreo.'));player.append(empty);
 for(const p of peers.values())if(p.tile)grid.append(p.tile);
 const voice=panel('Hablar con Canela'),description=el('p','La voz se enviará únicamente al receptor principal.');voice.classList.add('voice-panel');description.id='voice-target';
 const talk=el('button',undefined,'talk');talk.type='button';talk.id='talk-button';const talkIcon=el('span',undefined,'talk-icon');talkIcon.append(lineIcon('M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 11v1a7 7 0 0 0 14 0v-1 M12 19v4 M9 23h6'));talk.append(talkIcon,el('span','Mantener pulsado para hablar','talk-label'));
 talk.oncontextmenu=e=>e.preventDefault();
 talk.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;e.preventDefault();if(ptt)return;try{talk.setPointerCapture(e.pointerId);}catch{}startTalk(talk);};
 talk.onpointerup=talk.onpointercancel=talk.onlostpointercapture=e=>{if(e.isPrimary)stopTalk();};
 talk.onkeydown=e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat){e.preventDefault();startTalk(talk);}};
 talk.onkeyup=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();stopTalk();}};
 const prepare=button(micPrepared?'Micrófono preparado · volver a probar':'Preparar micrófono',async()=>{
  if(ptt)return;
  const media=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
  media.getTracks().forEach(t=>t.stop());micPrepared=true;prepare.textContent='Micrófono preparado · volver a probar';notify('Permiso de micrófono concedido. Ahora mantén pulsado para hablar.');
 });prepare.classList.add('prepare-mic');
 const tap=makeTapTalk('Tocar para hablar'),progress=el('p','Micrófono apagado','small voice-progress');progress.id='voice-progress';progress.setAttribute('aria-live','polite');
 add(voice,description,talk,tap,prepare,progress,el('span','Mantén pulsado o toca para hablar y vuelve a tocar para detener. La voz por toque termina automáticamente a los 60 segundos.','small'));layout.append(voice);
 const cams=panel('Mis cámaras');const ls=el('div');ls.id='live-list';cams.append(ls);cams.classList.add('camera-list');layout.append(cams);renderLiveList();
}
function renderLiveList(){
 const list=document.querySelector('#live-list'),availability=document.querySelector('#availability');if(!list)return;
 const online=devices.filter(d=>d.online).length;
 availability.textContent=online+' cámaras disponibles · '+devices.length+' registradas';
 for(const [id,value] of [['count-online',online],['count-active',[...peers.values()].filter(p=>p.tile&&p.pc.connectionState==='connected').length],['count-total',devices.length]]){const n=document.getElementById(id);if(n)n.textContent=String(value);}
 const empty=document.querySelector('#live-empty');if(empty)empty.hidden=[...peers.values()].some(p=>p.tile);
 const target=voiceReceiver(devices),voiceTarget=document.querySelector('#voice-target');
 if(voiceTarget)voiceTarget.textContent=target?(target.primary_audio?'Receptor principal: ':'Receptor único: ')+target.name+(target.online?'':' · Sin conexión'):'Selecciona un receptor de voz en Cámaras.';
 if(ptt&&(!target?.online||target.id!==ptt.targetId||!socket?.connected))stopTalk();
 syncVoiceControls();
 const scrollPosition=list.scrollLeft;list.replaceChildren();
 if(!devicesReady){availability.textContent='Cargando cámaras…';for(const id of ['count-online','count-active','count-total']){const n=document.getElementById(id);if(n)n.textContent='—';}if(empty){empty.hidden=true;}list.append(skeletonRows(3));const player=document.querySelector('.player-column');if(player&&!player.querySelector('.player-loading')&&!peers.size){const placeholder=el('div',undefined,'player-loading skeleton sk-video');placeholder.setAttribute('aria-label','Cargando cámaras');player.append(placeholder);}return;}
 document.querySelector('.player-loading')?.remove();if(devicesError){if(empty)empty.hidden=true;list.append(el('p',devicesError,'error'),button('Reintentar',refresh));return;}
 if(!devices.length){list.append(el('p','Todavía no tienes cámaras. Registra un dispositivo y activa su modo cámara.'));return;}
 for(const d of devices){
  const row=el('div',undefined,'device live-camera-card'),title=el('div'),actions=el('div',undefined,'actions');row.classList.toggle('is-available',d.online);
  title.classList.add('device-title');const presence=el('span',d.online?'Disponible':d.enabled?'Sin conexión':'Deshabilitada',d.online?'online presence':'offline presence');
  add(title,el('h3',d.name+(d.primary_audio?' · Receptor principal':'')),presence);
  const watching=[...peers.values()].some(p=>p.tile&&p.device===d.id&&p.kind==='video');row.classList.toggle('is-watching',watching);if(d.video&&!watching){const still=el('div',undefined,'camera-idle-preview');still.append(lineIcon('M3 6h13v12H3z M16 10l5-3v10l-5-3 M3 3l18 18'),el('span','Sin transmisión activa'));row.append(still);}
  for(const [kind,caption,enabled] of [['video','Ver',d.video],['audio','Solo audio',d.microphone]]){
   if(!enabled)continue;
   const intent=intents.get(intentKey(d.id,kind));
   if(intent){if(!intent.id&&!intent.busy)actions.append(el('span','Recuperando conexión · '+intent.attempt+'/6','small'));actions.append(button(intent.id?'Detener '+(kind==='video'?'video':'audio'):'Cancelar reconexión',()=>forgetIntent(intent),'danger'));}
   else{const b=button(caption,()=>watch(d,kind),kind==='video'?'primary':undefined);b.disabled=!d.online;actions.append(b);}
  }
  add(row,title,actions);list.append(row);
 }
 list.scrollLeft=scrollPosition;
}
function renderDevices(){
 heading('DISPOSITIVOS','Mis cámaras','Administra las cámaras y el receptor principal de voz.');
 root.append(button('Registrar esta computadora',()=>setPage('camera'),'primary register-device'),button('Autorizar computadora',()=>setPage('pair-approve')));
 const s=panel('Dispositivos registrados');s.classList.add('registered-list');root.append(s);
 if(!devicesReady){s.append(skeletonRows(3));return;}
 if(devicesError){s.append(el('p',devicesError,'error'),button('Reintentar',refresh));return;}
 if(!devices.length)s.append(el('p','No hay dispositivos registrados.'));
 for(const d of devices){
  const row=el('div',undefined,'device'),title=el('div'),a=el('div',undefined,'actions');
  add(title,el('h3',d.name),el('span',(d.online?'Disponible':d.enabled?'Sin conexión':'Deshabilitada')+(d.primary_audio?' · Voz principal':''),d.online?'online presence':'offline presence'));if(d.last_seen_at)title.append(el('p','Última conexión: '+new Date(d.last_seen_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica'}),'small'));
  const caps=el('div',undefined,'device-capabilities');for(const [enabled,caption] of [[d.video,'Cámara'],[d.microphone,'Micrófono'],[d.speaker,'Bocinas']])if(enabled)caps.append(el('span',caption));title.append(caps);
  if(d.primary_audio)a.append(el('span','Receptor principal activo','primary-receiver'));if(d.speaker&&d.enabled&&!d.primary_audio)a.append(button('Hacer principal',async()=>{await api('/devices/'+d.id+'/primary',{},'PUT');await refresh();}));
  if(d.enabled)a.append(button('Deshabilitar',async()=>{if(confirm('¿Deshabilitar esta cámara?')){await api('/devices/'+d.id+'/disable',{});await refresh();}},'danger'));
  add(row,title,a);s.append(row);
 }
}
function renderCamera(){
 if(cameraActive){const hero=el('div',undefined,'station-hero'),logo=el('img');logo.src='/icon.svg';logo.alt='';logo.width=104;logo.height=104;hero.append(logo,el('h1','Modo cámara permanente'),el('p','La estación mantiene su activación hasta que la detengas manualmente.'));root.append(hero);}else heading('ESTACIÓN DE CÁMARA','Modo cámara','Deja este equipo encendido. La captura remota comienza solamente si activas este modo.');
 root.append(el('div','Mantén el navegador abierto y desactiva la suspensión automática en Windows. Los indicadores de captura permanecen visibles.','notice'));
 const p=panel('Preparación local'),name=input('text','Ej. Habitación de Canela'),video=input('checkbox'),mic=input('checkbox'),speaker=input('checkbox');
 name.value=registeredCamera?.name||localStorage.getItem('vc_camera_name')||'';video.checked=registeredCamera?.video??true;mic.checked=registeredCamera?.microphone??true;speaker.checked=registeredCamera?.speaker??true;
 if(registeredCamera){name.readOnly=true;video.disabled=mic.disabled=speaker.disabled=true;}
 const videoSelect=el('select'),micSelect=el('select');
 const populate=async()=>{
  const sources=await navigator.mediaDevices.enumerateDevices();
  for(const [select,type] of [[videoSelect,'videoinput'],[micSelect,'audioinput']]){
   select.replaceChildren();const opt=el('option','Predeterminado');opt.value='';select.append(opt);
   for(const d of sources.filter(d=>d.kind===type&&d.deviceId)){const o=el('option',d.label||type);o.value=d.deviceId;select.append(o);}
  }
 };
 const preview=el('video');preview.autoplay=true;preview.muted=true;preview.playsInline=true;preview.controls=false;const box=el('div',undefined,'tile');box.append(preview);let previewStream;
 const test=button('Probar cámara y micrófono',async()=>{
  previewStream?.getTracks().forEach(t=>t.stop());
  previewStream=await navigator.mediaDevices.getUserMedia({video:video.checked,audio:mic.checked});preview.srcObject=previewStream;
  await populate();setTimeout(()=>{previewStream?.getTracks().forEach(t=>t.stop());preview.srcObject=null;},6000);
 });
 const sound=button('Probar bocinas',testSpeaker);
 const activate=button('Activar modo cámara',async()=>{
  if(cameraActive)return;
  activate.disabled=true;
  try{
  previewStream?.getTracks().forEach(t=>t.stop());preview.srcObject=null;
  if(!video.checked&&!mic.checked&&!speaker.checked)throw new Error('Selecciona una capacidad');
  if(!name.value.trim())throw new Error('Escribe un nombre');
  if(speaker.checked)await unlockSpeaker();
  cameraHardware={video:video.checked?(videoSelect.value?{deviceId:{exact:videoSelect.value},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:24,max:30}}:{width:{ideal:1280},height:{ideal:720},frameRate:{ideal:24,max:30}}):false,audio:mic.checked?(micSelect.value?{deviceId:{exact:micSelect.value},echoCancellation:true,noiseSuppression:true}:{echoCancellation:true,noiseSuppression:true}):false,speaker:speaker.checked};
  if(video.checked||mic.checked){const media=await navigator.mediaDevices.getUserMedia({video:cameraHardware.video,audio:cameraHardware.audio});media.getTracks().forEach(t=>t.stop());}
  const auth=await api('/auth/status');registeredCamera=auth.camera;ownerAuthenticated=auth.authenticated;
  if(!registeredCamera){
   if(!ownerAuthenticated)throw new Error('Inicia sesión para registrar una cámara');
   const result=await api('/devices',{name:name.value,video:video.checked,microphone:mic.checked,speaker:speaker.checked});
   registeredCamera={id:result.id,name:name.value.trim(),video:video.checked,microphone:mic.checked,speaker:speaker.checked};
  }
  if(registeredCamera.video!==video.checked||registeredCamera.microphone!==mic.checked||registeredCamera.speaker!==speaker.checked)throw new Error('La configuración no coincide con el dispositivo registrado');
  // Persist only after a deliberate local activation and valid registration.
  stationPreference=saveStation(localStorage,registeredCamera.id,videoSelect.value,micSelect.value);
  cameraId=registeredCamera.id;cameraActive=true;document.querySelector('#live-alerts')?.remove();stationReady=false;stationBlocked='';screen='camera';
  connect('camera');render();
  }finally{activate.disabled=false;}
 },'primary');
 if(cameraActive){
  const state=panel('Estación activa');state.classList.add('station-state');const indicator=el('h3','Cámara disponible. Esperando conexión','online');indicator.id='camera-state';const voiceStatus=el('p','Voz remota en silencio');voiceStatus.id='voice-state';const voiceDetails=el('p','Sin transmisión de voz','small');voiceDetails.id='voice-details';const recovery=el('p','','small');recovery.id='station-recovery';const persistence=el('p','Modo cámara guardado en este navegador. Se restaurará automáticamente cuando vuelva el servidor.','small');state.append(indicator,voiceStatus,voiceDetails,recovery,persistence,el('p','La estación está autorizada localmente. Las transmisiones se indican aquí y mediante los indicadores del navegador.'),button('Detener modo cámara',()=>stopStation(),'danger'));if(cameraHardware?.speaker){state.append(button('Habilitar audio',async()=>{await unlockSpeaker();for(const p of peers.values())if(p.camera&&p.kind==='talk')reportAudioReady(p);renderCameraState();notify('Audio habilitado en esta computadora.');}),button('Probar bocinas',testSpeaker));}root.append(state);renderDetectionPanel();renderCameraState();
 }else{
  add(p,label('Nombre',name),label(' Cámara habilitada ',video),label(' Micrófono habilitado ',mic),label(' Bocinas habilitadas ',speaker),test,label('Cámara física',videoSelect),label('Micrófono físico',micSelect),sound,box,el('p','La vista previa se cierra a los seis segundos. Después, la cámara se utiliza bajo demanda.'),activate);root.append(p);
  if(registeredCamera?.expires_at){
   p.append(el('p','Credencial vigente hasta '+new Date(registeredCamera.expires_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica'})));
   if(ownerAuthenticated){
    const renewal=panel('Renovar autorización local'),password=input('password','Contraseña actual del propietario');
    password.autocomplete='current-password';
    const renew=button('Renovar por 30 días',async()=>{
     renew.disabled=true;
     try{const result=await api('/devices/'+registeredCamera.id+'/renew-credential',{password:password.value});registeredCamera.expires_at=result.expires_at;password.value='';render();notify('Credencial renovada. La anterior ya no es válida.');}
     finally{renew.disabled=false;}
    });
    renewal.append(el('p','Realiza este paso antes del vencimiento, con el modo cámara detenido.'),label('Contraseña del propietario',password),renew);root.append(renewal);
   }
  }
  if(!ownerAuthenticated)p.append(button('Iniciar sesión como propietario',()=>authForm(false)));
  if(!registeredCamera)p.append(button('Vincular sin contraseña',()=>setPage('pair-request')));
  navigator.mediaDevices?.enumerateDevices&&populate().catch(()=>{});
 }
}
function updateDetectionControls(){
 const status=document.querySelector('#detection-state'),start=document.querySelector('#detection-start'),stop=document.querySelector('#detection-stop'),resume=document.querySelector('#detection-resume');
 if(status)status.textContent=detectionStatus;
 if(start)start.disabled=!!detector||!stationReady||!!stationBlocked||(!detectionConfig.motion&&!detectionConfig.sound);
 if(stop)stop.disabled=!detector&&!stationPreference?.detection;
 for(const field of document.querySelectorAll('.detection-config'))field.disabled=!!detector||field.dataset.available==='false'||!!stationPreference?.detection;
 if(resume)resume.checked=detectionConfig.resume;
}
function stopDetection(message='Desactivada',{forget=false}={}){
 const current=detector;detector=null;current?.stop();
 if(forget){
  detectionConfig.resume=false;
  if(stationPreference?.detection){
   try{stationPreference=saveStationDetection(localStorage,cameraId,null);}
   catch{message+=' · No se pudo borrar la preferencia guardada; detén el modo cámara o elimina los datos del sitio.';}
  }
 }
 detectionStatus=message;updateDetectionControls();
}
function restoreDetection(){
 if(!stationReady||!cameraActive||stationBlocked||detector)return;
 const saved=readStation(localStorage);
 if(saved?.id!==cameraId)return;
 stationPreference=saved;
 if(!saved.detection)return;
 const config=resumableDetection(saved,cameraHardware);
 if(!config){stopDetection('Detenida: capacidades de cámara cambiaron',{forget:true});return;}
 detectionConfig={...config};
 startDetection(config,true).catch(()=>{});
}
async function startDetection(config,automatic=false){
 if(detector||!cameraActive||!stationReady||stationBlocked||!socket?.connected)return;
 if(!config.motion&&!config.sound||config.motion&&!cameraHardware?.video||config.sound&&!cameraHardware?.audio)return;
 if(!automatic){
  // Persist only after a deliberate opt-in, attached to the station's local activation.
  stationPreference=saveStationDetection(localStorage,cameraId,config.resume?{...config,resume:true}:null);
  detectionConfig={...config};
 }
 const currentSocket=socket;
 const local=new LocalDetector({hardware:cameraHardware,motion:config.motion,sound:config.sound,sensitivity:config.sensitivity,voiceActive:()=>[...peers.values()].some(p=>p.camera&&p.kind==='talk'),onEvent:kind=>{
  if(detector!==local||!stationReady||socket!==currentSocket||!currentSocket.connected)return;
  emit(currentSocket,'detection:event',{kind}).then(result=>{if(detector===local&&result.recorded){detectionStatus='Activa · último evento: '+(kind==='motion'?'movimiento':'sonido');updateDetectionControls();}}).catch(()=>{if(detector===local)stopDetection('Detenida: no se pudo autorizar el evento',{forget:currentSocket.connected});});
 },onError:message=>{if(detector===local)stopDetection(message,{forget:true});}});
 detector=local;detectionStatus=automatic?'Restaurando detección autorizada…':'Solicitando permisos…';updateDetectionControls();
 try{await local.start();if(detector===local){detectionStatus='Activa · análisis en esta computadora';updateDetectionControls();}}
 catch(error){if(detector===local){stopDetection((automatic?'Reactivación local necesaria: ':'Error: ')+error.message,{forget:true});if(!automatic)notify(error.message);}}
}
function renderDetectionPanel(){
 const p=panel('Detección local opcional');p.classList.add('station-state','detection-panel');
 const motion=input('checkbox'),sound=input('checkbox'),sensitivity=input('range'),resume=input('checkbox');motion.checked=!!cameraHardware?.video&&detectionConfig.motion;sound.checked=!!cameraHardware?.audio&&detectionConfig.sound;resume.checked=detectionConfig.resume;resume.id='detection-resume';
 for(const [field,available] of [[motion,!!cameraHardware?.video],[sound,!!cameraHardware?.audio],[sensitivity,true],[resume,true]]){field.classList.add('detection-config');field.dataset.available=String(available);}
 sensitivity.min='0';sensitivity.max='100';sensitivity.value=String(detectionConfig.sensitivity);
 const amount=el('span',sensitivity.value+'%','small'),status=el('p',detectionStatus,'small');status.id='detection-state';status.setAttribute('aria-live','polite');
 motion.onchange=()=>{detectionConfig.motion=motion.checked;updateDetectionControls();};sound.onchange=()=>{detectionConfig.sound=sound.checked;updateDetectionControls();};sensitivity.oninput=()=>{detectionConfig.sensitivity=Number(sensitivity.value);amount.textContent=sensitivity.value+'%';};resume.onchange=()=>{detectionConfig.resume=resume.checked;};
 const start=button('Activar detección',()=>startDetection({motion:motion.checked,sound:sound.checked,sensitivity:Number(sensitivity.value),resume:resume.checked}),'primary');start.id='detection-start';
 const stop=button('Detener detección',()=>stopDetection('Desactivada',{forget:true}),'danger');stop.id='detection-stop';
 p.append(el('p','Si la activas, la cámara o el micrófono permanecen en uso para analizar actividad localmente. No se guardan ni envían imágenes ni audio por esta función. Solo se registra el tipo de evento y su hora.'),label(' Detectar movimiento ',motion),label(' Detectar sonidos fuertes ',sound),label('Sensibilidad',sensitivity),amount,label(' Restaurar detección automáticamente ',resume),el('p','Autoriza la reanudación de la captura local después de una caída del servidor o recarga. Solo con la estación autorizada; puede requerir permisos del navegador.','small'),status,start,stop,el('p','Los sonidos fuertes no equivalen a ladridos identificados. Al perder conexión se libera la captura. Si autorizaste restauración, vuelve tras recuperar la estación. Detener detección borra esa autorización. No envía notificaciones todavía.','small'));root.append(p);updateDetectionControls();
}
function ensureVoiceContext(){
 if(!voiceContext||voiceContext.state==='closed'){
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!Context)throw new Error('Este navegador no admite reproducción de voz');
  voiceContext=new Context();
  voiceContext.onstatechange=()=>{for(const p of peers.values())if(p.camera&&p.kind==='talk')reportAudioReady(p);renderCameraState();};
 }
 return voiceContext;
}
function tryResumeSpeaker(){
 try{const context=ensureVoiceContext();if(context.state!=='running')context.resume().catch(()=>{});}catch{}
}
async function unlockSpeaker(){
 ensureVoiceContext();await voiceContext.resume();
 if(voiceContext.state!=='running')throw new Error('No se pudo habilitar el audio. Comprueba el navegador.');
}
async function testSpeaker(){
 await unlockSpeaker();const o=voiceContext.createOscillator(),g=voiceContext.createGain();
 o.frequency.value=440;g.gain.value=.08;o.connect(g);g.connect(voiceContext.destination);o.onended=()=>{o.disconnect();g.disconnect();};o.start();o.stop(voiceContext.currentTime+.4);
}
function reportAudioReady(p){
 if(p.closed||!p.gain||socket!==p.socket||!p.socket.connected)return;
 const ready=voiceContext?.state==='running';
 clearTimeout(p.audioReadyTimer);if(!ready){p.voiceAllowed=false;p.gain.gain.value=0;}
 emit(p.socket,'audio:ready',{id:p.id,ready}).catch(()=>{});
}
function renderCameraState(){
 updateDetectionControls();
 const e=document.querySelector('#camera-state');if(e){e.textContent=stationBlocked||(!socket?.connected?'Reconectando con el servidor':!stationReady?'Restaurando autorización de la estación…':peers.size?'Transmitiendo / recibiendo en vivo · '+peers.size+' sesiones':'Cámara disponible. Esperando conexión');e.classList.toggle('online',stationReady&&!stationBlocked);e.classList.toggle('offline',!stationReady||!!stationBlocked);}
 const recovery=document.querySelector('#station-recovery');if(recovery)recovery.textContent='Reconexiones de esta sesión: '+stationReconnects+(stationLastReady?' · Última disponibilidad: '+new Date(stationLastReady).toLocaleTimeString('es-CR'):'');
 const details=document.querySelector('#voice-details'),receiving=[...peers.values()].find(p=>p.camera&&p.kind==='talk');if(details)details.textContent=receiving?'Salida: '+(voiceContext?.state||'no iniciada')+' · Paquetes de voz: '+(receiving.voicePackets||0)+(receiving.voiceLevel==null?'':' · Nivel: '+Math.round(receiving.voiceLevel*100)+'%'):'Sin transmisión de voz';
 const v=document.querySelector('#voice-state');if(v)v.textContent=[...peers.values()].some(p=>p.camera&&p.kind==='talk'&&p.voiceAllowed&&p.gain&&voiceContext?.state==='running')?'Voz remota autorizada':cameraHardware?.speaker&&voiceContext?.state!=='running'?'Audio bloqueado · pulsa Habilitar audio':'Voz remota en silencio';
}
async function incoming({id,kind,mode}){
 if(!cameraActive||stationBlocked||!cameraHardware){emit(socket,'stream:stop',{id}).catch(()=>{});return;}
 try{
  const stationSocket=socket,connectionId=stationSocket.id;
  const config=await api('/webrtc/ice-servers',{mode,id});
  if(!cameraActive||stationBlocked||socket!==stationSocket||!stationSocket.connected||stationSocket.id!==connectionId||cancelled.has(id))return;
  const p=new Peer(id,stationSocket,config,track=>{
   if(kind!=='talk'||track.kind!=='audio'||p.closed||p.voiceStream)return;
   try{ensureVoiceContext();p.voiceStream=new MediaStream([track]);p.source=voiceContext.createMediaStreamSource(p.voiceStream);p.gain=voiceContext.createGain();p.gain.gain.value=0;p.source.connect(p.gain);p.gain.connect(voiceContext.destination);tryResumeSpeaker();if(voiceContext.state==='running')reportAudioReady(p);else p.audioReadyTimer=setTimeout(()=>reportAudioReady(p),1800);renderCameraState();}catch{emit(socket,'audio:ready',{id:p.id,ready:false}).catch(()=>{});return;}
   p.voiceStats=setInterval(async()=>{if(p.closed)return;try{const stats=await p.pc.getStats();let packets=0,level=null;for(const r of stats.values())if(r.type==='inbound-rtp'&&(r.kind==='audio'||r.mediaType==='audio')){packets+=r.packetsReceived||0;if(Number.isFinite(r.audioLevel))level=r.audioLevel;}p.voicePackets=packets;p.voiceLevel=level;renderCameraState();}catch{}},1000);
  },state=>{if(state==='connected'&&kind==='video')applyQuality(p.pc,p.level).catch(()=>{});if(state==='failed'||state==='closed')closePeer(id,true);});
  p.kind=kind;p.camera=true;p.level='480';renewCameraLease(p);
  p.prepareAnswer=async()=>{
   if(kind==='talk'){for(const t of p.pc.getTransceivers())t.direction='recvonly';return;}
   const stream=await acquireStationMedia({video:kind==='video'&&cameraHardware.video,audio:cameraHardware.audio},detector);
   if(p.closed||!cameraActive||stationBlocked||socket!==stationSocket||!stationSocket.connected||stationSocket.id!==connectionId){stream.getTracks().forEach(t=>t.stop());throw new Error('Sesión finalizada');}
   p.local.push(...stream.getTracks());
   for(const track of stream.getTracks())track.addEventListener('ended',()=>{if(!p.closed){closePeer(id,false);if(socket===stationSocket&&stationSocket.connected)emit(stationSocket,'stream:stop',{id,reason:'media-ended'}).catch(()=>{});}},{once:true});
   for(const t of p.pc.getTransceivers()){
    const track=stream.getTracks().find(v=>v.kind===t.receiver.track.kind);
    t.direction=track?'sendonly':'inactive';if(track)await t.sender.replaceTrack(track);
   }
  };
  peers.set(id,p);drain(id,p);renderCameraState();
 }catch{closePeer(id,true);}
}
function drain(id,p){for(const d of pending.drain(id))p.signal(d).catch(()=>{if(peers.get(id)===p)closePeer(id,true);});}
function renewCameraLease(p){
 clearTimeout(p.controlLease);p.controlLease=setTimeout(()=>closePeer(p.id,true),50000);
}
function forgetIntent(intent){
 if(intents.get(intent.key)!==intent)return;
 intents.delete(intent.key);clearTimeout(intent.timer);intent.timer=null;
 if(intent.id)closePeer(intent.id,true);renderLiveList();
}
function scheduleRecovery(intent){
 if(intents.get(intent.key)!==intent||intent.id||intent.busy||intent.timer)return;
 const d=devices.find(x=>x.id===intent.device);
 if(devicesReady&&!devicesError&&(!d||!d.enabled)){forgetIntent(intent);return;}
 intent.recoverySince??=Date.now();
 const action=()=>recoveryAction({attempt:intent.attempt,elapsed:Date.now()-intent.recoverySince,visible:!document.hidden,live:screen==='live',connected:!!socket?.connected,available:!devicesError&&!!devices.find(x=>x.id===intent.device)?.online});
 if(action()==='stop'){forgetIntent(intent);notify('No se pudo recuperar '+(d?.name||'la cámara')+'. Pulsa Ver para reintentar.');return;}
 const delay=action()==='wait'?5000:retryDelay(intent.attempt+1);
 intent.timer=setTimeout(async()=>{
  intent.timer=null;
  if(intents.get(intent.key)!==intent)return;
  if(action()!=='retry'){scheduleRecovery(intent);return;}
  intent.attempt++;monitorRecoveries++;
  try{await watch(devices.find(x=>x.id===intent.device),intent.kind,intent);}catch{scheduleRecovery(intent);}
 },delay);
 renderLiveList();
}
async function watch(d,kind,retry){
 if(screen!=='live'||!socket?.connected||document.hidden)throw new Error('Monitor no disponible');
 const key=intentKey(d.id,kind);
 if(!retry&&intents.has(key))return;
 const intent=retry||{key,device:d.id,kind,mode:currentMode,attempt:0,profile:'auto',id:null,timer:null,busy:false,recoverySince:null};
 intents.set(key,intent);intent.busy=true;renderLiveList();
 let id;const monitorSocket=socket,connectionId=monitorSocket.id;
 try{
  ({id}=await emit(monitorSocket,'stream:request',{device:d.id,kind,mode:intent.mode}));
  intent.id=id;
  const config=await api('/webrtc/ice-servers',{mode:intent.mode});
  if(intents.get(key)!==intent||screen!=='live'||document.hidden||socket!==monitorSocket||!monitorSocket.connected||monitorSocket.id!==connectionId||cancelled.has(id))throw new Error('Sesión cancelada');
  const media=el(kind==='video'?'video':'audio');media.autoplay=true;media.muted=true;media.playsInline=true;media.controls=kind==='audio';
  const stream=new MediaStream(),tile=el('article',undefined,'tile'),body=el('div',undefined,'body'),state=el('span','Conectando…','small'),stats=el('div','Esperando datos reales…','stats');
  const p=new Peer(id,monitorSocket,config,t=>{stream.addTrack(t);media.srcObject=stream;media.play().catch(()=>{state.textContent='Pulsa Escuchar o reproducir';});},s=>{
   state.textContent=s==='connected'?'Conectado · esperando medios':s==='disconnected'?'Conexión inestable':s==='failed'?'Conexión fallida':'Conectando…';if(p.videoBadge&&s!=='connected'){p.videoBadge.textContent=s==='disconnected'?'Reconectando':'Conectando';p.videoBadge.dataset.live='false';}
   if(s==='connected'){clearTimeout(p.disconnectTimer);clearTimeout(p.connectTimer);p.disconnectTimer=null;p.connectTimer=null;p.connectedAt=Date.now();}
   if(s==='disconnected'&&!p.disconnectTimer)p.disconnectTimer=setTimeout(()=>closePeer(id,true,true),12000);
   if(s==='failed'||s==='closed')closePeer(id,true,true);
   else renderLiveList();
  });
  p.intent=intent;p.kind=kind;p.device=d.id;p.tile=tile;p.media=media;p.stats=stats;p.state=state;p.profile=intent.profile;p.adaptive={level:p.profile==='auto'?'480':p.profile,bad:0,good:0,changedAt:performance.now()};
  const listen=button('Escuchar',async()=>{
   if(!media.muted){media.muted=true;listen.textContent='Escuchar';listenId=null;return;}
   for(const other of peers.values())if(other.media){other.media.muted=true;if(other.listenButton)other.listenButton.textContent='Escuchar';}
   media.muted=false;listenId=id;
   try{await media.play();listen.textContent='Silenciar';}catch(e){media.muted=true;listenId=null;throw e;}
  });p.listenButton=listen;listen.disabled=!d.microphone;
  const controls=el('div',undefined,'actions'),stop=button('Detener',()=>forgetIntent(intent),'danger');controls.append(listen,stop);
  let visual=media;
  if(kind==='video'){
   const viewer=el('div',undefined,'video-viewer'),viewport=el('div',undefined,'video-viewport'),zoomControls=el('div',undefined,'zoom-controls');viewport.append(media);const loading=el('div',undefined,'video-loading');loading.append(el('div',undefined,'skeleton sk-video'),el('span','Esperando video…','video-loading-label'));viewport.append(loading);const info=el('div',undefined,'video-overlay'),badge=el('span','Conectando','video-live-badge'),meta=el('span',d.name,'video-overlay-meta');badge.dataset.live='false';info.append(badge,meta);viewport.append(info);p.videoBadge=badge;p.videoMeta=meta;p.deviceName=d.name;const revealVideo=()=>{if(media.videoWidth>0){loading.remove();if(p.pc.connectionState==='connected'){badge.textContent='En vivo';badge.dataset.live='true';}}};media.addEventListener('loadeddata',revealVideo);media.addEventListener('playing',revealVideo);viewer.append(viewport,zoomControls);visual=viewer;
   p.disposeZoom=attachZoom(media,viewport,zoomControls);
   const fullscreen=button('Pantalla completa',async()=>{if(document.fullscreenElement){await document.exitFullscreen();return;}if(viewer.requestFullscreen)await viewer.requestFullscreen();else if(media.webkitEnterFullscreen)media.webkitEnterFullscreen();else throw new Error('Pantalla completa no disponible');});
   fullscreen.classList.add('fullscreen-control');zoomControls.append(fullscreen);
   const voiceShortcut=makeTapTalk('Hablar');voiceShortcut.classList.add('video-voice-shortcut');viewer.append(voiceShortcut);
   const select=el('select');for(const [v,t] of [['auto','Automática'],['240','240p · Ahorro extremo'],['360','360p · Económico'],['480','480p · Equilibrado'],['720','720p · HD'],['1080','1080p · Si el equipo lo permite']]){const o=el('option',t);o.value=v;select.append(o);}
   select.value=p.profile;
   select.onchange=async()=>{p.profile=select.value;intent.profile=select.value;p.adaptive={level:select.value==='auto'?'480':select.value,bad:0,good:0,changedAt:performance.now()};try{await emit(socket,'stream:quality',{id,level:p.adaptive.level});}catch(e){notify(e.message);}};
   const quality=label('Calidad objetivo',select);quality.classList.add('quality-control');controls.append(quality);
  }
  const streamHeading=el('div',undefined,'stream-heading');streamHeading.append(el('h3',d.name),state);if(kind==='video'){tile.classList.add('video-tile');const detail=el('details',undefined,'stream-diagnostics');detail.append(el('summary','Detalles de transmisión'),stats);add(body,streamHeading,controls,detail);}else add(body,streamHeading,stats,controls);add(tile,visual,body);document.querySelector('#streams')?.append(tile);
  peers.set(id,p);p.connectTimer=setTimeout(()=>closePeer(id,true,true),25000);drain(id,p);await p.offer(kind);
  if(p.closed)throw new Error('Sesión cerrada');
  if(kind==='video'&&p.profile!=='auto')emit(socket,'stream:quality',{id,level:p.adaptive.level}).catch(()=>{});
  startStats(p);renderLiveList();
 }catch(e){if(id)closePeer(id,true,true);intent.id=null;if(!retry){forgetIntent(intent);throw e;}throw e;}
 finally{intent.busy=false;if(intents.get(key)===intent&&!intent.id)scheduleRecovery(intent);}
}
function startStats(p){
 let previous=null,totalR=0,totalS=0,totalRelay=0,totalDirect=0,tick=0,reading=false;
 p.heartbeat=setInterval(()=>emit(p.socket,'stream:heartbeat',{id:p.id}).catch(()=>closePeer(p.id,true,true)),12000);
 p.statsTimer=setInterval(async()=>{
  if(reading||p.closed)return;reading=true;
  try{
   const v=await readStats(p.pc),now=performance.now();
   if(p.closed)return;
   const changed=previous&&previous.source!==v.source;
   const dr=changed?0:previous?delta(previous.received,v.received):v.received,ds=changed?0:previous?delta(previous.sent,v.sent):v.sent;
   totalR+=dr;totalS+=ds;if(v.pathKnown){if(v.relay)totalRelay+=dr+ds;else totalDirect+=dr+ds;}
   p.path=v.pathKnown?(v.relay?'TURN':'Directa'):'Ruta sin identificar';
   const kbps=previous?Math.round((dr+ds)*8/(now-previous.time)):0;
   if(p.stats)p.stats.textContent=p.path+' · '+(v.height?v.height+'p · ':'')+(v.fps?v.fps+' fps · ':'')+kbps+' kbps · '+((totalR+totalS)/1e6).toFixed(2)+' MB';
   const decoded=v.frameMetric?v.frames:(p.media?.getVideoPlaybackQuality?.()?.totalVideoFrames??null);
   const frameKnown=Number.isFinite(decoded);
   const frozen=p.kind==='video'&&frameKnown&&previous?.decoded!=null&&decoded===previous.decoded;
   const progressed=p.kind==='video'?(frameKnown?decoded>(previous?.decoded||0):dr>0):dr>0;
   const stall=mediaStall(p.stallSince,now,progressed,p.pc.connectionState==='connected'&&frameKnown,p.kind);p.stallSince=stall.since;
   if(p.videoBadge&&p.pc.connectionState==='connected'){const live=progressed||(!frameKnown&&p.media.videoWidth>0);p.videoBadge.textContent=live?'En vivo':frozen?'Sin cuadros nuevos':'Esperando video';p.videoBadge.dataset.live=String(live);p.videoMeta.textContent=p.deviceName+(v.height?' · '+v.height+'p':'')+(v.selected?' · '+p.path:'');}
   if(p.intent&&progressed){p.goodMediaSince??=now;if(now-p.goodMediaSince>=60000){p.intent.attempt=0;p.intent.recoverySince=null;}}else p.goodMediaSince=null;
   if(p.state&&p.pc.connectionState==='connected')p.state.textContent=frozen?'Video sin cuadros nuevos':dr>0?'En vivo / conectado':'Sin datos nuevos';
   if(p.kind==='video'&&p.profile==='auto'&&previous&&p.pc.connectionState==='connected'){
    const lost=delta(previous.loss,v.loss),packets=delta(previous.packets,v.packets);
    const next=adapt(p.adaptive,{lossRatio:lost/Math.max(1,lost+packets),rtt:v.rtt??null,frozen:!!frozen},now);
    if(next.level!==p.adaptive.level)emit(p.socket,'stream:quality',{id:p.id,level:next.level}).catch(()=>{});
    p.adaptive=next;
   }
   p.usage={id:p.id,received:Math.round(totalR),sent:Math.round(totalS),relay:Math.round(totalRelay),direct:Math.round(totalDirect)};
   previous={...v,decoded,time:now};if(++tick%5===0)emit(p.socket,'usage:sync',p.usage).catch(()=>{});
   if(stall.recover&&p.intent&&!document.hidden&&screen==='live')closePeer(p.id,true,true);
  }catch{}finally{reading=false;}
 },3000);
}
function setVoiceProgress(text){const status=document.querySelector('#voice-progress');if(status)status.textContent=text;}
function makeTapTalk(label){
 const b=button(label,()=>{if(ptt?.mode==='tap'){stopTalk();return;}if(!ptt)startTalk(b,'tap');},'tap-talk');
 b.dataset.idleLabel=label;b.setAttribute('aria-pressed','false');return b;
}
function syncVoiceControls(){
 const target=voiceReceiver(devices),available=devicesReady&&!devicesError&&!!target?.online&&!!socket?.connected;
 const hold=document.querySelector('#talk-button');if(hold)hold.disabled=!available||ptt?.mode==='tap';
 for(const b of document.querySelectorAll('.tap-talk')){b.disabled=ptt?.mode==='hold'||(!available&&!ptt);b.textContent=ptt?.mode==='tap'?'Detener voz':b.dataset.idleLabel;b.setAttribute('aria-pressed',String(ptt?.mode==='tap'));}
}
function resumeMonitorMedia(){for(const p of peers.values())if(!p.camera&&p.media?.paused)p.media.play().catch(()=>{});}
async function enableTalk(attempt,p){
 if(ptt!==attempt||!p.receiverReady||p.pc.connectionState!=='connected'||attempt.activating||attempt.timer)return;
 attempt.activating=true;
 try{
  // Do not enable the microphone track until the server grants the first lease.
  await emit(p.socket,'audio:lease',{id:p.id,active:true});
  if(ptt!==attempt||p.closed)return;
  clearTimeout(attempt.connectTimeout);attempt.track.enabled=true;
  if(attempt.mode==='hold')setTalkLabel(attempt.button,'Hablando por '+attempt.target);
  setVoiceProgress('Hablando por '+attempt.target+' · Micrófono activo');resumeMonitorMedia();
  if(attempt.mode==='tap')attempt.maxTimer=setTimeout(()=>{if(ptt===attempt){stopTalk();notify('Voz detenida automáticamente tras 60 segundos.');}},MAX_TAP_TALK_MS);
  let pendingLease=false;
  const renew=()=>{
   if(ptt!==attempt||pendingLease)return;pendingLease=true;
   const deadline=setTimeout(()=>{if(ptt===attempt){stopTalk();notify('Se perdió la autorización de voz.');}},2500);
   emit(p.socket,'audio:lease',{id:p.id,active:true}).catch(()=>{if(ptt===attempt){stopTalk();notify('Se perdió la autorización de voz.');}}).finally(()=>{clearTimeout(deadline);pendingLease=false;});
  };
  attempt.timer=setInterval(renew,1000);
 }catch{if(ptt===attempt){stopTalk();notify('No se pudo autorizar la voz.');}}
}
async function startTalk(b,mode='hold'){
 if(ptt||!socket?.connected||screen!=='live'||document.hidden)return;
 const target=voiceReceiver(devices);
 if(!target?.online)return notify('El receptor de voz no está disponible');
 const current=socket,attempt={button:b,mode,id:null,track:null,timer:null,connectTimeout:null,maxTimer:null,target:target.name,targetId:target.id};ptt=attempt;
 attempt.connectTimeout=setTimeout(()=>{if(ptt===attempt){stopTalk();notify('No se pudo conectar la voz. Comprueba las bocinas, el permiso del micrófono y la conexión.');}},25000);b.classList.add('active');if(mode==='hold')setTalkLabel(b,'Conectando voz…');setVoiceProgress('Conectando voz…');syncVoiceControls();
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
  const track=stream.getAudioTracks()[0];if(!track){stream.getTracks().forEach(t=>t.stop());throw new Error('No se encontró un micrófono');}track.enabled=false;micPrepared=true;
  if(ptt!==attempt||socket!==current||document.hidden){stream.getTracks().forEach(t=>t.stop());return;}attempt.track=track;
  track.addEventListener('ended',()=>{if(ptt===attempt){stopTalk();notify('El micrófono dejó de estar disponible.');}},{once:true});
  const {id}=await emit(current,'stream:request',{device:target.id,kind:'talk',mode:currentMode});attempt.id=id;
  if(ptt!==attempt||socket!==current){track.stop();if(current.connected)emit(current,'stream:stop',{id}).catch(()=>{});return;}
  const config=await api('/webrtc/ice-servers',{mode:currentMode});
  if(ptt!==attempt||socket!==current||cancelled.has(id)){track.stop();if(current.connected)emit(current,'stream:stop',{id}).catch(()=>{});return;}
  const p=new Peer(id,current,config,()=>{},state=>{
   if(ptt!==attempt)return;
   if(state==='connected'){
    if(mode==='hold')setTalkLabel(b,'Verificando bocinas…');setVoiceProgress('Verificando bocinas…');enableTalk(attempt,p);
   }else if(state==='failed'||state==='disconnected'||state==='closed')stopTalk();
  });
  p.kind='talk';peers.set(id,p);drain(id,p);await p.offer('talk',track);if(!p.closed&&ptt===attempt)startStats(p);
 }catch(e){if(ptt===attempt){stopTalk();notify(e.name==='NotAllowedError'?'Permite el micrófono del teléfono y pulsa Preparar micrófono.':e.message);}}
}
function resetTalk(a){
 ptt=null;if(a.track){a.track.enabled=false;a.track.stop();}clearInterval(a.timer);clearTimeout(a.connectTimeout);clearTimeout(a.maxTimer);a.button.classList.remove('active');
 if(a.mode==='hold')setTalkLabel(a.button,'Mantener pulsado para hablar');
 setVoiceProgress('Micrófono apagado');syncVoiceControls();resumeMonitorMedia();
}
function stopTalk(send=true){
 const a=ptt;if(!a)return;resetTalk(a);
 if(a.id){if(send&&socket?.connected)emit(socket,'audio:lease',{id:a.id,active:false}).catch(()=>{});closePeer(a.id,send);}
}
function closePeer(id,send,recover=false){
 const p=peers.get(id);peers.delete(id);
 if(p?.intent){p.intent.id=null;if(intents.get(p.intent.key)===p.intent){if(recover)scheduleRecovery(p.intent);else{intents.delete(p.intent.key);clearTimeout(p.intent.timer);}}}
 pending.delete(id);cancelled.add(id);
 if(p){clearInterval(p.heartbeat);clearInterval(p.statsTimer);clearInterval(p.voiceStats);clearTimeout(p.voiceExpiry);clearTimeout(p.audioReadyTimer);clearTimeout(p.controlLease);clearTimeout(p.disconnectTimer);clearTimeout(p.connectTimer);if(p.gain)p.gain.gain.value=0;p.source?.disconnect();p.gain?.disconnect();p.disposeZoom?.();if(p.media){p.media.pause();p.media.srcObject=null;}p.voiceStream=null;p.close();p.tile?.remove();}
 if(ptt?.id===id)resetTalk(ptt);
 if(send&&socket?.connected&&(!p||p.socket===socket))emit(socket,'stream:stop',{id,...(p?.usage?{usage:{received:p.usage.received,sent:p.usage.sent,relay:p.usage.relay,direct:p.usage.direct}}:{})}).catch(()=>{});
 renderCameraState();renderLiveList();
}
function stopMonitors(){stopTalk();for(const intent of [...intents.values()])forgetIntent(intent);for(const [id,p] of peers)if(!p.camera)closePeer(id,true);}
function skeletonRows(count=3){const block=el('div',undefined,'skeleton-rows');block.setAttribute('role','status');block.setAttribute('aria-label','Cargando contenido');for(let i=0;i<count;i++){const row=el('div',undefined,'sk-row');row.append(el('div',undefined,'skeleton sk-icon'),el('div',undefined,'skeleton sk-line'));block.append(row);}return block;}
async function renderActivity(){
 heading('HISTORIAL','Actividad','Eventos de conexión y detección local. No se guardan imágenes ni audio.');
 const p=panel('Últimos eventos'),loading=skeletonRows(5);p.classList.add('activity-panel');p.append(loading);root.append(p);
 try{const items=await api('/activity');loading.remove();if(!items.length){p.append(el('p','No hay eventos todavía.'));return;}const filters=el('div',undefined,'activity-filters'),select=el('select'),timeline=el('div',undefined,'activity-timeline');const names=[...new Set(items.map(i=>i.name).filter(Boolean))];for(const [value,text] of [['','Todas las cámaras'],...names.map(n=>[n,n])]){const option=el('option',text);option.value=value;select.append(option);}select.setAttribute('aria-label','Filtrar por cámara');filters.append(select);p.append(filters,timeline);const labels={camara_disponible:'Cámara conectada',camara_desconectada:'Cámara desconectada',monitor_conectado:'Monitoreo iniciado',monitor_desconectado:'Monitoreo finalizado',credencial_renovada:'Credencial renovada',movimiento_detectado:'Movimiento detectado',sonido_detectado:'Sonido fuerte detectado'};const paint=()=>{timeline.replaceChildren();for(const i of items.filter(x=>!select.value||x.name===select.value)){const row=el('article',undefined,'activity-event'),symbol=el('span',undefined,'event-icon'),copy=el('div',undefined,'event-copy');symbol.append(lineIcon(i.event_type==='credencial_renovada'?'M12 3l8 4v5c0 4-3 7-8 9-5-2-8-5-8-9V7z M8 12l3 3 5-6':'M3 6h13v12H3z M16 10l5-3v10l-5-3'));copy.append(el('strong',labels[i.event_type]||i.event_type.replaceAll('_',' ')),el('span',i.name||'Dispositivo','small'));const time=el('time',new Date(i.created_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}),'small');time.dateTime=i.created_at;row.append(symbol,copy,time);timeline.append(row);}};select.onchange=paint;paint();}catch(e){loading.remove();p.append(el('p',e.message,'error'));}
}
async function renderSettings(){
 const version=renderVersion;
 heading('PREFERENCIAS','Ajustes','Conexión, consumo y privacidad.');
 const p=panel('Diagnóstico ICE'),sel=el('select');for(const [v,t] of [['auto','Automático'],['stun','Solo STUN'],['relay','TURN obligatorio (puede generar consumo)']]){const o=el('option',t);o.value=v;sel.append(o);}sel.value=currentMode;sel.onchange=()=>{currentMode=sel.value;};
 p.append(label('Modo para próximas conexiones',sel),el('p','TURN requiere configuración y revisión de cuotas del proveedor. La opción automática prefiere conexión directa.'),button('Probar configuración',async()=>{const v=await api('/webrtc/ice-servers',{mode:currentMode});notify(v.iceServers.length+' configuración(es) ICE recibida(s). Falta probar una conexión real.');}));
 const usage=panel('Consumo aproximado de hoy');usage.append(el('p','Se mide el tráfico en el monitor. No equivale exactamente a los datos facturados.'));
 const usageLoading=skeletonRows(1);usage.append(usageLoading);
 const install=panel('Preferencias · Instalación y pantalla');
 const wake=input('checkbox');wake.checked=wakeRequested;wake.disabled=!navigator.wakeLock;wake.onchange=()=>{wakeRequested=wake.checked;updateWakeLock();};
 install.append(label(' Mantener pantalla activa ',wake),el('p',navigator.wakeLock?'El sistema operativo puede cancelar esta función.':'Este navegador no ofrece Screen Wake Lock.'));
 if(installPrompt)install.append(button('Instalar Vigilancia Canela',async()=>{const prompt=installPrompt;installPrompt=null;await prompt.prompt();render();},'primary'));
 else install.append(el('p','En Chrome o Edge utiliza Instalar aplicación si está disponible. En iPhone, Safari > Compartir > Añadir a pantalla de inicio.'));
 const diagnostic=panel('Diagnóstico técnico');
 diagnostic.append(el('p','Contexto seguro: '+(window.isSecureContext?'Sí':'No')+' · WebRTC: '+(typeof RTCPeerConnection==='function'?'Disponible':'No disponible')+' · Cámara/micrófono: '+(navigator.mediaDevices?.getUserMedia?'API disponible':'No disponible')+' · Canal de control: '+(socket?.connected?'Conectado':'Sin conexión')));
 diagnostic.append(button('Copiar diagnóstico sin credenciales',async()=>{const result={secure:window.isSecureContext,webrtc:typeof RTCPeerConnection==='function',media:!!navigator.mediaDevices?.getUserMedia,control:!!socket?.connected,iceMode:currentMode,online:devices.filter(d=>d.online).length,stationReconnects,monitorRecoveries,connections:[...peers.values()].filter(p=>!p.camera).map(p=>({kind:p.kind,state:p.pc.connectionState,path:p.path||'pendiente'}))};await navigator.clipboard.writeText(JSON.stringify(result,null,2));notify('Diagnóstico copiado');}));
 const relay=panel('Presupuesto estimado TURN');
 const relayLoading=skeletonRows(1);relay.append(relayLoading);
 const alerts=panel('Avisos en tiempo real'),alertToggle=input('checkbox');alertToggle.checked=liveAlerts;alertToggle.onchange=()=>{liveAlerts=alertToggle.checked;try{localStorage.setItem('vc_live_alerts',String(liveAlerts));}catch{notify('No se pudo guardar la preferencia en este navegador.');}if(!liveAlerts)document.querySelector('#live-alerts')?.remove();};alerts.append(label(' Mostrar avisos dentro de la aplicación ',alertToggle),el('p','Recibe avisos mientras estás utilizando el monitor. Los eventos se conservan en Actividad. Para avisos con la aplicación cerrada, configura Notificaciones en el teléfono.'));
 const layout=el('div',undefined,'settings-layout');layout.append(install,alerts,createPushPanel(),p,usage,relay,createUsagePanel(devices),diagnostic);const privacy=panel('Seguridad y privacidad');privacy.append(el('p','Monitoreo privado con credenciales de dispositivo. No se guardan grabaciones.'),button('Administrar cámaras',()=>setPage('devices')));layout.append(privacy,createSecurityPanel(()=>endOwnerSession('Contraseña actualizada. Inicia sesión con la nueva contraseña.')),createRecoverySettings());root.append(layout,button('Cerrar sesión',async()=>{stopMonitors();await api('/auth/logout',{});endOwnerSession();},'danger'));
 await Promise.all([api('/usage').then(v=>{if(version===renderVersion)usage.append(el('h2',((Number(v.received)+Number(v.sent))/1e6).toFixed(2)+' MB'));}).catch(e=>usage.append(el('p',e.message))).finally(()=>usageLoading.remove()),api('/usage/relay').then(v=>{if(version===renderVersion)relay.append(el('h2',(v.estimated/1e9).toFixed(3)+' / '+(v.limit/1e9).toFixed(0)+' GB'),el('p',v.enabled?'TURN autorizado. Al alcanzar el umbral se bloquean nuevas credenciales.':'TURN deshabilitado: conexión directa únicamente.'),el('p','Estimación local, no cuota de Cloudflare. Las sesiones activas y otros consumos pueden generar cargos.'));}).catch(e=>relay.append(el('p',e.message))).finally(()=>relayLoading.remove())]);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!cameraActive)stopMonitors();updateWakeLock();});
window.addEventListener('blur',()=>stopTalk());
window.addEventListener('storage',e=>{if((e.key!==STATION_KEY&&e.key!==null)||!cameraActive)return;const saved=readStation(localStorage);if(saved?.id!==cameraId){stopStation({external:true});return;}if(stationPreference?.detection&&JSON.stringify(saved.detection)!==JSON.stringify(stationPreference.detection)){stopDetection('Detenida por cambio de autorización local');detectionConfig.resume=false;}stationPreference=saved;updateDetectionControls();});
window.addEventListener('hashchange',()=>{if(pairingId()&&ownerAuthenticated&&!cameraActive)setPage('pair-approve');});
window.addEventListener('pageshow',e=>{if(e.persisted)boot();});
window.addEventListener('pagehide',()=>{stopDetection();wakeRequested=false;updateWakeLock();stopMonitors();for(const id of [...peers.keys()])closePeer(id,true);socket?.disconnect();clearTimeout(stationBootRetry);clearTimeout(stationRetry);clearTimeout(handshakeRetry);});
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
boot();
