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
