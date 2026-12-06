import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {io} from 'socket.io-client';
const url='http://127.0.0.1:3139';
const db=process.env.TEST_DATABASE_URL;
if(!db)throw new Error('TEST_DATABASE_URL requerida; usar exclusivamente una base de prueba vacía');
const setup='x'.repeat(64);
const req=async(path,{body,cookie,method,origin=url}={})=>{
 const res=await fetch(url+path,{method:method||(body===undefined?'GET':'POST'),headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const json=await res.json();return {status:res.status,json,cookie:res.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ')};
};
const connect=(cookie,mode='monitor')=>new Promise((resolve,reject)=>{
 const s=io(url,{auth:{mode},transports:['websocket'],extraHeaders:{Origin:url,Cookie:cookie},reconnection:false,timeout:4000});
 s.once('connect',()=>resolve(s));s.once('connect_error',e=>{s.close();reject(e);});
});
const emit=(s,n,d)=>new Promise((resolve,reject)=>s.timeout(4000).emit(n,d,(e,r)=>e?reject(e):resolve(r)));
test('migración, propietario, origen, credenciales de cámara y revocación',async t=>{
 const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,NODE_ENV:'development',PORT:'3139',APP_BASE_URL:url,DATABASE_URL:db,SESSION_SECRET:'s'.repeat(64),SETUP_TOKEN:setup,TURN_PROVIDER:'none'},stdio:'ignore'});
 t.after(()=>{child.kill();});
 for(let i=0;i<80;i++){try{if((await req('/health')).status===200)break;}catch{}await new Promise(r=>setTimeout(r,250));}
 assert.equal((await req('/health')).status,200);
 assert.equal((await req('/api/devices')).status,401);
 assert.equal((await req('/api/auth/setup',{body:{username:'owner',password:'password-test-123',token:setup},origin:'https://evil.test'})).status,403);
 const owner=await req('/api/auth/setup',{body:{username:'owner',password:'password-test-123',token:setup}});assert.equal(owner.status,200);
 assert.equal((await req('/api/auth/setup',{body:{username:'owner',password:'password-test-123',token:setup}})).status,409);
 await assert.rejects(connect(''));
 const camera=await req('/api/devices',{cookie:owner.cookie,body:{name:'Test',video:true,microphone:true,speaker:true}});assert.equal(camera.status,201);
 const monitor=await connect(owner.cookie);t.after(()=>monitor.close());
 assert.equal((await emit(monitor,'camera:activate',{id:camera.json.id})).ok,false);
 const cam=await connect(camera.cookie,'camera');t.after(()=>cam.close());
 assert.equal((await emit(cam,'camera:activate',{id:camera.json.id})).ok,true);
 assert.equal((await req('/api/devices',{cookie:camera.cookie})).status,401);
 assert.equal((await emit(cam,'stream:request',{device:camera.json.id,kind:'video',mode:'stun'})).ok,false);
 assert.equal((await req('/api/webrtc/ice-servers',{cookie:camera.cookie,body:{mode:'stun'}})).status,403);
 assert.equal((await req('/api/devices',{cookie:owner.cookie})).json[0].online,true);
 const stream=await emit(monitor,'stream:request',{device:camera.json.id,kind:'video',mode:'stun'});assert.equal(stream.ok,true);
 assert.equal((await req('/api/webrtc/ice-servers',{cookie:camera.cookie,body:{id:stream.id,mode:'stun'}})).status,200);
 assert.equal((await req('/api/webrtc/ice-servers',{cookie:camera.cookie,body:{id:stream.id,mode:'auto'}})).status,403);
 const stranger=await connect(owner.cookie);t.after(()=>stranger.close());
 assert.equal((await emit(stranger,'stream:stop',{id:stream.id})).ok,false);
 const stopped=new Promise(resolve=>monitor.once('stream:stop',resolve));
 assert.equal((await req('/api/devices/'+camera.json.id+'/disable',{cookie:owner.cookie,body:{}})).status,200);
 assert.equal((await stopped).id,stream.id);
 assert.equal((await req('/api/devices',{cookie:owner.cookie})).json[0].online,false);
 await assert.rejects(connect(camera.cookie,'camera'));
});
