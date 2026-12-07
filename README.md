# Vigilancia Canela

Primera implementación de monitoreo privado doméstico. **Borrador técnico, no validado con hardware real.** No se graba video, audio ni fotografías.

## Arquitectura
Un proceso Node 22 + Express, Socket.IO solo para señalización, PostgreSQL externo (Neon) y WebRTC P2P; TURN de Cloudflare opcional. Frontend nativo ES modules y CSS, sin compilación pesada. Se eligió esta base ligera para priorizar el núcleo; React/TypeScript y el resto de la especificación quedan pendientes. No hay endpoints de subida de medios.

## Ejecutar local
1. Instala Node.js 22 y PostgreSQL (local o Neon).
2. Clona el repositorio y selecciona la rama de desarrollo.
3. Ejecuta `npm ci`.
4. Copia `.env.example` a `.env`. Genera dos secretos independientes mediante `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`, uno para SESSION_SECRET y otro para SETUP_TOKEN. Rellena DATABASE_URL.
5. Ejecuta `npm run dev`. Las migraciones se aplican al arrancar. Abre http://localhost:3000.
6. Configura el propietario con el SETUP_TOKEN. El token queda inutilizable después del primer propietario; quítalo del entorno en producción.
7. En otro navegador/dispositivo accede con el mismo propietario. En producción siempre usa HTTPS.

## Desplegar
Ver [guía de despliegue](docs/DESPLIEGUE.md). Nunca publiques .env o secretos. Las cuotas externas no se garantizan; TURN viene desactivado.

## Uso inicial
En computadora: Ajustes de energía sin suspensión, iniciar sesión, Configurar esta cámara, probar cámara/micrófono y bocinas, registrar y activar. En teléfono: entrar con el propietario y seleccionar Ver. En Cámaras designa un único receptor principal. Para hablar, mantén pulsado el botón hasta conectar y suelta para detener. Al abandonar el monitor se cierran las conexiones. El mismo equipo no debe utilizarse a la vez como monitor y cámara en la misma pestaña.
 
## Pruebas
`npm run build` comprueba sintaxis. `npm test` ejecuta tests unitarios de seguridad y configuración ICE. CI instala y ejecuta ambas comprobaciones. CI incluye además una prueba de integración con PostgreSQL temporal (npm run test:integration, TEST_DATABASE_URL de una base vacía de pruebas). No sustituye la validación de navegador, redes y hardware. No desplegar para uso sensible hasta validar.

## Alcance pendiente
- TypeScript/React, pruebas de integración y Playwright.
- QR, gestión avanzada de sesiones y recuperación/cambio de contraseña. La cámara usa una cookie HttpOnly específica de 30 días, con expiración en servidor y canal independiente del propietario. El propietario registra inicialmente la cámara; la reactivación local con credencial válida no exige sesión de propietario. Renovación segura pendiente.
- Perfiles de calidad y adaptación inicial incorporados; falta validarlos con redes reales, renovación ICE/TURN; reconexión multimedia inicial con reintentos limitados, solo en primer plano y sin reactivar voz, estadísticas por semana/mes/cámara y avisos de presupuesto. La resolución seleccionada es un objetivo, nunca una garantía.
- Detección local, Web Push, retención configurable, PWA con iconos PNG y validación en iOS.
- Administración completa de dispositivos, accesibilidad, revisión de seguridad, pruebas prolongadas, comprobación real de NAT/TURN y todas las funciones restantes de la especificación.
 
El servicio Free puede dormir/reiniciarse; el navegador puede suspender captura y reproducción. No se garantiza monitoreo continuo. No activar TURN facturable sin revisar precios y cuotas.

El cierre de una transmisión se aplica antes de guardar el acumulado final en PostgreSQL. La recuperación automática nunca vuelve a activar la voz del monitor y se cancela al ocultar la aplicación o detener la transmisión.

