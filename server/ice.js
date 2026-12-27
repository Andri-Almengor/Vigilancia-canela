export async function iceConfig(mode='auto',env=process.env,request=fetch){
  const stun=(env.STUN_URLS||'stun:stun.cloudflare.com:3478').split(',').map(s=>s.trim()).filter(s=>s.startsWith('stun:')||s.startsWith('stuns:'));
  if(mode==='stun'||env.TURN_PROVIDER!=='cloudflare'){
    if(mode==='relay')throw new Error('TURN no configurado');
    return {iceServers:stun.length?[{urls:stun}]:[],iceTransportPolicy:'all'};
  }
  const id=env.CLOUDFLARE_TURN_KEY_ID,secret=env.CLOUDFLARE_TURN_API_TOKEN;
  if(!id||!secret)throw new Error('Faltan credenciales TURN');
  const ttl=Number(env.TURN_CREDENTIAL_TTL_SECONDS||43200);
  if(!Number.isInteger(ttl)||ttl<600||ttl>86400)throw new Error('TTL TURN inválido');
  const response=await request('https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(id)+'/credentials/generate-ice-servers',{
    method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({ttl}),signal:AbortSignal.timeout(10000)
  });
  if(!response.ok)throw new Error('No se pudieron generar credenciales TURN');
  const result=await response.json();
  if(!Array.isArray(result.iceServers)||!result.iceServers.length)throw new Error('Respuesta TURN inválida');
  return {iceServers:result.iceServers,iceTransportPolicy:mode==='relay'?'relay':'all'};
}
