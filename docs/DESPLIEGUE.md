# Despliegue de prueba (sin coste fijo previsto)
 
## Neon
1. Accede a https://console.neon.tech/ y crea un proyecto PostgreSQL Free.
2. En Connect selecciona la base y el usuario. Copia el connection string con SSL (preferiblemente el directo para migraciones y este pool pequeño).
3. Guarda en Render como DATABASE_URL, no en GitHub. No elimines los parámetros SSL.
4. Al iniciar, el servidor aplica las migraciones pendientes 001–009 dentro de una transacción con bloqueo, sin volver a ejecutar las ya registradas. Si falla, revisa logs sin publicar cadenas de conexión.

## Render
1. Accede a https://dashboard.render.com/ y vincula GitHub al repositorio.
2. Crea un Web Service de plan Free y selecciona la rama del PR para pruebas. No fusionar sin autorización.
3. Build: npm ci --include=dev && npm run build && npm test. Start: npm run start:prod. Health: /health. Runtime Node 22.
4. Configura NODE_ENV=production, DATABASE_URL, SESSION_SECRET, SETUP_TOKEN, APP_BASE_URL (opcional en Render: se utiliza RENDER_EXTERNAL_URL automáticamente; para un dominio propio define su origen HTTPS sin rutas), TURN_PROVIDER=none, TZ=America/Costa_Rica. Genera secretos independientes de 32 bytes; no uses valores de ejemplo. Render proporciona PORT.
5. Si usas Blueprint, selecciona el render.yaml de la rama y revisa el plan antes de confirmar. Alternativamente configura el servicio manualmente; no crees una segunda base de datos en Render.
6. Verifica /health, inicia la aplicación, crea el propietario y después elimina SETUP_TOKEN. Prueba en dos dispositivos en la misma red.

## Cloudflare TURN
1. Primero prueba P2P sin TURN. Para redes distintas, revisa https://developers.cloudflare.com/realtime/turn/ y sus precios/cuotas antes de habilitar.
2. En Cloudflare Dashboard, Realtime > TURN Server, crea una TURN key. Guarda ID y secreto inmediatamente. No es el token global de la cuenta.
3. En Render establece CLOUDFLARE_TURN_KEY_ID, CLOUDFLARE_TURN_API_TOKEN (secreto de esa TURN key), TURN_PROVIDER=cloudflare, TURN_ALLOW_RELAY=true y TURN_CREDENTIAL_TTL_SECONDS=43200, únicamente si el propietario autoriza posible consumo. Reinicia el servicio.
4. Ajustes > modo TURN obligatorio > Probar configuración; después conecta video y voz. Comprueba que la estadística indique TURN. Vuelve al modo automático.
5. Revisa consumo en el panel Cloudflare; las estadísticas de la aplicación no impiden cargos. No hay garantía de cero coste con TURN activado. Para desactivarlo cambia TURN_PROVIDER=none y cierra sesiones.
 
Referencias oficiales: https://render.com/docs/free ; https://render.com/docs/blueprint-spec ; https://neon.com/docs/connect/connect-from-any-app ; https://developers.cloudflare.com/realtime/turn/generate-credentials/

## Control de coste TURN
TURN exige autorización explícita TURN_ALLOW_RELAY=true además de TURN_PROVIDER=cloudflare. TURN_ESTIMATED_LIMIT_GB (100 GB por defecto, 0 bloquea nuevas credenciales) compara el tráfico relay estimado por monitores con un umbral local. Al alcanzarlo el modo auto vuelve a STUN; el modo relay se rechaza. No corta credenciales ya emitidas ni garantiza coste cero; los incrementos diarios se asignan a la fecha de recepción en Costa Rica; el histórico previo a la migración 006 se atribuye una vez al último reporte. Revisar el panel de Cloudflare y las cuotas compartidas antes de habilitar. Consulta https://developers.cloudflare.com/realtime/turn/faq/ .

## Diagnóstico de instalación inicial
Si aparece credencial incorrecta, comprueba Environment > Save, rebuild, and deploy y copia solo el valor de SETUP_TOKEN. Save only y Restart service pueden conservar la configuración anterior. Los logs [SETUP] indican si el token está configurado, si no coincide o si ya existe propietario, sin revelar el secreto. No cambies SESSION_SECRET ni borres la base de datos.

## Web Push (opcional)
No requiere un servicio de pago adicional. En la computadora con Node 22, clona/actualiza la rama y ejecuta `npm ci`, luego `npx --no-install web-push generate-vapid-keys --json`. Guarda las dos claves como variables de Render `PUSH_VAPID_PUBLIC_KEY` y `PUSH_VAPID_PRIVATE_KEY`; no pegues la privada en GitHub ni en el chat. Añade `PUSH_ENABLED=true`; el subject VAPID usa por defecto el origen HTTPS de Render (opcional `PUSH_VAPID_SUBJECT=mailto:...`). Guarda y despliega. La migración 005 crea la tabla de suscripciones. Abre Ajustes > Notificaciones en el teléfono, selecciona tipos, concede permiso y envía prueba. iPhone requiere app web instalada en pantalla de inicio y compatibilidad con Web Push. No se registran suscripciones automáticamente; al expirar la sesión de 7 días o cerrar sesión se elimina la suscripción del servidor. No gires las claves sin volver a suscribir los dispositivos. No se garantiza entrega ni avisos mientras Render está caído: se envían al registrar eventos, no se usa un servicio de vigilancia externo.

## Estación Windows
No se requiere otro servicio ni configuración de Render. Consulta [guía de escritorio](../desktop/windows/README.md) para descargar el artefacto Windows x64 de CI, instalar WebView2 Runtime, vincular el perfil local y configurar el inicio automático voluntario.

Para instalación tradicional de Windows, descargar el artefacto `vigilancia-canela-installer-windows-x64` de una CI aprobada. Ejecutar el Setup y vincular la estación si no tiene perfil previo; WebView2 Runtime debe estar instalado. No requiere permisos de administrador ni cambios de servidor.

## Servicio existente y aceptación
Para actualizar el servicio ya configurado, seguir [ACEPTACION_V1.md](ACEPTACION_V1.md). No recrear Neon/Render ni cambiar SESSION_SECRET. El rollback de código no revierte migraciones; verificar respaldo y compatibilidad. TURN y Push siguen siendo opcionales. No fusionar o publicar sin aprobación.
