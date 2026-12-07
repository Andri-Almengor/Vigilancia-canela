import express from 'express';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import {Server} from 'socket.io';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {z} from 'zod';
import {db,migrate} from './db.js';
import {randomToken,passwordHash,passwordMatches,tokenHash,readCookie,safeEqual,sameOrigin,setupTokenState,setupTokenMatches} from './security.js';
import {iceConfig} from './ice.js';
import {turnBudget,budgetDecision} from './budget.js';
import {voiceReceiver} from '../public/voice.js';
import {usageSchema,saveUsage,usageReport,monthlyRelay} from './usage.js';
import {createPushService,pushConfiguration,endpointSchema,subscriptionSchema} from './push.js';
import {registerPairingRoutes} from './pairing.js';
import {registerRecoveryRoutes} from './account-recovery.js';
import {ownerMutation} from './owner-mutation.js';

const production=process.env.NODE_ENV==='production';
const origin=new URL(process.env.APP_BASE_URL||process.env.RENDER_EXTERNAL_URL||'http://localhost:3000').origin;
const secret=process.env.SESSION_SECRET||'';
if(secret.length<32||production&&!origin.startsWith('https://'))throw new Error('SESSION_SECRET (32+ caracteres) y APP_BASE_URL válidos obligatorios');
const app=express(),server=createServer(app);
if(production)app.set('trust proxy',1);
app.disable('x-powered-by');
app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'"],styleSrc:["'self'"],connectSrc:["'self'",origin.replace(/^http/,'ws')],mediaSrc:["'self'",'blob:'],imgSrc:["'self'",'data:'],upgradeInsecureRequests:production?[]:null}}}));
app.use(express.json({limit:'64kb'}));
app.use('/api',(req,res,next)=>{
  res.set('Cache-Control','no-store');
  if(!['GET','HEAD'].includes(req.method)&&!sameOrigin(req.get('origin'),origin))return res.status(403).json({error:'Origen no autorizado'});
  next();
});
app.use('/api',rateLimit({windowMs:60000,limit:240,standardHeaders:'draft-7',legacyHeaders:false}));
const loginLimit=rateLimit({windowMs:600000,limit:10,standardHeaders:'draft-7',legacyHeaders:false});
const io=new Server(server,{maxHttpBufferSize:65536,allowRequest:(req,cb)=>cb(null,sameOrigin(req.headers.origin,origin)),transports:['websocket']});
const cameras=new Map(),streams=new Map();
const pushService=createPushService(db,pushConfiguration(process.env,origin));
if(process.env.PUSH_ENABLED==='true'&&!pushService.enabled)console.warn('[PUSH] Configuración VAPID inválida; notificaciones deshabilitadas');
const relayEnabled=process.env.TURN_PROVIDER==='cloudflare'&&process.env.TURN_ALLOW_RELAY==='true';
const relayLimit=turnBudget();
const relayUsage=()=>monthlyRelay(db);
const uuid=z.string().uuid();
const loginSchema=z.object({username:z.string().trim().min(3).max(80),password:z.string().min(12).max(128)});
const deviceSchema=z.object({name:z.string().trim().min(1).max(80),video:z.boolean(),microphone:z.boolean(),speaker:z.boolean()}).refine(x=>x.video||x.microphone||x.speaker);
const sessionHash=header=>{const t=readCookie(header);return /^[a-f0-9]{64}$/.test(t)?tokenHash(t,secret):null;};
async function validSession(hash){return !!hash&&!!(await db.query('SELECT 1 FROM sessions WHERE token_hash=$1 AND expires_at>now()',[hash])).rowCount;}
const cameraHash=header=>{const t=readCookie(header,'vc_camera');return /^[a-f0-9]{64}$/.test(t)?tokenHash(t,secret):null;};
async function cameraIdentity(hash){
 if(!hash)return null;
 const r=await db.query('SELECT d.id,d.name,d.video,d.microphone,d.speaker,c.expires_at FROM devices d JOIN device_credentials c ON c.device_id=d.id WHERE d.enabled AND c.revoked_at IS NULL AND c.expires_at>now() AND c.token_hash=$1',[hash]);
 return r.rows[0]||null;
}
async function auth(req,res,next){
  req.sessionHash=sessionHash(req.headers.cookie);
  if(!await validSession(req.sessionHash))return res.status(401).json({error:'Inicia sesión'});
  next();
}
const sessionCookie={httpOnly:true,secure:production,sameSite:'strict',path:'/'};
function setSessionCookie(res,token){res.cookie('vc_session',token,{...sessionCookie,maxAge:604800000});}
async function createSession(client=db){
 const token=randomToken();
 await client.query("INSERT INTO sessions(token_hash,expires_at) VALUES ($1,now()+interval '7 days')",[tokenHash(token,secret)]);
 return token;
}
async function issue(res){setSessionCookie(res,await createSession());}
function disconnectSessions(hashes){
 const revoked=new Set(hashes);
 for(const sock of io.sockets.sockets.values())if(sock.data.role==='monitor'&&revoked.has(sock.data.hash)){
  sock.emit('auth:revoked');sock.disconnect(true);
 }
}
registerRecoveryRoutes(app,{db,auth,secret,disconnectSessions,sessionCookie});
const alertTypes=new Set(['movimiento_detectado','sonido_detectado','camara_disponible','camara_desconectada']);
async function publishActivity(device,type){
 if(!alertTypes.has(type))return;
 pushService.notify(device,type).catch(()=>{});
 for(const monitor of io.sockets.sockets.values()){
  if(monitor.data.role!=='monitor'||!monitor.connected)continue;
  try{if(await validSession(monitor.data.hash)&&monitor.connected&&monitor.data.role==='monitor')monitor.emit('activity:new',{device,type});}catch{}
 }
}
const event=(device,type)=>db.query('INSERT INTO activity(device_id,event_type) VALUES($1,$2)',[device,type]).then(()=>publishActivity(device,type)).catch(()=>{});
const refresh=()=>io.emit('devices:changed');
registerPairingRoutes(app,{db,auth,secret,origin,production,deviceSchema,cameraHash,cameraIdentity,refresh});
app.get('/health',(_req,res)=>res.json({ok:true}));
app.get('/api/auth/status',async(req,res)=>{
  const setup=!(await db.query('SELECT 1 FROM owner')).rowCount;
  res.json({setup,...(setup?{setupConfigured:setupTokenState(process.env.SETUP_TOKEN)==='ready'}:{}),authenticated:await validSession(sessionHash(req.headers.cookie)),camera:await cameraIdentity(cameraHash(req.headers.cookie))});
});
app.post('/api/auth/setup',loginLimit,async(req,res)=>{
  const p=loginSchema.extend({token:z.string().trim().min(32).max(256)}).parse(req.body);
  if((await db.query('SELECT 1 FROM owner')).rowCount)return res.status(409).json({error:'Instalación ya completada. Inicia sesión.'});
  if(setupTokenState(process.env.SETUP_TOKEN)!=='ready'){
    console.warn('[SETUP] Token de instalación ausente o inválido en el entorno activo');
    return res.status(503).json({error:'SETUP_TOKEN no está configurado correctamente en el servidor. Revisa Render y vuelve a desplegar.'});
  }
  if(!setupTokenMatches(p.token,process.env.SETUP_TOKEN)){
    console.warn('[SETUP] Token rechazado: no coincide con el entorno activo');
    return res.status(403).json({error:'Credencial de instalación incorrecta. Copia solo el valor de SETUP_TOKEN del despliegue activo.'});
  }
  const r=await db.query('INSERT INTO owner(username,password_hash) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING username',[p.username,await passwordHash(p.password)]);
  if(!r.rowCount)return res.status(409).json({error:'Instalación ya completada'});
  await issue(res);res.json({ok:true});
});
app.post('/api/auth/login',loginLimit,async(req,res)=>{
  const p=loginSchema.parse(req.body);
  const r=await db.query('SELECT password_hash FROM owner WHERE username=$1',[p.username]);
  if(!r.rowCount||!await passwordMatches(p.password,r.rows[0].password_hash))return res.status(401).json({error:'Credenciales incorrectas'});
  // Serialize session issuance with password change. Verify the same hash is still current.
  const client=await db.connect();let token;
  try{
   await client.query('BEGIN');
   const current=(await client.query('SELECT password_hash FROM owner WHERE username=$1 FOR UPDATE',[p.username])).rows[0];
   if(!current||current.password_hash!==r.rows[0].password_hash){await client.query('ROLLBACK');return res.status(401).json({error:'Credenciales incorrectas'});}
   token=await createSession(client);await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  setSessionCookie(res,token);res.json({ok:true});
});
app.post('/api/auth/logout',auth,async(req,res)=>{
  await db.query('DELETE FROM sessions WHERE token_hash=$1',[req.sessionHash]);
  disconnectSessions([req.sessionHash]);
  res.clearCookie('vc_session',sessionCookie);res.json({ok:true});
});
app.get('/api/auth/sessions',auth,async(req,res)=>{
 const result=await db.query('SELECT public_id AS id,created_at,expires_at,(token_hash=$1) AS current FROM sessions WHERE expires_at>now() ORDER BY (token_hash=$1) DESC,created_at DESC',[req.sessionHash]);
 res.json(result.rows);
});
app.post('/api/auth/sessions/:id/revoke',auth,async(req,res)=>{
 const id=uuid.parse(req.params.id);
 const mutation=await ownerMutation(db,req.sessionHash,c=>c.query('DELETE FROM sessions WHERE public_id=$1 AND token_hash<>$2 AND expires_at>now() RETURNING token_hash',[id,req.sessionHash]));
 if(!mutation.authorized)return res.status(401).json({error:'Inicia sesión'});const result=mutation.value;
 if(!result.rowCount)return res.status(409).json({error:'Sesión no disponible. Para cerrar esta sesión utiliza Cerrar sesión.'});
 disconnectSessions(result.rows.map(row=>row.token_hash));res.json({ok:true});
});
app.post('/api/auth/revoke-others',auth,async(req,res)=>{
 const mutation=await ownerMutation(db,req.sessionHash,c=>c.query('DELETE FROM sessions WHERE token_hash<>$1 RETURNING token_hash',[req.sessionHash]));
 if(!mutation.authorized)return res.status(401).json({error:'Inicia sesión'});const result=mutation.value;
 disconnectSessions(result.rows.map(row=>row.token_hash));res.json({ok:true,revoked:result.rowCount});
});
const passwordLimit=rateLimit({windowMs:600000,limit:5,standardHeaders:'draft-7',legacyHeaders:false});
app.post('/api/auth/password',auth,passwordLimit,async(req,res)=>{
 const p=z.object({currentPassword:z.string().min(12).max(128),newPassword:z.string().min(12).max(128)}).strict().parse(req.body);
 if(p.currentPassword===p.newPassword)return res.status(400).json({error:'Elige una contraseña diferente'});
 const original=(await db.query('SELECT password_hash FROM owner')).rows[0];
 if(!original||!await passwordMatches(p.currentPassword,original.password_hash))return res.status(403).json({error:'Contraseña actual incorrecta'});
 const nextHash=await passwordHash(p.newPassword),client=await db.connect();let revoked=[];
 try{
  await client.query('BEGIN');
  const current=(await client.query('SELECT password_hash FROM owner FOR UPDATE')).rows[0];
  if(!current||current.password_hash!==original.password_hash||!(await client.query('SELECT 1 FROM sessions WHERE token_hash=$1 AND expires_at>now() FOR UPDATE',[req.sessionHash])).rowCount){
   await client.query('ROLLBACK');return res.status(409).json({error:'La autorización cambió. Inicia sesión nuevamente.'});
  }
  await client.query('UPDATE owner SET password_hash=$1,recovery_hash=NULL,recovery_created_at=NULL',[nextHash]);
  revoked=(await client.query('DELETE FROM sessions RETURNING token_hash')).rows.map(row=>row.token_hash);
  await client.query('COMMIT');
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 // Cameras have independent credentials: changing the owner password does not revoke them.
 disconnectSessions(revoked);res.clearCookie('vc_session',sessionCookie);res.json({ok:true});
});
app.get('/api/devices',auth,async(_req,res)=>{
  const r=await db.query('SELECT * FROM devices ORDER BY registered_at');
  res.json(r.rows.map(d=>({...d,online:d.enabled&&cameras.has(d.id)})));
});
app.post('/api/devices',auth,async(req,res)=>{
  const p=deviceSchema.parse(req.body),id=randomUUID();
  const token=randomToken();
  const mutation=await ownerMutation(db,req.sessionHash,async c=>{
    await c.query('INSERT INTO devices(id,name,video,microphone,speaker) VALUES($1,$2,$3,$4,$5)',[id,p.name,p.video,p.microphone,p.speaker]);
    await c.query('INSERT INTO device_credentials(device_id,token_hash) VALUES($1,$2)',[id,tokenHash(token,secret)]);
  });
  if(!mutation.authorized)return res.status(401).json({error:'Inicia sesión'});
  res.cookie('vc_camera',token,{httpOnly:true,secure:production,sameSite:'strict',path:'/',maxAge:30*86400000});
  refresh();res.status(201).json({id});
});
app.post('/api/devices/:id/renew-credential',auth,loginLimit,async(req,res)=>{
  const id=uuid.parse(req.params.id),password=z.string().min(12).max(128).parse(req.body.password);
  const hash=cameraHash(req.headers.cookie),camera=await cameraIdentity(hash);
  if(camera?.id!==id)return res.status(403).json({error:'Renueva desde la computadora registrada antes del vencimiento'});
  const owner=await db.query('SELECT password_hash FROM owner');
  if(!owner.rowCount||!await passwordMatches(password,owner.rows[0].password_hash))return res.status(403).json({error:'Contraseña incorrecta'});
  const token=randomToken();
  const mutation=await ownerMutation(db,req.sessionHash,async(c,current)=>{
    if(current.password_hash!==owner.rows[0].password_hash)return null;
    return c.query("UPDATE device_credentials SET token_hash=$3,created_at=now(),expires_at=now()+interval '30 days' WHERE device_id=$1 AND token_hash=$2 AND revoked_at IS NULL AND expires_at>now() AND EXISTS(SELECT 1 FROM devices WHERE id=$1 AND enabled) RETURNING expires_at",[id,hash,tokenHash(token,secret)]);
  });
  if(!mutation.authorized)return res.status(401).json({error:'Inicia sesión'});const updated=mutation.value;
  if(!updated)return res.status(409).json({error:'La autorización cambió'});
  if(!updated.rowCount)return res.status(409).json({error:'Credencial no disponible'});
  for(const sock of io.sockets.sockets.values())if(sock.data.cameraHash===hash)sock.disconnect(true);
  res.cookie('vc_camera',token,{httpOnly:true,secure:production,sameSite:'strict',path:'/',maxAge:30*86400000});
  event(id,'credencial_renovada');refresh();res.json({expires_at:updated.rows[0].expires_at});
});
app.put('/api/devices/:id/primary',auth,async(req,res)=>{
  const id=uuid.parse(req.params.id);
  const mutation=await ownerMutation(db,req.sessionHash,async c=>{
    if(!(await c.query('SELECT 1 FROM devices WHERE id=$1 AND enabled AND speaker FOR UPDATE',[id])).rowCount)return false;
    await c.query('UPDATE devices SET primary_audio=false WHERE primary_audio');
    await c.query('UPDATE devices SET primary_audio=true WHERE id=$1',[id]);return true;
  });
  if(!mutation.authorized)return res.status(401).json({error:'Inicia sesión'});
  if(!mutation.value)return res.status(400).json({error:'Receptor no disponible'});
  for(const [sid,s] of streams)if(s.kind==='talk'&&s.device!==id)closeStream(sid);
  refresh();res.json({ok:true});
});
app.post('/api/devices/:id/disable',auth,async(req,res)=>{
  const id=uuid.parse(req.params.id);
  const mutation=await ownerMutation(db,req.sessionHash,async c=>{
    await c.query('UPDATE devices SET enabled=false,primary_audio=false WHERE id=$1',[id]);
    await c.query('UPDATE device_credentials SET revoked_at=now() WHERE device_id=$1',[id]);
  });
  if(!mutation.authorized)return res.status(401).json({error:'Inicia sesión'});
  for(const sock of io.sockets.sockets.values())if(sock.data.cameraIdentity===id)sock.disconnect(true);
  refresh();res.json({ok:true});
});
app.get('/api/push/config',auth,(_req,res)=>res.json({enabled:pushService.enabled,publicKey:pushService.publicKey}));
app.post('/api/push/status',auth,async(req,res)=>{
 const endpoint=endpointSchema.parse(req.body.endpoint);
 const row=(await db.query('SELECT motion,sound,presence FROM push_subscriptions WHERE endpoint=$1 AND session_hash=$2',[endpoint,req.sessionHash])).rows[0];
 res.json({registered:!!row,preferences:row||null});
});
app.post('/api/push/subscribe',auth,async(req,res)=>{
 if(!pushService.enabled)return res.status(503).json({error:'Web Push no está habilitado en el servidor'});
 const p=subscriptionSchema.parse(req.body),c=await db.connect();
 try{
  await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(728142)');
  await c.query('DELETE FROM sessions WHERE expires_at<now()');
  if(!(await c.query('SELECT 1 FROM sessions WHERE token_hash=$1 AND expires_at>now() FOR SHARE',[req.sessionHash])).rowCount){await c.query('ROLLBACK');return res.status(401).json({error:'Inicia sesión'});}
  const existing=await c.query('SELECT 1 FROM push_subscriptions WHERE endpoint=$1',[p.endpoint]);
  if(!existing.rowCount&&Number((await c.query('SELECT count(*) AS n FROM push_subscriptions')).rows[0].n)>=8){await c.query('ROLLBACK');return res.status(409).json({error:'Límite de ocho dispositivos con notificaciones. Cierra una sesión antigua.'});}
  await c.query('INSERT INTO push_subscriptions(endpoint,session_hash,p256dh,auth_secret,motion,sound,presence) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(endpoint) DO UPDATE SET session_hash=excluded.session_hash,p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,motion=excluded.motion,sound=excluded.sound,presence=excluded.presence,updated_at=now()',[p.endpoint,req.sessionHash,p.keys.p256dh,p.keys.auth,p.preferences.motion,p.preferences.sound,p.preferences.presence]);
  await c.query('COMMIT');res.json({ok:true});
 }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
});
app.post('/api/push/unsubscribe',auth,async(req,res)=>{
 const endpoint=endpointSchema.parse(req.body.endpoint);await db.query('DELETE FROM push_subscriptions WHERE endpoint=$1 AND session_hash=$2',[endpoint,req.sessionHash]);res.json({ok:true});
});
app.post('/api/push/test',auth,rateLimit({windowMs:60000,limit:3}),async(req,res)=>{
 const endpoint=endpointSchema.parse(req.body.endpoint);const row=(await db.query('SELECT * FROM push_subscriptions WHERE endpoint=$1 AND session_hash=$2',[endpoint,req.sessionHash])).rows[0];
 if(!row||!pushService.enabled)return res.status(409).json({error:'Activa primero las notificaciones en este dispositivo'});
 if(!await pushService.sendOne(row,'test'))return res.status(503).json({error:'No se pudo enviar la prueba. Revisa permisos y suscripción.'});res.json({ok:true});
});
app.get('/api/activity',auth,async(_req,res)=>res.json((await db.query("SELECT a.created_at,a.event_type,d.name FROM activity a LEFT JOIN devices d ON d.id=a.device_id WHERE a.created_at>now()-interval '30 days' ORDER BY a.created_at DESC LIMIT 100")).rows));
app.get('/api/usage',auth,async(_req,res)=>{const {totals}=await usageReport(db,'today');res.json({received:String(totals.received),sent:String(totals.sent)});});
app.get('/api/usage/report',auth,async(req,res)=>{const period=z.enum(['today','week','month']).parse(req.query.period||'week'),device=req.query.device===undefined?null:uuid.parse(req.query.device);res.json(await usageReport(db,period,device));});
app.get('/api/usage/relay',auth,async(_req,res)=>res.json({enabled:relayEnabled,limit:relayLimit,estimated:await relayUsage()}));
app.post('/api/webrtc/ice-servers',rateLimit({windowMs:60000,limit:24}),async(req,res)=>{
  const mode=z.enum(['auto','stun','relay']).parse(req.body.mode||'auto');
  if(!await validSession(sessionHash(req.headers.cookie))){
    const camera=await cameraIdentity(cameraHash(req.headers.cookie));
    const id=uuid.safeParse(req.body.id),stream=id.success?streams.get(id.data):null;
    if(!camera||!stream||stream.device!==camera.id||stream.camera!==cameras.get(camera.id)||stream.mode!==mode)return res.status(403).json({error:'Sesión de cámara no autorizada'});
  }
  const effective=budgetDecision(mode,relayEnabled,relayEnabled?await relayUsage():0,relayLimit);
  if(effective==='blocked')return res.status(403).json({error:'TURN deshabilitado o presupuesto estimado alcanzado'});
  try{res.json(await iceConfig(effective));}catch{res.status(503).json({error:'TURN no disponible; revisa la configuración'});}
});
function closeStream(id,reason='closed'){
  const s=streams.get(id);if(!s)return;
  streams.delete(id);
  for(const peer of [s.monitor,s.camera])io.to(peer).emit('stream:stop',{id,reason});
  event(s.device,'monitor_desconectado');
}
function cleanup(socket){
  if(socket.data.device&&cameras.get(socket.data.device)===socket.id){
    cameras.delete(socket.data.device);
    db.query('UPDATE devices SET last_seen_at=now() WHERE id=$1',[socket.data.device]).catch(()=>{});
    event(socket.data.device,'camara_desconectada');
  }
  for(const [id,s] of streams)if(s.monitor===socket.id||s.camera===socket.id)closeStream(id,s.camera===socket.id?'camera-offline':'monitor-offline');
  refresh();
}
io.use(async(socket,next)=>{
  try{
    const header=socket.handshake.headers.cookie,mode=socket.handshake.auth?.mode||'monitor';
    if(mode==='camera'){
      const hash=cameraHash(header),camera=await cameraIdentity(hash);
      if(!camera)return next(new Error('Cámara no autorizada'));
      socket.data.cameraHash=hash;socket.data.cameraIdentity=camera.id;socket.data.role='station';
    }else if(mode==='monitor'){
      const hash=sessionHash(header);
      if(!await validSession(hash))return next(new Error('No autorizado'));
      socket.data.hash=hash;socket.data.role='monitor';
    }else return next(new Error('Modo inválido'));
    next();
  }
  catch{next(new Error('Servidor no disponible'));}
});
io.on('connection',socket=>{
  let count=0,windowStart=Date.now();
  const handle=(name,fn)=>socket.on(name,async(data,ack)=>{
    const reply=typeof ack==='function'?ack:()=>{};
    try{
      if(Date.now()-windowStart>60000){count=0;windowStart=Date.now();}
      if(++count>240)throw new Error('Demasiados eventos');
      reply({ok:true,...await fn(data)});
    }catch(e){reply({ok:false,error:e instanceof z.ZodError?'Datos inválidos':'Operación no disponible'});}
  });
  handle('camera:activate',async(data)=>{
    const id=uuid.parse(data?.id);
    if(socket.data.cameraIdentity!==id||!socket.connected)throw new Error();
    if(socket.data.role==='camera'&&socket.data.device===id&&cameras.get(id)===socket.id){if((await cameraIdentity(socket.data.cameraHash))?.id!==id)throw new Error();return {};}
    if(socket.data.role!=='station'||socket.data.device)throw new Error();
    const camera=await cameraIdentity(socket.data.cameraHash);
    if(camera?.id!==id||!socket.connected)throw new Error();
    const existing=cameras.get(id);if(existing&&existing!==socket.id)throw new Error();
    if(socket.data.role!=='station'){if(socket.data.role==='camera'&&existing===socket.id)return {};throw new Error();}
    for(const [sid,s] of streams)if(s.monitor===socket.id)closeStream(sid);
    socket.data.role='camera';socket.data.device=id;cameras.set(id,socket.id);
    await db.query('UPDATE devices SET last_seen_at=now() WHERE id=$1',[id]);
    event(id,'camara_disponible');refresh();return {};
  });
  handle('detection:event',async(data)=>{
    const {kind}=z.object({kind:z.enum(['motion','sound'])}).strict().parse(data);
    const id=socket.data.device;if(socket.data.role!=='camera'||!id||cameras.get(id)!==socket.id)throw new Error();
    const camera=await cameraIdentity(socket.data.cameraHash);
    if(camera?.id!==id||!(kind==='motion'?camera.video:camera.microphone)||!socket.connected||cameras.get(id)!==socket.id)throw new Error();
    const type=kind==='motion'?'movimiento_detectado':'sonido_detectado';
    // Reserve per socket/type before awaiting PostgreSQL; DB cooldown survives service restarts.
    socket.data.detectionBusy??=new Set();if(socket.data.detectionBusy.has(type))return {recorded:false};socket.data.detectionBusy.add(type);
    try{
     const result=await db.query("INSERT INTO activity(device_id,event_type) SELECT $1,$2 WHERE EXISTS(SELECT 1 FROM devices WHERE id=$1 AND enabled AND CASE WHEN $2='movimiento_detectado' THEN video ELSE microphone END) AND EXISTS(SELECT 1 FROM device_credentials WHERE device_id=$1 AND token_hash=$3 AND revoked_at IS NULL AND expires_at>now()) AND NOT EXISTS(SELECT 1 FROM activity WHERE device_id=$1 AND event_type=$2 AND created_at>now()-interval '60 seconds')",[id,type,socket.data.cameraHash]);
     if(result.rowCount===1)publishActivity(id,type).catch(()=>{});
     return {recorded:result.rowCount===1};
    }finally{socket.data.detectionBusy.delete(type);}
  });
  handle('camera:deactivate',async()=>{if(!['camera','station'].includes(socket.data.role))throw new Error();cleanup(socket);socket.data.role='station';delete socket.data.device;return {};});
  handle('stream:request',async(data)=>{
    if(socket.data.role!=='monitor'||!await validSession(socket.data.hash))throw new Error();
    const p=z.object({device:uuid,kind:z.enum(['video','audio','talk']),mode:z.enum(['auto','stun','relay'])}).parse(data);
    const camera=cameras.get(p.device);
    if(!camera||camera===socket.id||streams.size>=64||[...streams.values()].filter(s=>s.monitor===socket.id).length>=9||[...streams.values()].filter(s=>s.camera===camera).length>=4)throw new Error();
    const r=await db.query('SELECT * FROM devices WHERE id=$1 AND enabled',[p.device]),d=r.rows[0];
    if(!d||p.kind==='video'&&!d.video||p.kind==='audio'&&!d.microphone)throw new Error();
    if(p.kind==='talk'){const choices=await db.query('SELECT id,enabled,speaker,primary_audio FROM devices WHERE enabled AND speaker');if(voiceReceiver(choices.rows)?.id!==p.device)throw new Error();}
    // Revalidate both identities after DB awaits; no stale authorization creates a stream.
    const station=io.sockets.sockets.get(camera);
    if(!station||station.data.role!=='camera'||(await cameraIdentity(station.data.cameraHash))?.id!==p.device||!await validSession(socket.data.hash))throw new Error();
    // Reserve the channel synchronously after all identity checks.
    if(!socket.connected||!station.connected||cameras.get(p.device)!==camera||streams.size>=64||[...streams.values()].filter(s=>s.monitor===socket.id).length>=9||[...streams.values()].filter(s=>s.camera===camera).length>=4)throw new Error();
    if(p.kind==='talk'&&[...streams.values()].some(s=>s.kind==='talk'&&s.device===p.device))throw new Error();
    const id=randomUUID();
    streams.set(id,{...p,monitor:socket.id,camera,lease:Date.now()+45000,talkUntil:0});
    try{await db.query('INSERT INTO usage_sessions(id,device_id) VALUES($1,$2)',[id,p.device]);}
    catch(e){streams.delete(id);throw e;}
    if(!socket.connected||!io.sockets.sockets.has(camera)||cameras.get(p.device)!==camera||!streams.has(id)){closeStream(id);throw new Error();}
    io.to(camera).emit('stream:incoming',{id,kind:p.kind,mode:p.mode});event(p.device,'monitor_conectado');return {id};
  });
  const member=(id)=>{const s=streams.get(id);if(!s||![s.camera,s.monitor].includes(socket.id))throw new Error();if(s.lease<=Date.now()){closeStream(id,'lease-expired');throw new Error();}return s;};
  handle('rtc:signal',async(data)=>{
    const p=z.object({id:uuid,description:z.object({type:z.enum(['offer','answer']),sdp:z.string().max(55000)}).optional(),candidate:z.object({candidate:z.string().max(4096),sdpMid:z.string().nullable().optional(),sdpMLineIndex:z.number().int().nullable().optional(),usernameFragment:z.string().nullable().optional()}).optional()}).refine(x=>!!x.description!==!!x.candidate).parse(data);
    const s=member(p.id);
    if(p.description&&((socket.id===s.monitor)!==(p.description.type==='offer')))throw new Error();
    io.to(s.monitor===socket.id?s.camera:s.monitor).emit('rtc:signal',p);return {};
  });

  handle('stream:stop',async(data)=>{
    const p=z.object({id:uuid,usage:usageSchema.optional(),reason:z.literal('media-ended').optional()}).parse(data),s=member(p.id);
    if(p.usage&&s.monitor!==socket.id||p.reason&&(s.camera!==socket.id||s.kind==='talk'))throw new Error();
    closeStream(p.id,p.reason||'closed'); // Stop immediately; do not wait for database writes.
    if(p.usage)await saveUsage(db,p.id,p.usage);
    return {};
  });
  handle('stream:quality',async(data)=>{
    const p=z.object({id:uuid,level:z.enum(['240','360','480','720','1080'])}).parse(data),s=member(p.id);
    if(s.monitor!==socket.id||s.kind!=='video')throw new Error();
    io.to(s.camera).emit('stream:quality',p);return {};
  });
  handle('stream:heartbeat',async(data)=>{const s=member(uuid.parse(data?.id));if(s.monitor!==socket.id)throw new Error();s.lease=Date.now()+45000;io.to(s.camera).emit('stream:lease',{id:data.id});return {};});
  handle('audio:ready',async(data)=>{
    const id=uuid.parse(data?.id),s=member(id);
    if(s.camera!==socket.id||s.kind!=='talk')throw new Error();
    const ready=z.boolean().parse(data.ready);
    s.audioReady=ready;if(!ready){s.talkUntil=0;io.to(s.camera).emit('audio:lease',{id,active:false});}io.to(s.monitor).emit('audio:ready',{id,ready});return {};
  });
  handle('audio:lease',async(data)=>{
    const id=uuid.parse(data?.id),s=member(id);
    if(s.monitor!==socket.id||s.kind!=='talk')throw new Error();
    const active=z.boolean().parse(data.active);if(active&&!s.audioReady)throw new Error();s.talkUntil=active?Date.now()+3000:0;
    io.to(s.camera).emit('audio:lease',{id,active});return {};
  });
  handle('usage:sync',async(data)=>{
    const p=usageSchema.extend({id:uuid}).parse(data);
    const s=member(p.id);if(s.monitor!==socket.id)throw new Error();
    await saveUsage(db,p.id,p);return {};
  });
  socket.on('disconnect',()=>cleanup(socket));
});
const timer=setInterval(()=>{
  for(const [id,s] of streams)if(s.lease<Date.now())closeStream(id,'lease-expired');else if(s.kind==='talk'&&s.talkUntil&&s.talkUntil<Date.now()){s.talkUntil=0;io.to(s.camera).emit('audio:lease',{id,active:false});}
},1000);
let checkingAuthorization=false;
const authTimer=setInterval(async()=>{
  if(checkingAuthorization)return;checkingAuthorization=true;
  try{for(const s of io.sockets.sockets.values()){
    const authorized=s.data.cameraHash?(await cameraIdentity(s.data.cameraHash))?.id===s.data.cameraIdentity:await validSession(s.data.hash);
    if(!authorized){if(s.data.role==='monitor')s.emit('auth:revoked');s.disconnect(true);}
  }}
  catch{for(const s of io.sockets.sockets.values())s.disconnect(true);}
  finally{checkingAuthorization=false;}
},60000);
const retention=setInterval(()=>{db.query("DELETE FROM activity WHERE created_at<now()-interval '30 days'").catch(()=>{});db.query("DELETE FROM sessions WHERE expires_at<now()").catch(()=>{});db.query('DELETE FROM station_pairings WHERE expires_at<=now()').catch(()=>{});},3600000);
app.use('/api',(_req,res)=>res.status(404).json({error:'Ruta desconocida'}));
app.use(express.static(fileURLToPath(new URL('../public/',import.meta.url)),{index:'index.html'}));
app.use((err,_req,res,_next)=>{
  if(err instanceof z.ZodError)return res.status(400).json({error:'Datos inválidos'});
  console.error('Error de solicitud');res.status(500).json({error:'Error del servidor'});
});
await migrate();
if(!(await db.query('SELECT 1 FROM owner')).rowCount){
  console.info('[SETUP] '+(setupTokenState(process.env.SETUP_TOKEN)==='ready'?'Token de instalación configurado':'Token de instalación ausente o inválido'));
}else console.info('[SETUP] Propietario ya creado; instalación cerrada');
server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Vigilancia Canela disponible'));
process.on('SIGTERM',()=>{clearInterval(timer);clearInterval(authTimer);clearInterval(retention);io.close(()=>{server.close(()=>db.end().finally(()=>process.exit(0)));});setTimeout(()=>process.exit(1),10000).unref();});
