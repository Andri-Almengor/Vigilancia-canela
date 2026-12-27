# Puesta en marcha y aceptación — versión candidata 1.0

Este documento distingue el código implementado, las pruebas automáticas aprobadas y las comprobaciones que solo puede realizar el propietario. No es una declaración de publicación. Mantener PR #1 abierto y sin fusionar hasta autorización explícita.

## 1. Estado de referencia
- Commit probado: ed5dd0980c715ae85d6914785fd3216675d8cb20.
- CI: https://github.com/Andri-Almengor/Vigilancia-canela/actions/runs/47874634071.
- 35 pruebas unitarias, 1 prueba de integración, 1 E2E Chromium y 1 de resistencia (90 segundos, 3 ciclos, 3 comprobaciones de voz, 1 recuperación y 25 muestras). Todas aprobadas.
- npm y NuGet: sin hallazgos reportados en la revisión previa de dependencias; los controles actuales de severidad pasaron. No implica ausencia de vulnerabilidades desconocidas.
- Windows: compilación, política local, instalación, reinstalación y desinstalación aprobadas. No se probó captura física mediante WebView2.
- Ensayos largos y prueba física pendientes. No utilizar este sistema como único medio de supervisión de una mascota.

## 2. Actualizar el servicio Render existente
No crear otro servicio ni otra base de datos. El propietario ya dispone de https://vigilancia-canela.onrender.com/ y una base Neon. Las modificaciones de cuentas y producción requieren su autorización.

1. Confirmar que la CI del SHA elegido esté aprobada. Anotar SHA actualmente desplegado y el SHA nuevo desde el panel Render.
2. Confirmar una copia de seguridad recuperable de Neon antes de migrar. No restaurar ni borrar datos sin autorización; si se prueba una restauración, usar una base separada. No compartir conexión o copia por chat.
3. Verificar rama feat/vigilancia-canela-mvp para las pruebas, build `npm ci --include=dev && npm run build && npm test`, start `npm run start:prod`, health `/health`. Conservar DATABASE_URL, SESSION_SECRET y el resto de variables existentes. No regenerar secretos.
4. Si el propietario ya fue creado, SETUP_TOKEN no se necesita; puede retirarse cuando el propietario confirme. No volver a ejecutar setup.
5. Mantener TURN_PROVIDER=none y TURN_ALLOW_RELAY=false si la conexión directa funciona; no activar servicios facturables.
6. Desplegar solo el SHA aprobado usando el panel del servicio existente. Las migraciones 001–009 se aplican transaccionalmente y solo una vez. Confirmar despliegue exitoso, /health, autenticación, cámaras e historial. /health comprueba disponibilidad HTTP, no demuestra acceso a cada recurso ni video.
7. En caso de fallo, revisar logs sin copiar secretos. No borrar base, no repetir setup. Un rollback de código no revierte las migraciones. Verificar compatibilidad de esquema y respaldo antes de restaurar; usar el último SHA conocido si procede. No afirmar éxito hasta observar el servicio.

## 3. Preparar Windows
Descargar desde la CI aprobada el artefacto vigilancia-canela-installer-windows-x64. Descomprimir y ejecutar VigilanciaCanela-Setup-x64.exe solo desde el repositorio controlado. No está firmado digitalmente. Requiere WebView2 Runtime. Cerrar la estación antes de actualizar y conservar su perfil. La primera vinculación del perfil WebView2 es independiente de la web. Seguir la guía de Windows.

## 4. Validación física inicial
Registrar resultado, fecha, SHA, navegador/dispositivo y red (sin IP, cookies, códigos ni información privada). No marcar aprobado antes de observar.

| Prueba | Criterio de aceptación | Estado inicial |
|---|---|---|
| Video en Wi-Fi | Imagen fluida y cuadros nuevos | Pendiente |
| Video con datos móviles | Ruta identificada y reproducción estable | Usuario reportó video anteriormente; repetir en SHA candidato |
| Escuchar | Sonido del entorno audible en teléfono | Pendiente |
| Hablar + video | PC reproduce voz, video continúa, silencio al detener | Pendiente |
| Detección | Movimiento/sonido genera evento, sin grabación | Pendiente |
| QR | Vinculación autorizada y uso único, no captura hasta activar | Pendiente |
| Reinicio Render | Estación autorizada se restaura sin intervención, voz no se reactiva | Pendiente |
| Windows bandeja | Video/voz y detección continúan con ventana oculta si motor lo permite | Pendiente |
| Inicio Windows | Tras iniciar sesión, app abre y restaura autorización | Pendiente |
| Revocación | Cámara deshabilitada corta transmisión y no se reactiva | Pendiente |
| Web Push | Permiso, prueba real, aviso con monitor cerrado y baja | Pendiente si se habilita |
| Recuperación | Código de emergencia de un solo uso, prueba en cuenta aislada | Pendiente físico |

Web Push es opcional. Si se necesita, generar claves VAPID una vez según DESPLIEGUE.md, conservarlas como secretos de Render, habilitar y comprobar en el teléfono. No usar el código de emergencia real para una prueba innecesaria.

## 5. Resistencia y rendimiento
Ejecutar primero la prueba de 1 h aislada según RESISTENCIA.md; luego 4, 8 y 24 h según recursos disponibles. La ejecución en Actions puede consumir minutos; no iniciarla sin revisar autorización/cuota. Para 8/24 h usar equipo propio con PostgreSQL aislado. En una prueba física, observar Task Manager (app + WebView2), red, temperatura y estabilidad. No hace falta mantener una transmisión activa 24 h en producción ni activar TURN para demostrar resistencia. Anotar fallos, duración, ruta, consumo medido y reinicios. Revisar tendencia de recursos entre ciclos; no prometer ausencia de fugas con una prueba corta.

## 6. Puerta de publicación
- [ ] CI completa verde para el SHA final, incluyendo resistencia y auditorías.
- [ ] Copia recuperable y procedimiento de despliegue verificados.
- [ ] Pruebas físicas esenciales de video, voz, recuperación y permisos aprobadas.
- [ ] Pruebas largas ejecutadas, resultados revisados y regresiones corregidas.
- [ ] Si se habilitan, detección persistente y Push validados físicamente.
- [ ] Instalador Windows probado en equipo real y limitaciones de firma aceptadas.
- [ ] Costos y configuración de TURN revisados; mantener apagado si no es necesario.
- [ ] Propietario acepta limitaciones de Render Free, credenciales y Windows.
- [ ] Propietario autoriza explícitamente fusión y publicación 1.0.

No aumentar versiones, publicar releases ni fusionar PR hasta cumplir criterios y recibir autorización. Si quedan pendientes únicamente acciones físicas o aprobación, detener cambios innecesarios y registrar qué falta.

## 7. Evidencia mínima de una prueba
Fecha / SHA / tipo de prueba / duración / dispositivo (modelo genérico) / red Wi-Fi o móvil / ruta ICE / video / audio / reconexiones / MB / CPU-RAM observadas / resultado / incidencia y pasos para reproducir. No guardar medios ni secretos. Las capturas de pantalla, si el propietario las aporta para diagnóstico, deben ocultar datos privados.
