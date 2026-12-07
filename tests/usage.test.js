import test from 'node:test';
import assert from 'node:assert/strict';
import {usageIncrement,usageReport} from '../server/usage.js';
test('incrementos acumulados no duplican ni reclasifican tráfico previo',()=>{
 const old={bytes_received:'100',bytes_sent:'10',relay_bytes:'20',direct_bytes:'80'};
 assert.deepEqual(usageIncrement(old,{received:200,sent:20,relay:30,direct:170}).diff,{received:100,sent:10,relay:10,direct:90});
 assert.equal(usageIncrement(old,{received:99,sent:10,relay:20,direct:80}),null);
 assert.equal(usageIncrement(old,{received:100,sent:10,relay:30,direct:80}),null);
 assert.deepEqual(usageIncrement(old,{received:100,sent:10,relay:20,direct:80}).diff,{received:0,sent:0,relay:0,direct:0});
});
test('reporte conserva días vacíos, cámara, tráfico desconocido y totales',async()=>{
 const db={query:async()=>({rows:[{day:'2026-12-01',received:null},{day:'2026-12-02',device_id:'a',name:'Canela',received:'80',sent:'20',relay:'10',direct:'60'},{day:'2026-12-02',device_id:'b',name:'Sala',received:'20',sent:'0',relay:'0',direct:'20'}]})};
 const r=await usageReport(db,'week');assert.equal(r.days.length,2);assert.equal(r.days[0].total,0);assert.equal(r.days[1].total,120);assert.equal(r.devices.length,2);assert.equal(r.totals.unknown,30);assert.equal(r.totals.direct,80);
});
