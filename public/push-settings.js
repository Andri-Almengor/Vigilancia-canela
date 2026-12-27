import {api} from './rtc.js';
const make=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
function keyBytes(key){return Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'=')),c=>c.charCodeAt(0));}
function sameKey(subscription,key){const current=new Uint8Array(subscription.options.applicationServerKey||new ArrayBuffer(0));return current.length===key.length&&current.every((v,i)=>v===key[i]);}
export function createPushPanel(){
 const panel=make('section');panel.className='panel push-settings';panel.append(make('h2','Notificaciones en el teléfono'));
 const status=make('p','Comprobando compatibilidad…');status.setAttribute('aria-live','polite');panel.append(status);
 if(!window.isSecureContext||!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)){
  status.textContent='Este navegador no admite Web Push en este contexto. En iPhone instala la aplicación desde Safari en la pantalla de inicio y ábrela desde allí.';return panel;
 }
 const prefs={};for(const [id,text] of [['motion','Movimiento'],['sound','Sonidos fuertes'],['presence','Conexión y desconexión']]){
  const l=make('label',text),c=make('input');c.type='checkbox';c.checked=true;c.disabled=true;prefs[id]=c;l.append(c);panel.append(l);
 }
 const enable=make('button','Activar notificaciones'),disable=make('button','Desactivar notificaciones'),test=make('button','Enviar notificación de prueba');
 for(const b of [enable,disable,test]){b.type='button';b.disabled=true;panel.append(b);}
 enable.className='primary';disable.className='danger';
 panel.append(make('p','Solo se muestran avisos genéricos en la pantalla bloqueada. No incluyen imágenes, audio ni nombres de cámaras. Al cerrar sesión o vencer tu sesión (7 días), debes habilitarlas nuevamente.'));
 let registration,config,subscription,registered=false,busy=false;
 function controls(){
  const supported=!!registration&&!!config?.enabled,allowed=Notification.permission!=='denied';
  enable.disabled=busy||!supported||!allowed;disable.disabled=busy||!subscription;test.disabled=busy||!supported||!registered;
  enable.textContent=registered?'Guardar preferencias':'Activar notificaciones';
  for(const c of Object.values(prefs))c.disabled=busy||!supported;
 }
 async function refresh(){
  subscription=await registration.pushManager.getSubscription();registered=false;
  if(subscription){
   try{const result=await api('/push/status',{endpoint:subscription.endpoint});registered=result.registered;if(result.preferences)for(const [k,c] of Object.entries(prefs))c.checked=result.preferences[k];}
   catch{status.textContent='No se pudo consultar la suscripción de este dispositivo.';controls();return;}
  }
  status.textContent=!config.enabled?'Web Push pendiente de configuración en Render.':Notification.permission==='denied'?'Permiso bloqueado. Habilita las notificaciones en los ajustes del navegador.':registered?'Notificaciones habilitadas en este dispositivo.':'Notificaciones desactivadas en este dispositivo.';
  controls();
 }
 async function act(fn){if(busy)return;busy=true;controls();try{await fn();}catch(error){status.textContent=error.message||'No se pudo completar la acción';}finally{busy=false;controls();}}
 enable.onclick=()=>act(async()=>{
  const preferences=Object.fromEntries(Object.entries(prefs).map(([k,c])=>[k,c.checked]));
  if(!Object.values(preferences).some(Boolean))throw new Error('Selecciona al menos un tipo de alerta');
  const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  if(permission!=='granted')throw new Error('El permiso de notificaciones no fue concedido');
  const key=keyBytes(config.publicKey);
  if(subscription&&!sameKey(subscription,key)){await api('/push/unsubscribe',{endpoint:subscription.endpoint});await subscription.unsubscribe();subscription=null;registered=false;}
  subscription||=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  const data=subscription.toJSON();
  await api('/push/subscribe',{endpoint:data.endpoint,keys:{p256dh:data.keys.p256dh,auth:data.keys.auth},preferences});
  await refresh();
 });
 disable.onclick=()=>act(async()=>{if(subscription){await api('/push/unsubscribe',{endpoint:subscription.endpoint});registered=false;await subscription.unsubscribe();}await refresh();});
 test.onclick=()=>act(async()=>{await api('/push/test',{endpoint:subscription.endpoint});status.textContent='Prueba aceptada por el servicio push. Comprueba si aparece en tu teléfono.';});
 (async()=>{
  try{
   config=await api('/push/config');
   let timer;try{registration=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('No se pudo preparar el servicio de notificaciones. Recarga la aplicación.')),8000);})]);}finally{clearTimeout(timer);}
   await refresh();
  }catch(error){status.textContent=error.message||'No se pudo preparar Web Push';controls();}
 })();
 return panel;
}
