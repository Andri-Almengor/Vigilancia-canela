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
