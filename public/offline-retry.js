import {STATION_KEY,readStation} from './station.js';
const title=document.querySelector('#offline-title'),message=document.querySelector('#offline-message'),stop=document.querySelector('#offline-stop');
let timer=null,attempt=0,checking=false,stopped=false;
function reset(){stopped=true;clearTimeout(timer);title.textContent='Sin conexión';message.textContent='Modo cámara detenido. No se activará automáticamente.';stop.hidden=true;}
function schedule(){
 if(stopped||!readStation(localStorage))return;
 clearTimeout(timer);timer=setTimeout(check,Math.min(60000,5000*2**Math.min(attempt++,4)));
}
async function check(){
 if(checking||stopped||!readStation(localStorage))return;
 if(!navigator.onLine){schedule();return;}
 checking=true;
 try{
  const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),30000);
  try{
   const response=await fetch('/health',{cache:'no-store',signal:controller.signal});
   if(response.ok&&(await response.json()).ok===true&&!stopped&&readStation(localStorage)){location.replace('/');return;}
  }finally{clearTimeout(deadline);}
 }catch{}finally{checking=false;}
 schedule();
}
if(readStation(localStorage)){
 title.textContent='Modo cámara guardado';
 message.textContent='El servidor no está disponible. Esta estación volverá a la aplicación automáticamente cuando se restablezca la conexión. No se están transmitiendo medios.';
 stop.hidden=false;stop.onclick=()=>{try{localStorage.removeItem(STATION_KEY);reset();}catch{message.textContent='No se pudo borrar la preferencia. Elimina los datos del sitio para detener la activación persistente.';}};
 window.addEventListener('online',()=>{clearTimeout(timer);check();});
 window.addEventListener('storage',e=>{if((e.key===STATION_KEY||e.key===null)&&!readStation(localStorage))reset();});
 schedule();
}
