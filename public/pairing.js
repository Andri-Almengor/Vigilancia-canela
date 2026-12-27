import {api} from './rtc.js';
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function pairingId(value=location.hash){
 const text=String(value).trim();if(idPattern.test(text))return text;
 try{const u=new URL(text,location.origin);if(u.origin!==location.origin)return null;const id=new URLSearchParams(u.hash.slice(1)).get('vincular');return idPattern.test(id||'')?id:null;}catch{return null;}
}
function button(text,fn,cls){const b=make('button',text,cls);b.type='button';b.onclick=fn;return b;}
function label(text,field){const l=make('label',text);l.append(field);return l;}
export function createPairingRequest(onLinked,onBack){
 const p=make('section',undefined,'panel pairing-panel'),status=make('p','Sin solicitud activa','small');status.setAttribute('aria-live','polite');
 p.append(make('h2','Vincular esta computadora'),make('p','Autoriza desde otro dispositivo donde hayas iniciado sesión como propietario. Aquí no necesitas introducir la contraseña.'));
 const form=make('form'),name=make('input');name.placeholder='Ej. Habitación de Canela';name.required=true;name.maxLength=80;
 const fields={};form.append(label('Nombre de la cámara',name));
 for(const [k,text] of [['video','Cámara'],['microphone','Micrófono'],['speaker','Bocinas']]){const c=make('input');c.type='checkbox';c.checked=true;fields[k]=c;form.append(label(text,c));}
 const submit=make('button','Generar solicitud','primary');submit.type='submit';form.append(submit);p.append(form,status);
 const request=make('div',undefined,'pairing-request');request.hidden=true;p.append(request);
 let current=null,busy=false,timer;
 const back=button('Volver',()=>{clearTimeout(timer);onBack();});p.append(back);
 async function act(fn){if(busy)return;busy=true;for(const b of p.querySelectorAll('button'))b.disabled=true;try{await fn();}catch(error){status.textContent=error.message;}finally{busy=false;for(const b of p.querySelectorAll('button'))b.disabled=false;}}
 function reset(message){clearTimeout(timer);current=null;request.replaceChildren();request.hidden=true;form.hidden=false;status.textContent=message;}
 function countdown(){
  if(!p.isConnected||!current)return;
  const left=Math.max(0,Math.ceil((Date.parse(current.expires_at)-Date.now())/1000));
  if(!left){reset('La solicitud venció. Genera una nueva.');return;}
  status.textContent='Solicitud válida durante '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+' · Esperando autorización';
  timer=setTimeout(countdown,1000);
 }
 form.onsubmit=event=>{event.preventDefault();act(async()=>{
  const capabilities=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.checked]));
  if(!Object.values(capabilities).some(Boolean))throw new Error('Selecciona al menos una capacidad');
  current=await api('/pairing/start',{name:name.value,...capabilities});
  if(!p.isConnected)return;
  form.hidden=true;request.hidden=false;
  const code=make('input');code.readOnly=true;code.value=current.id;code.setAttribute('aria-label','Código de vinculación');
  const url=make('input');url.readOnly=true;url.value=current.approvalUrl;url.setAttribute('aria-label','Enlace de autorización');
  const image=make('img');image.className='pairing-qr';image.alt='Código QR para autorizar esta computadora';image.width=320;image.height=320;if(typeof current.qr==='string'&&current.qr.startsWith('data:image/png;base64,'))image.src=current.qr;
  request.append(make('p','Escanea el QR con la cámara de tu teléfono o introduce el código en Cámaras → Autorizar computadora.'),image,label('Código',code),label('Enlace',url),button('Copiar enlace',async()=>{try{await navigator.clipboard.writeText(url.value);status.textContent='Enlace copiado';}catch{url.select();}}),button('Completar vinculación',()=>act(async()=>{
   const result=await api('/pairing/claim',{id:current.id,claim:current.claim});
   if(result.pending){status.textContent='El propietario todavía no autorizó la solicitud.';return;}
   reset('Computadora vinculada. Activa el modo cámara localmente.');onLinked();
  }),'primary'),button('Cancelar solicitud',()=>act(async()=>{await api('/pairing/cancel',{id:current.id,claim:current.claim});reset('Solicitud cancelada');}),'danger'));
  countdown();
 });};
 return p;
}
export function createPairingApproval(onDone){
 const p=make('section',undefined,'panel pairing-panel'),status=make('p','Introduce el código que aparece en la computadora.','small'),form=make('form'),code=make('input'),details=make('div');
 code.placeholder='Código o enlace de vinculación';code.value=pairingId()||'';code.required=true;code.autocomplete='off';code.spellcheck=false;status.setAttribute('aria-live','polite');
 const submit=make('button','Revisar solicitud','primary');submit.type='submit';form.append(label('Código de vinculación',code),submit);p.append(make('h2','Autorizar computadora'),make('p','Revisa el nombre y las capacidades. Autoriza únicamente una computadora que reconozcas.'),form,status,details);
 let busy=false;
 async function act(fn){if(busy)return;busy=true;for(const b of p.querySelectorAll('button'))b.disabled=true;try{await fn();}catch(error){status.textContent=error.message;}finally{busy=false;for(const b of p.querySelectorAll('button'))b.disabled=false;}}
 function clearLink(){if(pairingId())history.replaceState(null,'',location.pathname+location.search);}
 code.oninput=()=>details.replaceChildren();
 form.onsubmit=event=>{event.preventDefault();act(async()=>{
  details.replaceChildren();const id=pairingId(code.value);if(!id)throw new Error('Código de vinculación inválido');
  const row=await api('/pairing/inspect',{id});
  details.append(make('h3',row.name),make('p',[row.video?'Cámara':null,row.microphone?'Micrófono':null,row.speaker?'Bocinas':null].filter(Boolean).join(' · ')),make('p','Vence: '+new Date(row.expires_at).toLocaleTimeString('es-CR')));
  if(!row.approved)details.append(button('Autorizar esta computadora',()=>act(async()=>{if(!confirm('¿Reconoces esta computadora y autorizas las capacidades indicadas?'))return;await api('/pairing/approve',{id});clearLink();details.replaceChildren();status.textContent='Autorizada. Pulsa Completar vinculación en la computadora.';}),'primary'));
  details.append(button('Rechazar solicitud',()=>act(async()=>{await api('/pairing/reject',{id});clearLink();details.replaceChildren();status.textContent='Solicitud rechazada.';}),'danger'));status.textContent=row.approved?'Ya autorizada; falta completar en la computadora.':'Revisa y confirma.';
 });};
 p.append(button('Volver a cámaras',()=>{clearLink();onDone();}));
 return p;
}
