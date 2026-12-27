import webpush from 'web-push';
import {createECDH,ECDH} from 'node:crypto';
import {z} from 'zod';
const TYPES={movimiento_detectado:'motion',sonido_detectado:'sound',camara_disponible:'presence',camara_desconectada:'presence'};
export function validPushEndpoint(raw){
 if(typeof raw!=='string'||raw.length>2048||/[\s\\]/.test(raw))return false;
 try{
  const u=new URL(raw),h=u.hostname;
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.pathname==='/')return false;
  if(h==='fcm.googleapis.com')return /^\/(fcm\/send|wp)\//.test(u.pathname);
  if(h==='updates.push.services.mozilla.com')return u.pathname.startsWith('/wpush/');
  return h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h.endsWith('.notify.windows.com');
 }catch{return false;}
}
function decoded(value,length){
 if(typeof value!=='string'||!/^[A-Za-z0-9_-]+$/.test(value))return null;
 const bytes=Buffer.from(value,'base64url');return bytes.length===length&&bytes.toString('base64url')===value?bytes:null;
}
function validPoint(value){
 const key=decoded(value,65);if(!key||key[0]!==4)return false;
 try{ECDH.convertKey(key,'prime256v1');return true;}catch{return false;}
}
export const endpointSchema=z.string().refine(validPushEndpoint);
export const subscriptionSchema=z.object({endpoint:endpointSchema,keys:z.object({p256dh:z.string().refine(validPoint),auth:z.string().refine(v=>!!decoded(v,16))}).strict(),preferences:z.object({motion:z.boolean(),sound:z.boolean(),presence:z.boolean()}).strict().refine(p=>p.motion||p.sound||p.presence)}).strict();
export function pushConfiguration(env,origin){
 if(env.PUSH_ENABLED!=='true')return null;
 try{
  const publicKey=env.PUSH_VAPID_PUBLIC_KEY,privateKey=env.PUSH_VAPID_PRIVATE_KEY,secret=decoded(privateKey,32);
  if(!secret||!validPoint(publicKey))return null;
  const key=createECDH('prime256v1');key.setPrivateKey(secret);
  if(key.getPublicKey().toString('base64url')!==publicKey)return null;
  const subject=env.PUSH_VAPID_SUBJECT||origin;
  if(!/^mailto:[^\s@]+@[^\s@]+$/.test(subject)&&!(subject===origin&&subject.startsWith('https://')))return null;
  return {subject,publicKey,privateKey};
 }catch{return null;}
}
export function pushPreference(type){return Object.hasOwn(TYPES,type)?TYPES[type]:null;}
export function createPushService(db,config,{send=webpush.sendNotification,clock=Date.now}={}){
 const cooldown=new Map();let inflight=0;
 async function sendOne(row,type){
  if(!config||!validPushEndpoint(row.endpoint))return false;
  try{
   await send({endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth_secret}},JSON.stringify({type}),{vapidDetails:config,TTL:60,urgency:'normal',timeout:8000,topic:'vc_'+type});
   return true;
  }catch(error){
   if([404,410].includes(error?.statusCode))await db.query('DELETE FROM push_subscriptions WHERE endpoint=$1 AND session_hash=$2 AND p256dh=$3 AND auth_secret=$4',[row.endpoint,row.session_hash,row.p256dh,row.auth_secret]).catch(()=>{});
   return false;
  }
 }
 async function notify(device,type){
  const preference=pushPreference(type);
  if(!config||!preference||inflight>=2)return;
  const key=device+':'+type,now=clock();
  if(cooldown.has(key)&&now-cooldown.get(key)<60000)return;
  for(const [k,time] of cooldown)if(now-time>=60000)cooldown.delete(k);
  if(cooldown.size>=1000)cooldown.clear();
  cooldown.set(key,now);inflight++;
  try{
   // Column is a fixed value from TYPES, never raw user input.
   const result=await db.query('SELECT p.* FROM push_subscriptions p JOIN sessions s ON s.token_hash=p.session_hash WHERE s.expires_at>now() AND p.'+preference+' ORDER BY p.updated_at DESC LIMIT 8');
   await Promise.allSettled(result.rows.map(row=>sendOne(row,type)));
  }finally{inflight--;}
 }
 return {enabled:!!config,publicKey:config?.publicKey||null,sendOne,notify};
}
