import test from 'node:test';
import assert from 'node:assert/strict';
import {retryDelay,mayRecover,MAX_RETRIES} from '../public/recovery.js';
test('retroceso exponencial con variación y máximo aproximado',()=>{
 assert.equal(retryDelay(1,()=>.5),1000);
 assert.equal(retryDelay(4,()=>.5),8000);
 assert.equal(retryDelay(12,()=>.5),30000);
});
test('recuperación solo visible, activa y autorizada, con intentos limitados',()=>{
 const s={attempt:0,visible:true,live:true,connected:true,available:true};
 assert.equal(mayRecover(s),true);
 for(const key of ['visible','live','connected','available'])assert.equal(mayRecover({...s,[key]:false}),false);
 assert.equal(mayRecover({...s,attempt:MAX_RETRIES}),false);
});

import {recoveryAction,mediaStall,RECOVERY_WINDOW_MS,STALL_MS} from '../public/recovery.js';
test('espera sin gastar intentos mientras estación o transporte no están disponibles',()=>{
 const base={attempt:2,elapsed:1000,visible:true,live:true,connected:true,available:true};
 assert.equal(recoveryAction(base),'retry');
 assert.equal(recoveryAction({...base,available:false}),'wait');
 assert.equal(recoveryAction({...base,connected:false}),'wait');
 assert.equal(recoveryAction({...base,elapsed:RECOVERY_WINDOW_MS}),'stop');
 assert.equal(recoveryAction({...base,attempt:MAX_RETRIES}),'stop');
 assert.equal(recoveryAction({...base,visible:false}),'stop');
});
test('video conectado sin cuadros nuevos recupera tras umbral; audio y progreso no disparan',()=>{
 assert.deepEqual(mediaStall(null,100,false,true,'video'),{since:100,recover:false});
 assert.equal(mediaStall(100,100+STALL_MS,false,true,'video').recover,true);
 assert.equal(mediaStall(100,100+STALL_MS,true,true,'video').recover,false);
 assert.equal(mediaStall(100,100+STALL_MS,false,true,'audio').recover,false);
 assert.equal(mediaStall(100,100+STALL_MS,false,false,'video').recover,false);
});
