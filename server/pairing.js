import {randomUUID} from 'node:crypto';
import QRCode from 'qrcode';
import {z} from 'zod';
import {rateLimit} from 'express-rate-limit';
import {randomToken,tokenHash} from './security.js';
const uuid=z.string().uuid(),claim=z.string().regex(/^[a-f0-9]{64}$/);
const proof=z.object({id:uuid,claim}).strict();
const metadata='id,name,video,microphone,speaker,expires_at,(approved_by IS NOT NULL) AS approved';
export function registerPairingRoutes(app,{db,auth,secret,origin,production,deviceSchema,cameraHash,cameraIdentity,refresh}){
 const startLimit=rateLimit({windowMs:600000,limit:10,standardHeaders:'draft-7',legacyHeaders:false});
 const actionLimit=rateLimit({windowMs:60000,limit:45,standardHeaders:'draft-7',legacyHeaders:false});
 app.post('/api/pairing/start',startLimit,async(req,res)=>{
  const p=deviceSchema.parse(req.body);
  if(await cameraIdentity(cameraHash(req.headers.cookie)))return res.status(409).json({error:'Esta computadora ya está registrada'});
  const id=randomUUID(),token=randomToken(),approvalUrl=origin+'/#vincular='+id;
  // Encode only the approval URL. The secret proving possession never appears in the QR.
  const qr=await QRCode.toDataURL(approvalUrl,{errorCorrectionLevel:'M',width:320,margin:4});
  const client=await db.connect();let row;
  try{
   await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(728143)');
   await client.query('DELETE FROM station_pairings WHERE expires_at<=now()');
   if(Number((await client.query('SELECT count(*) AS n FROM station_pairings')).rows[0].n)>=40){await client.query('ROLLBACK');return res.status(429).json({error:'Demasiadas solicitudes. Intenta más tarde.'});}
   row=(await client.query('INSERT INTO station_pairings(id,claim_hash,name,video,microphone,speaker) VALUES($1,$2,$3,$4,$5,$6) RETURNING expires_at',[id,tokenHash(token,secret),p.name,p.video,p.microphone,p.speaker])).rows[0];
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  res.status(201).json({id,claim:token,expires_at:row.expires_at,approvalUrl,qr});
 });
 app.post('/api/pairing/inspect',auth,actionLimit,async(req,res)=>{
  const {id}=z.object({id:uuid}).strict().parse(req.body);
  const row=(await db.query('SELECT '+metadata+' FROM station_pairings WHERE id=$1 AND expires_at>now()',[id])).rows[0];
  if(!row)return res.status(404).json({error:'Solicitud no disponible o vencida'});
  res.json(row);
 });
 app.post('/api/pairing/approve',auth,actionLimit,async(req,res)=>{
  const {id}=z.object({id:uuid}).strict().parse(req.body);
  const row=(await db.query('UPDATE station_pairings SET approved_by=$2 WHERE id=$1 AND expires_at>now() AND approved_by IS NULL AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=$2 AND expires_at>now()) RETURNING id',[id,req.sessionHash])).rows[0];
  if(!row)return res.status(409).json({error:'Solicitud vencida o ya autorizada'});
  res.json({ok:true});
 });
 app.post('/api/pairing/reject',auth,actionLimit,async(req,res)=>{
  const {id}=z.object({id:uuid}).strict().parse(req.body);
  await db.query('DELETE FROM station_pairings WHERE id=$1',[id]);res.json({ok:true});
 });
 app.post('/api/pairing/cancel',actionLimit,async(req,res)=>{
  const p=proof.parse(req.body);
  await db.query('DELETE FROM station_pairings WHERE id=$1 AND claim_hash=$2',[p.id,tokenHash(p.claim,secret)]);res.json({ok:true});
 });
 app.post('/api/pairing/claim',actionLimit,async(req,res)=>{
  const p=proof.parse(req.body),hash=tokenHash(p.claim,secret);
  if(await cameraIdentity(cameraHash(req.headers.cookie)))return res.status(409).json({error:'Esta computadora ya está registrada'});
  const client=await db.connect();let id,token;
  try{
   await client.query('BEGIN');
   const preview=(await client.query('SELECT approved_by FROM station_pairings WHERE id=$1 AND claim_hash=$2 AND expires_at>now()',[p.id,hash])).rows[0];
   if(!preview){await client.query('ROLLBACK');return res.status(404).json({error:'Solicitud no disponible o vencida'});}
   if(!preview.approved_by){await client.query('ROLLBACK');return res.status(202).json({pending:true});}
   // Lock session before request, consistent with cascading revocation.
   if(!(await client.query('SELECT 1 FROM sessions WHERE token_hash=$1 AND expires_at>now() FOR SHARE',[preview.approved_by])).rowCount){await client.query('ROLLBACK');return res.status(403).json({error:'La autorización del propietario ya no es válida'});}
   const row=(await client.query('SELECT * FROM station_pairings WHERE id=$1 AND claim_hash=$2 AND approved_by=$3 AND expires_at>now() FOR UPDATE',[p.id,hash,preview.approved_by])).rows[0];
   if(!row){await client.query('ROLLBACK');return res.status(404).json({error:'Solicitud no disponible o vencida'});}
   id=randomUUID();token=randomToken();
   await client.query('INSERT INTO devices(id,name,video,microphone,speaker) VALUES($1,$2,$3,$4,$5)',[id,row.name,row.video,row.microphone,row.speaker]);
   await client.query('INSERT INTO device_credentials(device_id,token_hash) VALUES($1,$2)',[id,tokenHash(token,secret)]);
   await client.query('DELETE FROM station_pairings WHERE id=$1',[p.id]);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  res.cookie('vc_camera',token,{httpOnly:true,secure:production,sameSite:'strict',path:'/',maxAge:30*86400000});
  refresh();res.status(201).json({id});
 });
}
