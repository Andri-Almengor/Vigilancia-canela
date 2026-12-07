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
