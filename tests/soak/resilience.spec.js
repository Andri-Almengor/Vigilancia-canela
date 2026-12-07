import {test,expect} from '@playwright/test';
import {spawn} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import pg from 'pg';

const url='http://127.0.0.1:3142',duration=Number(process.env.SOAK_SECONDS||90);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function serverMetrics(pid){
 // Linux process stats only; RSS/CPU not inferred on other operating systems.
 if(process.platform!=='linux')return null;
 try{
  const [status,stat]=await Promise.all([readFile('/proc/'+pid+'/status','utf8'),readFile('/proc/'+pid+'/stat','utf8')]);
  const fields=stat.slice(stat.lastIndexOf(')')+2).split(' ');
  return {rssKiB:Number(status.match(/^VmRSS:\s+(\d+)/m)?.[1]||0),cpuTicks:Number(fields[11])+Number(fields[12])};
 }catch{return null;}
}
async function instrument(context){
 await context.addInitScript(()=>{
  const Native=window.RTCPeerConnection,original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  const peers=new Set(),tracks=new Set();let created=0,closed=0,voiceClicks=0;
  document.addEventListener('click',e=>{if(e.isTrusted&&e.target.closest?.('.video-voice-shortcut'))voiceClicks++;},true);
  window.RTCPeerConnection=class extends Native{
   constructor(...args){super(...args);peers.add(this);created++;}
   close(){if(peers.delete(this))closed++;return super.close();}
  };
  navigator.mediaDevices.getUserMedia=async(...args)=>{
   const stream=await original(...args);for(const t of stream.getTracks())tracks.add(t);return stream;
  };
  window.__soakState=()=>{
   for(const t of tracks)if(t.readyState==='ended')tracks.delete(t);
   return {peers:peers.size,created,closed,liveTracks:tracks.size,voiceClicks,connectionStates:[...peers].map(p=>p.connectionState)};
  };
  const WS=window.WebSocket,connections=new Set();
  window.WebSocket=class extends WS{constructor(...args){super(...args);connections.add(this);this.addEventListener('close',()=>connections.delete(this),{once:true});}};
  window.__soakDisconnect=()=>{for(const s of connections)if(s.readyState===WebSocket.OPEN)s.close(4000,'soak reconnect');};
 });
}
async function rendererMetrics(session){
 const {metrics}=await session.send('Performance.getMetrics');
 const pick=name=>metrics.find(m=>m.name===name)?.value??null;
 return {heapBytes:pick('JSHeapUsedSize'),taskSeconds:pick('TaskDuration')};
}
test('resistencia: video decodificado, voz, detección, recuperación y liberación de recursos',async({browser},info)=>{
 const pool=new pg.Pool({connectionString:process.env.SOAK_DATABASE_URL,max:1});
 try{
  const result=await pool.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public'");
  if(result.rows[0].n!==0)throw Error('La base canela_soak debe estar vacía. No se borrarán datos automáticamente.');
 }finally{await pool.end();}
 const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,NODE_ENV:'development',PORT:'3142',APP_BASE_URL:url,DATABASE_URL:process.env.SOAK_DATABASE_URL,SESSION_SECRET:'s'.repeat(64),SETUP_TOKEN:'t'.repeat(64),TURN_PROVIDER:'none',TURN_ALLOW_RELAY:'false',STUN_URLS:'',PUSH_ENABLED:'false'},stdio:'ignore'});
 let camContext,monitorContext,started=Date.now(),completed=false,cycles=0,recoveries=0,voiceChecks=0;
 const samples=[],report={requestedSeconds:duration,media:'synthetic',environment:process.platform,server:'local PostgreSQL / no TURN / no Push'};
 try{
  await expect.poll(async()=>{try{return (await fetch(url+'/health',{signal:AbortSignal.timeout(1000)})).ok;}catch{return false;}},{timeout:60000}).toBe(true);
  camContext=await browser.newContext({permissions:['camera','microphone']});
  monitorContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,permissions:['microphone']});
  await instrument(camContext);await instrument(monitorContext);
  const camera=await camContext.newPage(),monitor=await monitorContext.newPage();
  await camera.goto(url);await camera.getByPlaceholder('Nombre de usuario').fill('owner-soak');await camera.getByPlaceholder('Mínimo 12 caracteres').fill('password-soak-123');await camera.getByPlaceholder('Credencial de instalación').fill('t'.repeat(64));await camera.getByRole('button',{name:'Crear propietario'}).click();
  await camera.getByRole('button',{name:'Configurar esta cámara'}).click();await camera.getByPlaceholder('Ej. Habitación de Canela').fill('Soak');await camera.getByRole('button',{name:'Activar modo cámara'}).click();
  await expect(camera.getByText('Cámara disponible. Esperando conexión')).toBeVisible({timeout:25000});
  await camera.getByLabel('Detectar movimiento').check();await camera.getByLabel('Restaurar detección automáticamente').check();await camera.getByRole('button',{name:'Activar detección',exact:true}).click();
  await expect(camera.locator('#detection-state')).toContainText('Activa',{timeout:15000});
  await camera.getByRole('button',{name:'Habilitar audio'}).click();
  await monitor.goto(url);await monitor.getByPlaceholder('Nombre de usuario').fill('owner-soak');await monitor.getByPlaceholder('Mínimo 12 caracteres').fill('password-soak-123');await monitor.getByRole('button',{name:'Iniciar sesión'}).click();
  await expect(monitor.getByText('Todo tranquilo por aquí')).toBeVisible();await monitor.getByRole('button',{name:'Preparar micrófono',exact:true}).tap();
  const cdpCamera=await camContext.newCDPSession(camera),cdpMonitor=await monitorContext.newCDPSession(monitor);
  await cdpCamera.send('Performance.enable');await cdpMonitor.send('Performance.enable');
  async function videoProgress(){
   const video=monitor.locator('video');
   await expect.poll(()=>video.evaluate(v=>v.videoWidth),{timeout:35000}).toBeGreaterThan(0);
   const before=await video.evaluate(v=>v.getVideoPlaybackQuality().totalVideoFrames);
   await expect.poll(()=>video.evaluate(v=>v.getVideoPlaybackQuality().totalVideoFrames),{timeout:10000}).toBeGreaterThan(before);
  }
  async function sample(phase){
   const [cameraState,monitorState,cameraRenderer,monitorRenderer,node]=await Promise.all([camera.evaluate(()=>window.__soakState()),monitor.evaluate(()=>window.__soakState()),rendererMetrics(cdpCamera),rendererMetrics(cdpMonitor),serverMetrics(child.pid)]);
   samples.push({elapsedSeconds:Math.round((Date.now()-started)/1000),phase,cameraState,monitorState,cameraRenderer,monitorRenderer,node});
   expect(cameraState.peers).toBeLessThanOrEqual(2);expect(monitorState.peers).toBeLessThanOrEqual(2);
   expect(cameraState.liveTracks).toBeLessThanOrEqual(4);expect(monitorState.liveTracks).toBeLessThanOrEqual(1);
  }
  async function voice(){
   const shortcut=monitor.locator('.video-voice-shortcut');
   const before=(await monitor.evaluate(()=>window.__soakState())).voiceClicks;
   await expect(shortcut).toBeEnabled();await shortcut.tap();
   try{
    await expect.poll(async()=>(await monitor.evaluate(()=>window.__soakState())).voiceClicks,{timeout:5000}).toBe(before+1);
    await expect(camera.getByText('Voz remota autorizada')).toBeVisible({timeout:30000});
   }catch(error){
    // Only synthetic test data; no media, credentials, device identifiers or SDP.
    const [monitorState,cameraState]=await Promise.all([
     monitor.evaluate(()=>({ ...window.__soakState(),hidden:document.hidden,voice:document.querySelector('#voice-progress')?.textContent,pressed:document.querySelector('.video-voice-shortcut')?.getAttribute('aria-pressed'),notice:document.querySelector('.notice')?.textContent })),
     camera.evaluate(()=>({...window.__soakState(),voice:document.querySelector('#voice-state')?.textContent,details:document.querySelector('#voice-details')?.textContent}))
    ]);report.voiceFailure={monitorState,cameraState};console.log('VOICE_FAILURE '+JSON.stringify(report.voiceFailure));throw error;
   }
   await videoProgress();await sample('voice');
   await monitor.locator('.video-voice-shortcut').tap();
   await expect(camera.getByText('Voz remota en silencio')).toBeVisible({timeout:10000});
   await expect.poll(()=>monitor.evaluate(()=>window.__soakState().liveTracks)).toBe(0);voiceChecks++;
  }
  async function idle(){
   await monitor.getByRole('button',{name:'Detener',exact:true}).click();
   await expect(camera.getByText('Cámara disponible. Esperando conexión')).toBeVisible({timeout:15000});
   await expect.poll(()=>camera.evaluate(()=>window.__soakState().peers)).toBe(0);
   await expect.poll(()=>monitor.evaluate(()=>window.__soakState().peers)).toBe(0);
   await expect.poll(()=>camera.evaluate(()=>window.__soakState().liveTracks)).toBe(1); // only opt-in motion detector
   await expect.poll(()=>monitor.evaluate(()=>window.__soakState().liveTracks)).toBe(0);
   await sample('idle');cycles++;
  }
  started=Date.now();const end=started+duration*1000;
  const cycleMs=duration<=180?30000:300000;
  while(Date.now()<end){
   await monitor.getByRole('button',{name:'Ver',exact:true}).click();await videoProgress();await voice();
   if(recoveries===0||cycles%3===0){
    const old=await monitor.locator('video').elementHandle();
    await camera.evaluate(()=>window.__soakDisconnect());
    await expect.poll(()=>old.evaluate(v=>v.isConnected),{timeout:35000}).toBe(false);
    await videoProgress();await expect(camera.locator('#detection-state')).toContainText('Activa',{timeout:15000});recoveries++;
   }
   const cycleEnd=Math.min(end,Date.now()+cycleMs);
   while(Date.now()<cycleEnd){
    await videoProgress();await sample('live');await sleep(Math.min(5000,Math.max(0,cycleEnd-Date.now())));
   }
   await idle();
  }
  await camera.getByRole('button',{name:'Detener detección',exact:true}).click();
  await expect.poll(()=>camera.evaluate(()=>window.__soakState().liveTracks)).toBe(0);
  await camera.getByRole('button',{name:'Detener modo cámara'}).click();
  await expect.poll(()=>camera.evaluate(()=>localStorage.getItem('vc_station_mode_v1'))).toBe(null);
  await sample('stopped');completed=true;
 }finally{
  Object.assign(report,{completed,elapsedSeconds:Math.round((Date.now()-started)/1000),cycles,recoveries,voiceChecks,samples});
  await writeFile(info.outputPath('soak-report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({completed,cycles,recoveries,voiceChecks,samples:samples.length,elapsedSeconds:report.elapsedSeconds}));
  await monitorContext?.close();await camContext?.close();child.kill('SIGTERM');
 }
});
