import test from 'node:test';
import assert from 'node:assert/strict';

// Initial detector primitives. Inputs are transient samples, not recordings.
// Invalid samples fail closed; a new baseline is needed after a pause.
export function motionScore(previous,current){
 if(!previous||!current||previous.length!==current.length||!current.length)return 0;
 let sum=0;
 for(let i=0;i<current.length;i++){
  if(!Number.isFinite(previous[i])||!Number.isFinite(current[i]))return 0;
  sum+=Math.abs(current[i]-previous[i]);
 }
 return Math.min(1,sum/(255*current.length));
}
export function soundScore(samples){
 if(!samples?.length)return 0;
 let sum=0;
 for(const sample of samples){if(!Number.isFinite(sample))return 0;sum+=sample*sample;}
 return Math.min(1,Math.sqrt(sum/samples.length));
}
export function detectionGate({enabled=false,paused=false,sensitivity=50,cooldownMs=15000}={}){
 let last=-Infinity;
 return (score,now)=>{
  if(!enabled||paused||!Number.isFinite(score)||!Number.isFinite(now)||!Number.isFinite(sensitivity)||!Number.isFinite(cooldownMs))return false;
  const threshold=0.30-0.27*Math.max(0,Math.min(100,sensitivity))/100;
  if(score<threshold||now-last<Math.max(0,cooldownMs))return false;
  last=now;return true;
 };
}
test('motion score detects change, ignores initial or invalid frames',()=>{
 assert.equal(motionScore(null,[255]),0);
 assert.equal(motionScore([0,255],[0,255]),0);
 assert.equal(motionScore([0,0],[255,255]),1);
 assert.equal(motionScore([0],[NaN]),0);
 assert.equal(motionScore([0],[0,1]),0);
});
test('sound score uses normalized RMS, not stored audio',()=>{
 assert.equal(soundScore([0,0]),0);
 assert.equal(soundScore([-.5,.5]),.5);
 assert.equal(soundScore([NaN]),0);
});
test('opt-in, pause, sensitivity and cooldown fail closed',()=>{
 assert.equal(detectionGate()(1,0),false);
 assert.equal(detectionGate({enabled:true,paused:true})(1,0),false);
 assert.equal(detectionGate({enabled:true,sensitivity:0})(.1,0),false);
 const gate=detectionGate({enabled:true,sensitivity:100,cooldownMs:15000});
 assert.equal(gate(.1,0),true);
 assert.equal(gate(1,14999),false);
 assert.equal(gate(1,15000),true);
 assert.equal(gate(NaN,30000),false);
});
