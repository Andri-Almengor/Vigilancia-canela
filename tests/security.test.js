import test from 'node:test';
import assert from 'node:assert/strict';
import {passwordHash,passwordMatches,randomToken,tokenHash,readCookie,sameOrigin} from '../server/security.js';
import {iceConfig} from '../server/ice.js';
test('contraseñas: salt único y verificación',async()=>{
 const a=await passwordHash('contraseña segura'),b=await passwordHash('contraseña segura');
 assert.notEqual(a,b);assert.equal(await passwordMatches('contraseña segura',a),true);assert.equal(await passwordMatches('incorrecta',a),false);
});
test('sesión no almacena token original',()=>{const t=randomToken();assert.equal(t.length,64);assert.notEqual(tokenHash(t,'secret'),t);assert.equal(readCookie('x=1; vc_session='+t),t);});
test('origen exacto',()=>{assert.equal(sameOrigin('https://a.test','https://a.test'),true);assert.equal(sameOrigin('https://a.test.evil','https://a.test'),false);assert.equal(sameOrigin(undefined,'https://a.test'),false);});
test('TURN desactivado por defecto',async()=>{const v=await iceConfig('auto',{});assert.equal(v.iceTransportPolicy,'all');await assert.rejects(iceConfig('relay',{}));});
test('credenciales TURN temporales y sin secreto en respuesta',async()=>{
 const v=await iceConfig('relay',{TURN_PROVIDER:'cloudflare',CLOUDFLARE_TURN_KEY_ID:'key',CLOUDFLARE_TURN_API_TOKEN:'secret'},async(url,opts)=>{
 assert.match(url,/generate-ice-servers$/);assert.equal(opts.headers.Authorization,'Bearer secret');return {ok:true,json:async()=>({iceServers:[{urls:['turn:example.test'],username:'temp',credential:'temp2'}]})};
 });assert.equal(v.iceTransportPolicy,'relay');assert.ok(!JSON.stringify(v).includes('secret'));
});

import {setupTokenState,setupTokenMatches} from '../server/security.js';
test('token de instalación: espacios accidentales sin aceptar claves distintas',()=>{
 const key='a'.repeat(64);
 assert.equal(setupTokenState(undefined),'missing');
 assert.equal(setupTokenState('short'),'invalid');
 assert.equal(setupTokenMatches(' '+key+'\n',key+'\r\n'),true);
 assert.equal(setupTokenMatches('SETUP_TOKEN='+key,key),false);
 assert.equal(setupTokenMatches('b'.repeat(64),key),false);
 assert.equal(setupTokenMatches('',undefined),false);
});
