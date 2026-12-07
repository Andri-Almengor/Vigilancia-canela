import test from 'node:test';
import assert from 'node:assert/strict';
import webpush from 'web-push';
import {validPushEndpoint,pushConfiguration,subscriptionSchema,createPushService} from '../server/push.js';
const keys=webpush.generateVAPIDKeys(),origin='https://example.onrender.com';
const config=pushConfiguration({PUSH_ENABLED:'true',PUSH_VAPID_PUBLIC_KEY:keys.publicKey,PUSH_VAPID_PRIVATE_KEY:keys.privateKey},origin);
test('push only accepts trusted HTTPS providers, rejects SSRF and malformed keys',()=>{
 assert.equal(validPushEndpoint('https://fcm.googleapis.com/fcm/send/test'),true);
 assert.equal(validPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/test'),true);
 assert.equal(validPushEndpoint('https://web.push.apple.com/test'),true);
 for(const url of ['http://fcm.googleapis.com/fcm/send/test','https://127.0.0.1/a','https://fcm.googleapis.com.evil.test/fcm/send/test','https://fcm.googleapis.com:444/fcm/send/test','https://user@fcm.googleapis.com/fcm/send/test','https://fcm.googleapis.com/other','https://web.push.apple.com/test#x'])assert.equal(validPushEndpoint(url),false,url);
 assert.ok(config);
 assert.equal(pushConfiguration({PUSH_ENABLED:'true',PUSH_VAPID_PUBLIC_KEY:keys.publicKey,PUSH_VAPID_PRIVATE_KEY:webpush.generateVAPIDKeys().privateKey},origin),null);
 const data={endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:keys.publicKey,auth:Buffer.alloc(16,1).toString('base64url')},preferences:{motion:true,sound:false,presence:false}};
 assert.equal(subscriptionSchema.safeParse(data).success,true);
 assert.equal(subscriptionSchema.safeParse({...data,keys:{...data.keys,auth:'bad'}}).success,false);
 assert.equal(subscriptionSchema.safeParse({...data,preferences:{motion:false,sound:false,presence:false}}).success,false);
});
test('delivery generic payload, selected preference, cooldown, stale subscription cleanup',async()=>{
 let now=1000;const queries=[],deliveries=[],row={endpoint:'https://fcm.googleapis.com/fcm/send/test',p256dh:keys.publicKey,auth_secret:Buffer.alloc(16,1).toString('base64url'),session_hash:'session'};
 const db={query:async(sql,params)=>{queries.push({sql,params});return {rows:sql.startsWith('SELECT')?[row]:[]};}};
 const service=createPushService(db,config,{clock:()=>now,send:async(sub,payload,options)=>{deliveries.push({sub,payload:JSON.parse(payload),options});if(deliveries.length===2)throw {statusCode:410};}});
 await service.notify('camera-id','movimiento_detectado');
 await service.notify('camera-id','movimiento_detectado');
 assert.equal(deliveries.length,1);assert.deepEqual(deliveries[0].payload,{type:'movimiento_detectado'});assert.equal(deliveries[0].options.TTL,60);assert.match(queries[0].sql,/p\.motion/);
 now+=60000;await service.notify('camera-id','movimiento_detectado');
 assert.equal(deliveries.length,2);assert.ok(queries.some(q=>q.sql.startsWith('DELETE FROM push_subscriptions')));
 await service.notify('camera-id','unknown');assert.equal(deliveries.length,2);
});
