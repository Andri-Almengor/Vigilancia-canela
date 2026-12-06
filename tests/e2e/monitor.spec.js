import {test,expect} from '@playwright/test';
test('propietario, cámara local y monitor móvil con video WebRTC real de dispositivo simulado',async({browser})=>{
 const camContext=await browser.newContext({permissions:['camera','microphone']});
 const monitorContext=await browser.newContext({viewport:{width:390,height:844},permissions:['microphone']});
 try{
  const camera=await camContext.newPage(),monitor=await monitorContext.newPage();
  await camContext.addInitScript(()=>{
   const Native=window.RTCPeerConnection;window.__testPeers=[];
   window.RTCPeerConnection=class extends Native{constructor(...args){super(...args);window.__testPeers.push(this);}};
  });
  await monitorContext.addInitScript(()=>{
   const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);window.__testTracks=[];
   navigator.mediaDevices.getUserMedia=async(...args)=>{const media=await original(...args);window.__testTracks.push(...media.getAudioTracks());return media;};
  });
  await camera.route('**/api/auth/status',async route=>{await new Promise(resolve=>setTimeout(resolve,700));await route.continue();});
  await camera.goto('/');await expect(camera.locator('.boot-skeleton')).toBeVisible();await camera.getByPlaceholder('Nombre de usuario').fill('owner-e2e');await camera.getByPlaceholder('Mínimo 12 caracteres').fill('password-e2e-123');await camera.getByPlaceholder('Credencial de instalación').fill('t'.repeat(64));await camera.getByRole('button',{name:'Crear propietario'}).click();
  await camera.getByRole('button',{name:'Configurar esta cámara'}).click();
  await camera.getByPlaceholder('Ej. Habitación de Canela').fill('Habitación');
  await camera.getByRole('button',{name:'Activar modo cámara'}).click();
  await expect(camera.getByText('Cámara disponible. Esperando conexión')).toBeVisible({timeout:25000});
  await monitor.goto('/');await monitor.getByPlaceholder('Nombre de usuario').fill('owner-e2e');await monitor.getByPlaceholder('Mínimo 12 caracteres').fill('password-e2e-123');await monitor.getByRole('button',{name:'Iniciar sesión'}).click();
  await expect(monitor.getByText('Todo tranquilo por aquí')).toBeVisible();
  await expect(monitor.locator('.boot-skeleton')).toHaveCount(0);
  await monitor.getByRole('button',{name:'Ver',exact:true}).click();
  await expect.poll(async()=>monitor.locator('video').evaluate(v=>v.videoWidth),{timeout:35000}).toBeGreaterThan(0);
  await expect(monitor.locator('.video-loading')).toHaveCount(0);
  await expect(monitor.getByText('Todo tranquilo por aquí')).toBeHidden();
  await expect.poll(()=>monitor.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await monitor.getByRole('button',{name:'Acercar cámara'}).click();
  await expect(monitor.locator('.video-viewport')).toHaveAttribute('data-zoom','1.5');
  await monitor.getByRole('button',{name:'Restablecer zoom'}).click();
  await expect(monitor.locator('.video-viewport')).toHaveAttribute('data-zoom','1');
  await monitor.getByRole('button',{name:'Escuchar',exact:true}).click();
  await expect.poll(()=>monitor.locator('video').evaluate(v=>v.muted)).toBe(false);
  await monitor.getByRole('button',{name:'Detener',exact:true}).click();
  await expect(monitor.locator('video')).toHaveCount(0);
  await expect(camera.getByText('Cámara disponible. Esperando conexión')).toBeVisible({timeout:15000});
  await monitor.getByRole('button',{name:'Cámaras',exact:true}).click();
  await monitor.getByRole('button',{name:'Hacer principal'}).click();
  await expect(monitor.getByText(/Voz principal/)).toBeVisible();
  await monitor.getByRole('button',{name:'En vivo',exact:true}).click();
  await monitor.getByRole('button',{name:'Ver',exact:true}).click();
  await expect.poll(()=>monitor.locator('video').evaluate(v=>v.videoWidth),{timeout:35000}).toBeGreaterThan(0);
  await monitor.getByRole('button',{name:'Preparar micrófono',exact:true}).click();
  const talk=monitor.getByRole('button',{name:'Mantener pulsado para hablar'});
  await talk.scrollIntoViewIfNeeded();await talk.hover();await monitor.mouse.down();
  await expect(monitor.getByRole('button',{name:'Hablando por Habitación'})).toBeVisible({timeout:25000});
  await expect(camera.getByText('Voz remota autorizada')).toBeVisible();
  await expect.poll(()=>camera.evaluate(async()=>{
   let packets=0;for(const p of window.__testPeers){if(p.connectionState!=='connected')continue;for(const r of (await p.getStats()).values())if(r.type==='inbound-rtp'&&(r.kind==='audio'||r.mediaType==='audio'))packets+=r.packetsReceived||0;}return packets;
  }),{timeout:12000}).toBeGreaterThan(0);
  await monitor.mouse.up();
  await expect(talk).toBeVisible();
  await expect.poll(()=>monitor.evaluate(()=>window.__testTracks.length>0&&window.__testTracks.every(t=>t.readyState==='ended'))).toBe(true);
  await expect(camera.getByText('Voz remota en silencio')).toBeVisible();
  await expect(monitor.locator('video')).toBeVisible();
  await monitor.getByRole('button',{name:'Detener',exact:true}).click();
  await expect(camera.getByText('Cámara disponible. Esperando conexión')).toBeVisible({timeout:15000});
  await monitor.getByRole('button',{name:'Ajustes',exact:true}).click();
  await expect(monitor.getByText('Diagnóstico técnico')).toBeVisible();
  const manifest=await (await monitor.request.get('/manifest.webmanifest')).json();
  expect(manifest.icons.some(i=>i.sizes==='512x512')).toBeTruthy();
  expect((await monitor.request.get('/icons/icon-512.png')).ok()).toBeTruthy();
 }finally{await monitorContext.close();await camContext.close();}
});
