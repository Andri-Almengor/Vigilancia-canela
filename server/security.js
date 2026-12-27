import { randomBytes, createHmac, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
export const randomToken = () => randomBytes(32).toString('hex');
export function safeEqual(a,b) {
  const x=Buffer.from(String(a)), y=Buffer.from(String(b));
  return x.length===y.length && timingSafeEqual(x,y);
}
export async function passwordHash(password) {
  const salt=randomBytes(16).toString('hex');
  const hash=await derive(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024});
  return salt+':'+hash.toString('hex');
}
export async function passwordMatches(password,stored) {
  const [salt,hash]=String(stored).split(':');
  if(!salt||!hash)return false;
  const actual=await derive(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024});
  return safeEqual(actual.toString('hex'),hash);
}
export function tokenHash(token,secret) {
  return createHmac('sha256',secret).update(token).digest('hex');
}
export function readCookie(header='',name='vc_session') {
  const prefix=name+'=';
  return header.split(';').map(v=>v.trim()).find(v=>v.startsWith(prefix))?.slice(prefix.length)||'';
}
export function sameOrigin(origin,expected){return typeof origin==='string' && origin===expected;}

// Accept incidental whitespace around the setup secret, never a prefix or a different secret.
export function setupTokenState(configured){
 const value=typeof configured==='string'?configured.trim():'';
 return !value?'missing':value.length<32||value.length>256?'invalid':'ready';
}
export function setupTokenMatches(submitted,configured){
 return setupTokenState(configured)==='ready'&&typeof submitted==='string'&&safeEqual(submitted.trim(),configured.trim());
}
