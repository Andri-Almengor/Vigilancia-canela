import test from 'node:test';
import assert from 'node:assert/strict';
import {STATION_KEY,saveStation,readStation,parseStation,hardwareFor} from '../public/station.js';
const id='12345678-1234-1234-1234-123456789abc';
test('persistencia local conserva intención y dispositivos, no credenciales',()=>{
 const m=new Map(),store={setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k),removeItem:k=>m.delete(k)};
 const saved=saveStation(store,id,'cam','mic');assert.deepEqual(readStation(store),saved);
 assert.equal(Object.keys(JSON.parse(m.get(STATION_KEY))).length,4);
 assert.equal(hardwareFor({id,video:true,microphone:false,speaker:true},saved).audio,false);
 assert.equal(hardwareFor({id:'other',video:true},saved),null);
 store.removeItem(STATION_KEY);assert.equal(readStation(store),null);
 assert.equal(parseStation('broken'),null);
 assert.equal(parseStation('{"version":2}'),null);
});