PWA: npm run build genera iconos PNG de 180, 192 y 512 píxeles. Ajustes incluye instalación cuando el navegador ofrece el evento y Screen Wake Lock opcional. CI incorpora Playwright Chromium con dispositivos multimedia simulados únicamente en pruebas. No sustituye cámaras físicas ni validación de redes distintas.

TURN requiere autorización doble (proveedor y TURN_ALLOW_RELAY=true). El umbral estimado de nuevas credenciales es configurable (100 GB por defecto), no equivale a un límite duro de facturación. Ver docs/DESPLIEGUE.md.

El lockfile fue generado por npm en CI y validado contra las dependencias declaradas. Utilizar npm ci para instalaciones reproducibles.

Renovación de cámara: antes de vencer, detener modo cámara, iniciar sesión como propietario en esa computadora y renovar con la contraseña actual. Se rota la cookie, invalida la anterior y se desconectan sus sockets. Si ya caducó y se perdió la cookie, deshabilitar el registro anterior y registrar de nuevo. Voz: una transmisión por receptor, límite de 20 s para conectar y liberación al soltar; el audio físico aún requiere prueba manual.

Interfaz: resumen de cámaras disponibles/activas/registradas, estado de conexión, receptor de voz visible, estado vacío de monitoreo, navegación táctil y controles adaptables. Revisión visual en equipos físicos pendiente.

Voz: el monitor espera confirmación de preparación de salida de audio de la estación antes de habilitar la pista. Preparar micrófono solicita permisos y detiene la captura inmediatamente. En estación activa se puede habilitar/probar las bocinas. La prueba física sigue siendo necesaria.

Zoom digital local de 1×–4× por cámara, controles +/- y restablecer, arrastre y gesto de dos dedos cuando el navegador entrega los eventos al visor ampliado. No cambia resolución ni caudal de video; la pantalla completa nativa de iOS puede no mostrar controles propios.

UI adaptada del diseño Stitch entregado por el usuario (paleta, escritorio con barra lateral, móvil con barra inferior, cámara protagonista, ajustes en cuadrícula, estación centrada). No se incorporan fotos ficticias, datos simulados, CDN de Tailwind ni Material Symbols. Tipografía usa Inter/Plus Jakarta Sans si están instaladas y fallback de sistema, sin descargas externas. Skeleton inicial, carga de cámaras, actividad, consumo y primer cuadro de video. La lógica multimedia sigue intacta.

Estabilidad: recuperación de video en primer plano hasta 6 intentos reales dentro de 10 minutos desde el fallo; mientras la estación no esté disponible no se gastan intentos. Tras 24 s sin cuadros nuevos con WebRTC conectado se intenta recuperar. La estación previamente activada reautoriza su socket al reconectar sin reactivar voz, con reintentos durante 90 s; revocación y cierre de página siguen exigiendo activación local. Contadores de reconexión y ruta ICE en diagnóstico sin credenciales. No mantiene activo Render artificialmente ni garantiza recuperación tras reiniciar Windows.

Modo cámara persistente: la activación deliberada se guarda localmente sin secretos, asociada al ID registrado y dispositivos seleccionados. Tras una caída/reinicio del servidor se reintenta sin límite de tiempo, con retroceso acotado, y tras recargar la página se restaura solo si la cookie de estación sigue autorizada. El botón Detener borra la intención y desconecta inmediatamente. Credencial vencida/revocada mantiene el estado local bloqueado, sin captura. No activa el navegador si está cerrado ni evita la suspensión de Windows. Después de recargar puede ser necesario habilitar audio localmente por restricciones de autoplay. No se envía voz automáticamente.

Móvil: interfaz de monitoreo inspirada en Stitch con cámara protagonista, selector horizontal, controles de zoom/calidad compactos, botón de voz con icono SVG y estado visible, navegación inferior con safe area, tarjetas de dispositivos, línea de tiempo y filtros de actividad, ajustes en una columna. No se incluyen funciones ni datos simulados. Pruebas de anchos 320–768 px en Chromium.

