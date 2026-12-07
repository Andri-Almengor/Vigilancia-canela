# Vigilancia Canela

Monitoreo privado doméstico de mascotas con video y audio en vivo, sin grabaciones, fotografías ni almacenamiento de medios. **Candidato de prueba de la versión 1.0; no publicado ni validado integralmente con hardware real.** La rama de desarrollo y el PR deben permanecer abiertos hasta la aceptación del propietario.

## Funciones actuales
- Cámaras múltiples, video y escucha bajo demanda, voz bidireccional desde teléfono, pulsación o toque y máximo de 60 segundos por sesión de toque. El receptor único se elige automáticamente; si hay varios, el propietario designa uno principal.
- Interfaz responsiva basada en Stitch, carga skeleton, zoom digital 1–4×, perfiles objetivo 240–1080p y adaptación hasta 720p en automático. Resolución efectiva depende de hardware, navegador y red.
- Modo cámara persistente opt-in, recuperación de estación y pantalla offline; monitor recupera video en primer plano hasta seis intentos dentro de diez minutos, sin reactivar voz automáticamente. La recuperación requiere una autorización vigente.
- Detección local de movimiento y sonidos fuertes, sensibilidad y restauración opcional; no identifica ladridos. Con detección activa se usan continuamente sensores seleccionados; solo se envían eventos, con cooldown de un minuto por tipo/cámara y retención de actividad de 30 días. El análisis de sonido se pausa durante voz remota.
- Avisos internos y Web Push opcional (VAPID, consentimiento, preferencias y prueba); hasta ocho suscripciones asociadas a sesiones de propietario. No se garantiza entrega si Render está caído.
- Consumo estimado por día, siete días, mes y cámara, recibido/enviado, directo/TURN/desconocido; presupuesto mensual TURN estimado, nunca tope duro de facturación.
- Sesiones de propietario de siete días, revocación remota, cambio de contraseña, recuperación por código de emergencia de un solo uso y QR temporal de cinco minutos para vincular estaciones sin contraseña del propietario.
- Credencial de cámara independiente de 30 días, renovación con contraseña desde estación registrada antes de vencer y revocación desde Cámaras.
- PWA y aplicación de Windows x64 (WinForms/.NET 10 + WebView2), portable e instalador Inno Setup por usuario, perfil independiente, bandeja e inicio voluntario al entrar en Windows. Requiere WebView2 Runtime; ejecutables sin firma.

## Arquitectura y privacidad
Node 22 + Express, Socket.IO para señalización, PostgreSQL externo (Neon), WebRTC P2P; Cloudflare TURN opcional y deshabilitado por defecto. Frontend ES modules y CSS sin compilación pesada. Se mantuvo esta arquitectura ligera en vez de migrar a React/TypeScript; no es una implementación de esa parte de la especificación original. No hay endpoints de subida de medios. El historial guarda eventos y estadísticas, no contenido multimedia. No se mantiene Render despierto artificialmente.

## Uso
En la computadora abre la web o la aplicación Windows, vincula por QR o inicia sesión, registra capacidades, concede permisos y pulsa Activar modo cámara. En el teléfono inicia sesión como propietario, entra en En vivo y selecciona Ver. Para audio, habilita Escuchar y prepara micrófono; en la estación usa Habilitar audio y Probar bocinas si el navegador bloquea reproducción. Activa detección solo si deseas captura local continua. Detener modo cámara elimina la intención guardada; cerrar únicamente la ventana conserva la preferencia para la próxima apertura.

## Desarrollo local
1. Node 22 y PostgreSQL local de desarrollo, distinto de producción.
2. Clona el repositorio y selecciona la rama de desarrollo.
3. Ejecuta `npm ci` y copia `.env.example` a `.env`.
4. Genera dos secretos independientes con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`: SESSION_SECRET y SETUP_TOKEN. Rellena DATABASE_URL.
5. Ejecuta `npm run dev`. Abre http://localhost:3000. El servidor aplica migraciones 001–009. Configura el propietario; SETUP_TOKEN queda inutilizable después de la instalación.
6. En producción usa HTTPS. Nunca publiques .env, contraseñas, códigos de emergencia o claves privadas.

## Documentación vigente
- [Puesta en marcha y aceptación de la versión candidata](docs/ACEPTACION_V1.md): pasos para el servicio existente, evidencia y criterios de publicación.
- [Despliegue Render / Neon / Cloudflare](docs/DESPLIEGUE.md): configuración, VAPID y límites.
- [Windows: instalación y uso](desktop/windows/README.md).
- [Checklist físico](docs/PRUEBAS_MANUALES.md).
- [Pruebas de resistencia](docs/RESISTENCIA.md).
- [Auditoría interna](docs/AUDITORIA.md).

## Pruebas y estado
`npm run build` verifica sintaxis y genera iconos; `npm test` ejecuta unitarias; `npm run test:integration` usa TEST_DATABASE_URL de una base vacía exclusiva de prueba; `npm run test:e2e` usa E2E_DATABASE_URL y Chromium simulado; `npm run test:soak` exige PostgreSQL local vacío y medios sintéticos. CI compila y prueba Windows y genera paquetes; auditorías npm y NuGet bloquean hallazgos altos/críticos.

Referencia comprobada: commit ed5dd09, CI 47874634071: 35 unitarias, integración, Chromium, ensayo de 90 s (3 ciclos, 3 verificaciones de voz, 1 recuperación, 25 muestras), auditorías y prueba instalar/reinstalar/desinstalar Windows aprobados. No son resultados de hardware físico ni de 1–24 horas.

## Límites antes de publicar
Pendientes validación física de audio, QR, Push, detección, Windows en bandeja y recuperación, pruebas prolongadas de 1/4/8/24 horas y aceptación del propietario. No hay garantía de vigilancia continua si Render Free duerme, Windows se suspende/apaga o se cierra el navegador. La credencial de estación vence a los 30 días. La detección no es un sistema de emergencia; no sustituye supervisión humana. TURN puede generar cargos y no se debe habilitar solo para probar. El instalador no está firmado, no tiene actualizador automático y requiere runtime WebView2. Los informes de auditoría no constituyen certificación externa de seguridad. No hay publicación 1.0 hasta completar los criterios de aceptación.
