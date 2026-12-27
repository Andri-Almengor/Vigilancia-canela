import test from 'node:test';import assert from 'node:assert/strict';
import {SignalMailbox,ClosedStreams} from '../public/signal-mailbox.js';
import {emit,Peer} from '../public/rtc.js';
test('early signals have one timer per stream and bounded entries',()=>{
 const timers=new Map();let id=0;
 const m=new SignalMailbox({maxStreams:2,maxSignals:2,schedule:fn=>{timers.set(++id,fn);return id;},cancel:n=>timers.delete(n)});
 assert.equal(m.push('a',1),true);assert.equal(m.push('a',2),true);assert.equal(m.push('a',3),false);
 assert.equal(timers.size,1);assert.equal(m.push('b',4),true);assert.equal(m.push('c',5),false);
 assert.deepEqual(m.drain('a'),[1,2]);assert.equal(timers.size,1);[...timers.values()][0]();assert.deepEqual(m.drain('b'),[]);
 m.push('c',7);m.clear();assert.equal(timers.size,0);
});
test('closed-stream tombstones expire without per-id timers and stay bounded',()=>{
 let now=0;const m=new ClosedStreams({max:2,ttl:60,clock:()=>now});
 m.add('a');m.add('b');m.add('c');assert.equal(m.has('a'),false);assert.equal(m.has('b'),true);
 now=60;assert.equal(m.has('b'),false);assert.equal(m.has('c'),false);
});
test('disconnected socket never queues a control message',async()=>{
 await assert.rejects(emit({connected:false,timeout(){throw Error('must not send');}},'audio:lease'),/sin conexión/);
});
test('closed peer releases tracks, handlers and buffered candidates',async()=>{
 const original=globalThis.RTCPeerConnection;let stopped=0,closed=0;
 globalThis.RTCPeerConnection=class {getReceivers(){return [{track:{stop(){stopped++;}}}];}close(){closed++;}};
 try{
  const socket={connected:true,id:'first'},p=new Peer('id',socket,{},()=>{},()=>{});p.local.push({stop(){stopped++;}});p.pending.push({});
  socket.id='next';assert.equal(p.isCurrent(),false);await p.signal({candidate:{}});
  p.close();p.close();assert.equal(stopped,2);assert.equal(closed,1);assert.equal(p.pending.length,0);assert.equal(p.pc.ontrack,null);
 }finally{globalThis.RTCPeerConnection=original;}
});