Si el navegador ya instaló la PWA/service worker y se recarga durante una interrupción, la pantalla offline conserva la intención local y reintenta el arranque con retroceso hasta 60 s; permite detenerla sin conexión. La recuperación no implica tráfico de medios mientras no exista una sesión autorizada. Los indicadores en video móvil reflejan cuadros recibidos, resolución efectiva y ruta ICE, sin datos ficticios.

Voz móvil: botón Hablar integrado bajo el reproductor incluso en pantalla completa personalizada, toque para comenzar/detener (máximo 60 s) además de mantener pulsado. Se elige automáticamente el único dispositivo habilitado con bocinas si no hay principal; con varios se exige principal explícito y no se cambia a otro si está offline. Primera autorización de voz confirmada antes de habilitar la pista. Reintentos de desbloqueo de Web Audio al restaurar la estación, sujetos a políticas del navegador; si está bloqueada, Habilitar audio local sigue siendo necesario. Se mantiene video durante voz. Prueba física pendiente.

## Detección local (primera integración)
Desde una estación activa, seleccionar movimiento y/o sonido fuerte, sensibilidad y pulsar Activar detección. Está apagada por defecto y requiere consentimiento local explícito; usa cámara/micrófono continuamente mientras esté activa, sin grabar. Muestreo de imagen reducido a 64×36 y nivel RMS de audio cada 500 ms, solo en RAM; se envía exclusivamente un evento de tipo movimiento/sonido, limitado a uno por tipo y cámara por minuto (también en servidor). El historial conserva tipo, hora y dispositivo durante 30 días. Sonido no clasifica ladridos. Se pausa el análisis de sonido durante una sesión de voz remota; los medios de monitoreo pueden reutilizar clones de pistas del detector. Detener detección no interrumpe transmisiones autorizadas. En esta primera versión se desactiva al perder la conexión, al recargar o al detener la estación; hay que habilitarla de nuevo localmente. Pendientes: calibración real, reanudación opt-in segura y Web Push.

Detección persistente opcional: marcar Restaurar detección automáticamente y activar localmente. Se guarda exclusivamente configuración de sensibilidad y tipos en la misma preferencia local de estación. Al desconectarse se liberan pistas y no se acumulan eventos offline; tras confirmar autorización de estación se recupera el análisis. Detener detección elimina el consentimiento de restauración; detener modo cámara elimina toda la preferencia. Si hardware, credencial o permiso fallan, se detiene y exige nueva acción local. No se eluden restricciones de reproducción/captura; no hay alertas push todavía.

Avisos internos opt-in desde Ajustes: notificaciones de movimiento, sonido y presencia de estaciones mientras el monitor está visible y autenticado. No se emiten a estaciones. El historial sigue siendo la fuente persistente. No equivale aún a Web Push con la app cerrada. Job temporal de CI prepara lockfile exacto de web-push@3.6.7 sin instalarlo en producción; completar el transporte, VAPID y consentimiento separado antes de habilitar Push.

Web Push opcional: dependencia web-push@3.6.7 y lockfile generado por npm en CI. Migración 005 de suscripciones ligadas a sesión de propietario, máximo 8, preferencias por movimiento/sonido/presencia, prueba y baja. Endpoint HTTPS limitado a servicios push conocidos, payload genérico sin nombres ni medios, TTL 60 s y eliminación de endpoints 404/410. Configuración de VAPID y activación explícita en Render, deshabilitada por defecto. Avisos internos también disponibles. No hay entrega garantizada si Render está apagado, ni detección externa de caída del propio servidor. Validación física pendiente.

Estadísticas avanzadas: migración 006 agrega incrementos diarios por sesión y cámara; reportes autenticados hoy/últimos 7 días/mes actual, filtros por cámara, gráfico, valores diarios y recibido/enviado/directo/TURN/no identificado. Los acumulados se escriben transaccionalmente con bloqueo de fila, sin duplicar reportes repetidos o fuera de orden. El presupuesto TURN se basa en incrementos del mes local. Los datos anteriores se atribuyen a la fecha del último reporte y no se inventa ruta directa; los intervalos que cruzan medianoche se atribuyen a fecha de recepción del incremento. Los últimos segundos de una desconexión pueden perderse. No es medición de facturación ni garantía de cuota.

