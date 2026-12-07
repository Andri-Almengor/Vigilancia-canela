import test from 'node:test';
import assert from 'node:assert/strict';
import {STATION_KEY,saveStation,readStation,parseStation,hardwareFor,saveStationDetection,resumableDetection} from '../public/station.js';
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

test('restauración de detección es opt-in, ligada a estación y capacidades',()=>{
 const m=new Map(),store={setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k),removeItem:k=>m.delete(k)};
 saveStation(store,id,'cam','mic');
 assert.equal(resumableDetection(readStation(store),{video:true,audio:true}),null);
 const settings={resume:true,motion:true,sound:false,sensitivity:65};
 saveStationDetection(store,id,settings);
 assert.deepEqual(resumableDetection(readStation(store),{video:true,audio:false}),settings);
 assert.equal(resumableDetection(readStation(store),{video:false,audio:true}),null);
 assert.throws(()=>saveStationDetection(store,'other',settings));
 assert.throws(()=>saveStationDetection(store,id,{...settings,sensitivity:101}));
 saveStationDetection(store,id,null);assert.equal(readStation(store).detection,undefined);
 store.removeItem(STATION_KEY);assert.throws(()=>saveStationDetection(store,id,settings));
});
