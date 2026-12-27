import {z} from 'zod';
import {rateLimit} from 'express-rate-limit';
import {randomToken,tokenHash,passwordHash,passwordMatches,safeEqual} from './security.js';
export function recoveryHash(code,secret){return tokenHash('owner-recovery:v1:'+code,secret);}
export function registerRecoveryRoutes(app,{db,auth,secret,disconnectSessions,sessionCookie}){
 const limit=rateLimit({windowMs:600000,limit:5,standardHeaders:'draft-7',legacyHeaders:false});
 app.get('/api/auth/recovery',auth,async(_req,res)=>{
  const row=(await db.query('SELECT recovery_created_at FROM owner')).rows[0];
  res.json({enabled:!!row?.recovery_created_at,created_at:row?.recovery_created_at||null});
 });
 app.post('/api/auth/recovery/generate',auth,limit,async(req,res)=>{
  const {password}=z.object({password:z.string().min(12).max(128)}).strict().parse(req.body);
  const original=(await db.query('SELECT password_hash FROM owner')).rows[0];
  if(!original||!await passwordMatches(password,original.password_hash))return res.status(403).json({error:'Contraseña actual incorrecta'});
  const code=randomToken(),client=await db.connect();
  try{
   await client.query('BEGIN');
   const current=(await client.query('SELECT password_hash FROM owner FOR UPDATE')).rows[0];
   if(!current||current.password_hash!==original.password_hash||!(await client.query('SELECT 1 FROM sessions WHERE token_hash=$1 AND expires_at>now() FOR SHARE',[req.sessionHash])).rowCount){
    await client.query('ROLLBACK');return res.status(409).json({error:'La autorización cambió. Inicia sesión nuevamente.'});
   }
   await client.query('UPDATE owner SET recovery_hash=$1,recovery_created_at=now()',[recoveryHash(code,secret)]);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  // Return once. No logging, cookie, URL or plaintext persistence.
  res.json({code});
 });
 app.post('/api/auth/recovery/reset',limit,async(req,res)=>{
  const p=z.object({code:z.string().trim().regex(/^[a-f0-9]{64}$/i),newPassword:z.string().min(12).max(128)}).strict().parse(req.body);
  const hash=recoveryHash(p.code.toLowerCase(),secret);
  const original=(await db.query('SELECT recovery_hash FROM owner')).rows[0];
  if(!original?.recovery_hash||!safeEqual(hash,original.recovery_hash))return res.status(403).json({error:'Código de recuperación inválido o utilizado'});
  const next=await passwordHash(p.newPassword),client=await db.connect();let revoked=[];
  try{
   await client.query('BEGIN');
   const current=(await client.query('SELECT recovery_hash FROM owner FOR UPDATE')).rows[0];
   if(!current?.recovery_hash||!safeEqual(hash,current.recovery_hash)){await client.query('ROLLBACK');return res.status(403).json({error:'Código de recuperación inválido o utilizado'});}
   await client.query('UPDATE owner SET password_hash=$1,recovery_hash=NULL,recovery_created_at=NULL',[next]);
   revoked=(await client.query('DELETE FROM sessions RETURNING token_hash')).rows.map(r=>r.token_hash);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  disconnectSessions(revoked);res.clearCookie('vc_session',sessionCookie);res.json({ok:true});
 });
}
