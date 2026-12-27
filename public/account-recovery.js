import {api} from './rtc.js';
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
function field(labelText,type,autocomplete){const label=make('label',labelText),input=make('input');input.type=type;input.required=true;input.autocomplete=autocomplete;label.append(input);return {label,input};}
function button(text,fn,cls){const b=make('button',text,cls);b.type='button';b.onclick=fn;return b;}
export function createRecoverySettings(){
 const panel=make('section',undefined,'panel recovery-settings'),status=make('p','Consultando código de recuperación…','small');
 status.setAttribute('aria-live','polite');
 const password=field('Contraseña actual','password','current-password');password.input.minLength=12;password.input.maxLength=128;
 const form=make('form'),submit=make('button','Generar código de emergencia','primary'),result=make('div',undefined,'recovery-code');
 submit.type='submit';result.hidden=true;form.append(password.label,submit);
 panel.append(make('h2','Recuperación de contraseña'),make('p','Genera un código de emergencia de un solo uso y guárdalo fuera de la aplicación en un gestor de contraseñas. No podremos volver a mostrarlo. Generar otro código o cambiar la contraseña invalida el anterior.'),status,form,result);
 let busy=false;
 api('/auth/recovery').then(r=>{if(!busy&&result.hidden)status.textContent=r.enabled?'Código de emergencia configurado.':'No tienes un código de emergencia configurado.';}).catch(e=>{if(!busy)status.textContent=e.message;});
 form.onsubmit=async event=>{
  event.preventDefault();if(busy||!confirm('¿Generar un código nuevo? El anterior dejará de funcionar.'))return;
  busy=true;submit.disabled=true;result.replaceChildren();result.hidden=true;
  try{
   const {code}=await api('/auth/recovery/generate',{password:password.input.value});
   if(!panel.isConnected)return;
   const output=make('input');output.readOnly=true;output.value=code;output.setAttribute('aria-label','Código de emergencia generado');output.autocomplete='off';output.spellcheck=false;
   result.append(make('strong','Guarda este código ahora'),output,button('Copiar código',async()=>{try{await navigator.clipboard.writeText(output.value);status.textContent='Código copiado. Guárdalo en un lugar seguro y limpia el portapapeles.';}catch{output.select();}}),button('Ya lo guardé',()=>{output.value='';result.replaceChildren();result.hidden=true;status.textContent='Código configurado.';}));
   result.hidden=false;status.textContent='Código nuevo generado. No lo compartas.';
  }catch(e){status.textContent=e.message;}finally{password.input.value='';busy=false;submit.disabled=false;}
 };
 return panel;
}
export function createRecoveryForm(onBack,onSuccess){
 const panel=make('section',undefined,'panel auth recovery-settings'),form=make('form'),status=make('p','','small');
 status.setAttribute('aria-live','polite');
 const code=field('Código de emergencia','password','off'),password=field('Nueva contraseña','password','new-password'),confirm=field('Confirmar nueva contraseña','password','new-password');
 code.input.minLength=64;code.input.maxLength=64;code.input.spellcheck=false;
 for(const f of [password,confirm]){f.input.minLength=12;f.input.maxLength=128;}
 const submit=make('button','Restablecer contraseña','primary');submit.type='submit';
 form.append(code.label,password.label,confirm.label,submit);panel.append(make('h1','Recuperar acceso'),make('p','Utiliza el código de emergencia generado previamente. Se consumirá y se cerrarán las sesiones de propietario; las cámaras seguirán autorizadas. Si no lo tienes, no existe un restablecimiento automático.'),form,status,button('Volver al inicio de sesión',onBack));
 form.onsubmit=async e=>{
  e.preventDefault();if(submit.disabled)return;
  if(password.input.value!==confirm.input.value){status.textContent='Las contraseñas no coinciden';return;}
  submit.disabled=true;
  try{await api('/auth/recovery/reset',{code:code.input.value,newPassword:password.input.value});onSuccess();}
  catch(error){status.textContent=error.message;}
  finally{for(const f of [code,password,confirm])f.input.value='';submit.disabled=false;}
 };
 return panel;
}
