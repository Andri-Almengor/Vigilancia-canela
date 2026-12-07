import {api} from './rtc.js';
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const date=value=>new Date(value).toLocaleString('es-CR',{timeZone:'America/Costa_Rica'});
export function createSecurityPanel(onPasswordChanged){
 const panel=make('section',undefined,'panel security-panel'),list=make('div',undefined,'session-list'),status=make('p','Consultando sesiones…','small');
 status.setAttribute('aria-live','polite');
 panel.append(make('h2','Sesiones y contraseña'),make('p','Las sesiones de propietario duran 7 días. Cerrar una sesión detiene su monitoreo y sus avisos Push, pero no desautoriza las cámaras registradas.'),status,list);
 let busy=false;
 const refresh=make('button','Actualizar sesiones'),revoke=make('button','Cerrar otras sesiones','danger');
 refresh.type=revoke.type='button';panel.append(refresh,revoke);
 const form=make('form',undefined,'password-form');form.append(make('h3','Cambiar contraseña'));
 const fields={};
 for(const [key,title,auto] of [['currentPassword','Contraseña actual','current-password'],['newPassword','Nueva contraseña','new-password'],['confirm','Confirmar nueva contraseña','new-password']]){
  const label=make('label',title),field=make('input');field.type='password';field.required=true;field.minLength=12;field.maxLength=128;field.autocomplete=auto;label.append(field);fields[key]=field;form.append(label);
 }
 const submit=make('button','Cambiar contraseña','primary');submit.type='submit';form.append(make('p','Al cambiar la contraseña se cierran todas las sesiones de propietario, incluida esta. Las estaciones conservan su autorización independiente.','small'),submit);panel.append(form);
 function controls(){for(const b of panel.querySelectorAll('button'))b.disabled=busy;}
 async function load(){
  list.replaceChildren(make('div',undefined,'skeleton sk-card'));
  try{
   const sessions=await api('/auth/sessions');if(!panel.isConnected)return;
   list.replaceChildren();status.textContent=sessions.length+' sesión(es) activas';
   for(const session of sessions){
    const row=make('div',undefined,'session-row'),copy=make('div');copy.append(make('strong',session.current?'Esta sesión':'Otra sesión'),make('p','Inicio: '+date(session.created_at),'small'),make('p','Vence: '+date(session.expires_at),'small'));row.append(copy);
    if(!session.current){const b=make('button','Cerrar sesión remota','danger');b.type='button';b.onclick=()=>act(async()=>{if(!window.confirm('¿Cerrar esta sesión de propietario?'))return;await api('/auth/sessions/'+encodeURIComponent(session.id)+'/revoke',{});await load();});row.append(b);}
    list.append(row);
   }
  }catch(error){list.replaceChildren();status.textContent=error.message;}
 }
 async function act(fn){if(busy)return;busy=true;controls();try{await fn();}catch(error){status.textContent=error.message;}finally{busy=false;controls();}}
 refresh.onclick=()=>act(load);
 revoke.onclick=()=>act(async()=>{if(!window.confirm('¿Cerrar todas las demás sesiones de propietario? Las cámaras permanecerán autorizadas.'))return;await api('/auth/revoke-others',{});await load();});
 form.onsubmit=event=>{
  event.preventDefault();if(fields.newPassword.value!==fields.confirm.value){status.textContent='Las nuevas contraseñas no coinciden';return;}
  if(!window.confirm('¿Cambiar contraseña y cerrar todas las sesiones de propietario?'))return;
  act(async()=>{try{await api('/auth/password',{currentPassword:fields.currentPassword.value,newPassword:fields.newPassword.value});onPasswordChanged();}finally{for(const field of Object.values(fields))field.value='';}});
 };
 queueMicrotask(()=>act(load));return panel;
}
