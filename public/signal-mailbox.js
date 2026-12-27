// Bounded early-signal buffer. Each stream owns one timer, not one per ICE packet.
export class SignalMailbox {
 constructor({maxStreams=30,maxSignals=64,ttl=20000,schedule=setTimeout,cancel=clearTimeout}={}){
  Object.assign(this,{maxStreams,maxSignals,ttl,schedule,cancel});this.entries=new Map();
 }
 push(id,value){
  let entry=this.entries.get(id);
  if(!entry){
   if(this.entries.size>=this.maxStreams)return false;
   entry={values:[],timer:null};this.entries.set(id,entry);
   entry.timer=this.schedule(()=>{if(this.entries.get(id)===entry)this.delete(id);},this.ttl);
  }
  if(entry.values.length>=this.maxSignals)return false;
  entry.values.push(value);return true;
 }
 delete(id){const entry=this.entries.get(id);if(!entry)return;this.entries.delete(id);this.cancel(entry.timer);}
 drain(id){const values=this.entries.get(id)?.values||[];this.delete(id);return values;}
 clear(){for(const id of this.entries.keys())this.delete(id);}
}
export class ClosedStreams {
 constructor({max=512,ttl=60000,clock=Date.now}={}){Object.assign(this,{max,ttl,clock});this.entries=new Map();}
 prune(){const now=this.clock();for(const [id,expires] of this.entries)if(expires<=now)this.entries.delete(id);}
 has(id){this.prune();return this.entries.has(id);}
 add(id){this.prune();if(this.entries.has(id))return;while(this.entries.size>=this.max)this.entries.delete(this.entries.keys().next().value);this.entries.set(id,this.clock()+this.ttl);}
}
