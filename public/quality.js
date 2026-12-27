export const profiles=Object.freeze({
 '240':{height:240,fps:5,bitrate:150000},
 '360':{height:360,fps:10,bitrate:350000},
 '480':{height:480,fps:15,bitrate:700000},
 '720':{height:720,fps:24,bitrate:1500000},
 '1080':{height:1080,fps:30,bitrate:3000000}
});
const levels=Object.keys(profiles).sort((a,b)=>Number(a)-Number(b));
// Three degraded samples to descend, ten healthy samples to climb.
export function adapt(state,sample,now){
 const poor=sample.lossRatio>0.08||sample.rtt>0.65||sample.frozen;
 const good=sample.lossRatio<0.02&&sample.rtt!==null&&sample.rtt<0.25&&!sample.frozen;
 const next={...state,bad:poor?state.bad+1:0,good:good?state.good+1:0};
 if(now-state.changedAt<15000)return next;
 const i=levels.indexOf(state.level);
 if(next.bad>=3&&i>0)return {level:levels[i-1],bad:0,good:0,changedAt:now};
 if(next.good>=10&&i<levels.indexOf('720'))return {level:levels[i+1],bad:0,good:0,changedAt:now};
 return next;
}
export async function applyQuality(pc,level){
 const profile=profiles[level];if(!profile)throw new Error('Perfil inválido');
 const sender=pc.getSenders().find(s=>s.track?.kind==='video');
 if(!sender)return false;
 const params=sender.getParameters();
 if(!params.encodings?.length)return false;
 const height=sender.track.getSettings().height||profile.height;
 for(const encoding of params.encodings){
  encoding.maxBitrate=profile.bitrate;
  encoding.maxFramerate=profile.fps;
  encoding.scaleResolutionDownBy=Math.max(1,height/profile.height);
 }
 try{await sender.setParameters(params);return true;}
 catch{return false;}
}
