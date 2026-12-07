import {motionScore,soundScore,detectionGate} from './detection.js';

const stopTracks=stream=>stream?.getTracks().forEach(t=>t.stop());
export class LocalDetector {
 constructor({hardware,motion,sound,sensitivity,onEvent,onError,voiceActive}){
  this.hardware=hardware;this.motion=!!motion;this.sound=!!sound;this.onEvent=onEvent;this.onError=onError;this.voiceActive=voiceActive;
  this.motionGate=detectionGate({enabled:this.motion,sensitivity,cooldownMs:60000});
  this.soundGate=detectionGate({enabled:this.sound,sensitivity,cooldownMs:60000});
  this.stopped=false;this.previous=null;
 }
 async start(){
  if(!this.motion&&!this.sound)throw new Error('Selecciona al menos una detección');
  try{
   if(this.sound){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)throw new Error('El navegador no admite análisis de sonido');
    this.context=new Context();
    let timer;
    try{await Promise.race([this.context.resume(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('No se pudo habilitar el análisis de sonido')),5000);})]);}finally{clearTimeout(timer);}
    if(this.stopped)return;
    if(this.context.state!=='running')throw new Error('El análisis de sonido está bloqueado');
   }
   const stream=await navigator.mediaDevices.getUserMedia({video:this.motion?this.hardware.video:false,audio:this.sound?this.hardware.audio:false});
   if(this.stopped){stopTracks(stream);return;}
   this.stream=stream;
   for(const track of stream.getTracks())track.addEventListener('ended',()=>this.fail('Un dispositivo de detección dejó de estar disponible'),{once:true});
   if(this.motion){
    this.video=document.createElement('video');this.video.muted=true;this.video.playsInline=true;this.video.srcObject=new MediaStream(stream.getVideoTracks());
    await this.video.play();
    if(this.stopped)return;
    this.canvas=document.createElement('canvas');this.canvas.width=64;this.canvas.height=36;
    this.pixels=this.canvas.getContext('2d',{willReadFrequently:true});
    if(!this.pixels)throw new Error('No se pudo preparar el análisis de imagen');
   }
   if(this.sound){
    this.source=this.context.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
    this.analyser=this.context.createAnalyser();this.analyser.fftSize=2048;
    this.source.connect(this.analyser); // Never connect detector input to the loudspeakers.
    this.samples=new Float32Array(this.analyser.fftSize);
   }
   if(!this.stopped)this.timer=setInterval(()=>this.sample(),500);
  }catch(error){if(this.stopped)return;this.stop();throw error;}
 }
 sample(){
  if(this.stopped)return;
  try{
   const now=performance.now();
   if(this.motion&&this.video?.readyState>=2&&this.video.videoWidth>0){
    this.pixels.drawImage(this.video,0,0,64,36);
    const rgba=this.pixels.getImageData(0,0,64,36).data,gray=new Uint8Array(64*36);
    for(let i=0;i<gray.length;i++){const j=i*4;gray[i]=Math.round(.299*rgba[j]+.587*rgba[j+1]+.114*rgba[j+2]);}
    if(this.previous&&this.motionGate(motionScore(this.previous,gray),now))this.onEvent('motion');
    this.previous=gray;
   }
   if(this.sound&&this.context?.state!=='running'){this.fail('El navegador suspendió el análisis de sonido. Vuelve a activarlo localmente.');return;}
   if(this.sound&&!this.voiceActive()){
    this.analyser.getFloatTimeDomainData(this.samples);
    if(this.soundGate(soundScore(this.samples),now))this.onEvent('sound');
    this.samples.fill(0);
   }
  }catch{this.fail('No se pudo continuar el análisis local');}
 }
 clone(kind){
  if(this.stopped)return null;
  const track=this.stream?.getTracks().find(t=>t.kind===kind&&t.readyState==='live');
  return track?.clone()||null;
 }
 fail(message){if(this.stopped)return;this.stop();this.onError(message);}
 stop(){
  if(this.stopped)return;
  this.stopped=true;clearInterval(this.timer);stopTracks(this.stream);this.stream=null;
  if(this.video){this.video.pause();this.video.srcObject=null;}
  this.source?.disconnect();this.analyser?.disconnect();this.context?.close().catch(()=>{});
  this.previous=null;this.samples?.fill(0);if(this.canvas){this.canvas.width=0;this.canvas.height=0;}
 }
}
// Share available detector sources with authorized WebRTC sessions, without stopping
// the detector or leaking tracks if the remaining hardware acquisition fails.
export async function acquireStationMedia(constraints,detector){
 const tracks=[],missing={video:false,audio:false};
 try{
  for(const kind of ['video','audio']){
   if(!constraints[kind])continue;
   const clone=detector?.clone(kind);
   if(clone)tracks.push(clone);else missing[kind]=constraints[kind];
  }
  if(missing.video||missing.audio){const extra=await navigator.mediaDevices.getUserMedia(missing);tracks.push(...extra.getTracks());}
  return new MediaStream(tracks);
 }catch(error){tracks.forEach(t=>t.stop());throw error;}
}