Administración de sesiones (migración 007): identificadores públicos UUID independientes del hash de sesión, lista de sesiones vigentes con fechas, cierre individual remoto y cierre de las demás. Cambiar contraseña requiere la actual, mínimo 12 caracteres, invalida todas las sesiones de propietario y sus suscripciones Push; se inicia sesión de nuevo. Inicio de sesión y cambio de contraseña coordinados por bloqueo de fila de propietario. Las credenciales independientes de cámara no se revocan por estas acciones; revocar desde Cámaras si se sospecha acceso a la estación. No hay recuperación automática de contraseña ni pairing QR todavía. Sin almacenamiento de IP o agente de usuario.

Vinculación temporal (migración 008): desde login o preparación local, generar solicitud con nombre y capacidades, compartir código o enlace con propietario autenticado, revisar y autorizar; en computadora pulsar Completar vinculación y luego Activar modo cámara. Validez 5 minutos, uso único, secreto de reclamación aleatorio de 256 bits solo en memoria y hash en DB; el enlace contiene solo ID de solicitud. No concede sesión de propietario ni activa captura. Si se pierde respuesta tras consumo, revisar dispositivo registrado y deshabilitarlo si no se obtuvo credencial. Si la sesión aprobadora se revoca antes de reclamar, solicitud se cancela. Límites de solicitudes y limpieza. QR PNG generado localmente por qrcode@1.5.4 con lockfile reproducible. La cámara del teléfono abre un enlace de autorización sin secreto de reclamación. No se usa un servicio QR externo.

## Estación de escritorio Windows (primera versión)
Aplicación WinForms/.NET 10 + WebView2 con perfil independiente, inicio opcional por usuario, bandeja, recuperación del motor/navegación y solicitud de evitar suspensión únicamente cuando el modo cámara local está activo. Usa la URL existente de Render y el icono original; no altera seguridad ni guarda medios. Paquete portable x64 generado por CI; consulta [guía de Windows](desktop/windows/README.md). Pendientes validación física y firma/instalador. No funciona sin sesión Windows ni garantiza ejecución oculta sin limitaciones del motor.

Recuperación de cuenta (migración 009): desde Ajustes genera voluntariamente un código de emergencia aleatorio de 256 bits con la contraseña actual. Se muestra una sola vez y el servidor guarda solo HMAC separado por dominio; generar otro o cambiar contraseña invalida el anterior. Restablecer consume el código atómicamente, invalida todas las sesiones de propietario y conserva credenciales de cámaras. Sin correo, sin bypass de instalación ni recuperación si se pierden contraseña y código. Tras restablecer, genera y guarda otro código. No compartirlo en chats, logs ni repositorio.

Instalador de Windows: CI compila Inno Setup por usuario y produce `vigilancia-canela-installer-windows-x64` además del paquete portable. Instalación/actualización conservan perfil local y no habilitan inicio automáticamente. Desinstalación limpia entrada de inicio propia; conserva datos de usuario intencionalmente. Sin firma ni runtime WebView2 incluido. Ver guía de escritorio.

Auditoría interna inicial: ciclo de vida WebRTC, límites de colas, cierre de pistas, revalidación de autorización, leases y revisión de dependencias. Ver [AUDITORIA.md](docs/AUDITORIA.md). No equivale a auditoría externa completa.

Seguridad de dependencias: actualizaciones exactas y lockfile npm reproducible para express-rate-limit 8.7.5, ip-address transitivo y zod 4.6.7. CI bloquea hallazgos npm de producción altos/críticos; consulta docs/AUDITORIA.md. Validar CI completa antes de desplegar.

Pruebas de resistencia: CI corta con medios sintéticos y base local aislada; ensayo largo manual 1/4 h y local hasta 24 h. Ver [guía de resistencia](docs/RESISTENCIA.md). Reporta muestras de recursos y recuperación, no mediciones de hardware de producción.
