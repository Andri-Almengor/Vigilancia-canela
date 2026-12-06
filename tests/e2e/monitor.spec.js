import {test,expect} from '@playwright/test';
test('propietario, cámara local y monitor móvil con video WebRTC real de dispositivo simulado',async({browser})=>{
 const camContext=await browser.newContext({permissions:['camera','microphone']});
 const monitorContext=await browser.newContext({viewport:{width:390,height:844},permissions:['microphone']});
 try{
  const camera=await camContext.newPage(),monitor=await monitorContext.newPage();
  await camera.goto('/');await camera.getByPlaceholder('Nombre de usuario').fill('owner-e2e');await camera.getByPlaceholder('Mínimo 12 caracteres').fill('password-e2e-123');await camera.getByPlaceholder('Credencial de instalación').fill('t'.repeat(64));await camera.getByRole('button',{name:'Crear propietario'}).click();
  await camera.getByRole('button',{name:'Configurar esta cámara'}).click();
  await camera.getByPlaceholder('Ej. Habitación de Canela').fill('Habitación');
  await camera.getByRole('button',{name:'Activar modo cámara'}).click();
  await expect(camera.getByText('Cámara disponible. Esperando conexión')).toBeVisible({timeout:25000});
  await monitor.goto('/');await monitor.getByPlaceholder('Nombre de usuario').fill('owner-e2e');await monitor.getByPlaceholder('Mínimo 12 caracteres').fill('password-e2e-123');await monitor.getByRole('button',{name:'Iniciar sesión'}).click();
  await monitor.getByRole('button',{name:'Ver',exact:true}).click();
  await expect.poll(async()=>monitor.locator('video').evaluate(v=>v.videoWidth),{timeout:35000}).toBeGreaterThan(0);
  await monitor.getByRole('button',{name:'Escuchar',exact:true}).click();
  await expect.poll(()=>monitor.locator('video').evaluate(v=>v.muted)).toBe(false);
  await monitor.getByRole('button',{name:'Detener',exact:true}).click();
  await expect(monitor.locator('video')).toHaveCount(0);
  await expect(camera.getByText('Cámara disponible. Esperando conexión')).toBeVisible({timeout:15000});
  await monitor.getByRole('button',{name:'Ajustes',exact:true}).click();
  await expect(monitor.getByText('Diagnóstico técnico')).toBeVisible();
  const manifest=await (await monitor.request.get('/manifest.webmanifest')).json();
  expect(manifest.icons.some(i=>i.sizes==='512x512')).toBeTruthy();
  expect((await monitor.request.get('/icons/icon-512.png')).ok()).toBeTruthy();
 }finally{await monitorContext.close();await camContext.close();}
});
