export function emit(socket,name,data={}){
 if(!socket?.connected)return Promise.reject(new Error('Servidor sin conexión'));
 return new Promise((resolve,reject)=>socket.timeout(12000).emit(name,data,(err,result)=>err?reject(new Error('Servidor sin respuesta')):result?.ok?resolve(result):reject(new Error(result?.error||'Operación rechazada'))));
}
export async function api(path,body,method){
 const res=await fetch('/api'+path,{method:method||(body===undefined?'GET':'POST'),credentials:'same-origin',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(45000):undefined});
 const data=await res.json();if(!res.ok)throw new Error(data.error||'Error de servidor');return data;
}
export class Peer {
 constructor(id,socket,config,onTrack,onState){
  this.id=id;this.socket=socket;this.pc=new RTCPeerConnection(config);this.pending=[];this.chain=Promise.resolve();this.closed=false;this.local=[];this.queued=0;this.connectionId=socket.id;
  this.pc.onicecandidate=e=>{if(e.candidate&&!this.closed)emit(socket,'rtc:signal',{id,candidate:e.candidate.toJSON()}).catch(()=>{});};
  this.pc.ontrack=e=>{if(!this.closed)onTrack(e.track);else e.track.stop();};
  this.pc.onconnectionstatechange=()=>{if(!this.closed)onState(this.pc.connectionState);};
 }
 isCurrent(){return !this.closed&&this.socket.connected&&this.socket.id===this.connectionId;}
 signal(data){
  if(!this.isCurrent())return Promise.resolve();
  if(this.queued>=64)return Promise.reject(new Error('Demasiadas señales pendientes'));
  this.queued++;
  this.chain=this.chain.then(async()=>{
   if(!this.isCurrent())return;
   if(data.description){
    await this.pc.setRemoteDescription(data.description);
    if(!this.isCurrent())return;
    for(const c of this.pending.splice(0))await this.pc.addIceCandidate(c);
    if(data.description.type==='offer'){
     await this.prepareAnswer?.();if(!this.isCurrent())return;
     await this.pc.setLocalDescription(await this.pc.createAnswer());if(!this.isCurrent())return;
     await emit(this.socket,'rtc:signal',{id:this.id,description:this.pc.localDescription.toJSON()});
    }
   }else if(data.candidate){if(this.pc.remoteDescription)await this.pc.addIceCandidate(data.candidate);else{if(this.pending.length>=64)throw new Error('Demasiados candidatos ICE pendientes');this.pending.push(data.candidate);}}
  }).finally(()=>{this.queued--;});
  return this.chain;
 }
 async offer(kind,track){
  if(kind==='video')this.pc.addTransceiver('video',{direction:'recvonly'});
  if(kind!=='talk')this.pc.addTransceiver('audio',{direction:'recvonly'});
  else{const t=this.pc.addTransceiver('audio',{direction:'sendonly'});if(track){this.local.push(track);await t.sender.replaceTrack(track);}}
  if(!this.isCurrent())throw new Error('Sesión cerrada');
  await this.pc.setLocalDescription(await this.pc.createOffer());
  if(!this.isCurrent())throw new Error('Sesión cerrada');
  await emit(this.socket,'rtc:signal',{id:this.id,description:this.pc.localDescription.toJSON()});
 }
 close(){if(this.closed)return;this.closed=true;this.pending.length=0;this.pc.onicecandidate=this.pc.ontrack=this.pc.onconnectionstatechange=null;for(const t of this.local.splice(0))t.stop();for(const receiver of this.pc.getReceivers())receiver.track?.stop();this.pc.close();this.prepareAnswer=null;}
}
export async function readStats(pc){
 const stats=await pc.getStats();let received=0,sent=0,loss=0,packets=0,frames=0,frameMetric=false,fps=0,height=0,rtt=null,relay=false,selected=false,pathKnown=false;
 const transport=[...stats.values()].find(r=>r.type==='transport'&&r.selectedCandidatePairId);
 const pair=transport&&stats.get(transport.selectedCandidatePairId);
 if(pair){selected=true;received=pair.bytesReceived||0;sent=pair.bytesSent||0;rtt=pair.currentRoundTripTime;const candidates=[stats.get(pair.localCandidateId),stats.get(pair.remoteCandidateId)];relay=candidates.some(c=>c?.candidateType==='relay');pathKnown=relay||candidates.every(c=>['host','srflx','prflx'].includes(c?.candidateType));}
 for(const r of stats.values())if(r.type==='inbound-rtp'&&!r.isRemote){
  if(!pair)received+=r.bytesReceived||0;loss+=Math.max(0,r.packetsLost||0);packets+=r.packetsReceived||0;
  if(r.kind==='video'||r.mediaType==='video'){fps=r.framesPerSecond||0;height=r.frameHeight||0;if(Number.isFinite(r.framesDecoded)){frameMetric=true;frames+=r.framesDecoded;}}
 }else if(!pair&&r.type==='outbound-rtp'&&!r.isRemote)sent+=r.bytesSent||0;
 return {received,sent,loss,packets,frames,frameMetric,fps,height,rtt,relay,selected,pathKnown,source:pair?'pair:'+pair.id:'rtp'};
}
export function delta(previous,current){return Math.max(0,current>=previous?current-previous:current);}
