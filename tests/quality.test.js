import test from 'node:test';
import assert from 'node:assert/strict';
import {adapt,applyQuality,profiles} from '../public/quality.js';
test('histéresis: baja solo tras tres muestras malas y tiempo mínimo',()=>{
 let s={level:'480',bad:0,good:0,changedAt:0};
 for(let i=0;i<2;i++)s=adapt(s,{lossRatio:.12,rtt:.7,frozen:false},16000+i*3000);
 assert.equal(s.level,'480');
 s=adapt(s,{lossRatio:.12,rtt:.7,frozen:false},22000);assert.equal(s.level,'360');
 assert.equal(adapt(s,{lossRatio:.2,rtt:1,frozen:true},23000).level,'360');
});
test('sube con diez muestras buenas sostenidas, no supera 720p en auto',()=>{
 let s={level:'480',bad:0,good:0,changedAt:0};
 for(let i=0;i<10;i++)s=adapt(s,{lossRatio:0,rtt:.1,frozen:false},16000+i*3000);
 assert.equal(s.level,'720');
 for(let i=0;i<15;i++)s=adapt(s,{lossRatio:0,rtt:.1,frozen:false},46000+i*3000);
 assert.equal(s.level,'720');
});
test('limita emisor sin ampliar resolución de origen',async()=>{
 let assigned;const sender={track:{kind:'video',getSettings:()=>({height:720})},getParameters:()=>({encodings:[{}]}),setParameters:async p=>{assigned=p;}};
 assert.equal(await applyQuality({getSenders:()=>[sender]},'240'),true);
 assert.equal(assigned.encodings[0].scaleResolutionDownBy,3);
 assert.equal(assigned.encodings[0].maxBitrate,profiles['240'].bitrate);
 await applyQuality({getSenders:()=>[sender]},'1080');assert.equal(assigned.encodings[0].scaleResolutionDownBy,1);
});
