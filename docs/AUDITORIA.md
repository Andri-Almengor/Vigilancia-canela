# Auditoría interna — primera ronda

Revisión del ciclo de vida WebRTC y autorizaciones, no una certificación externa.

| Hallazgo | Acción |
|---|---|
| Cola temprana creaba un temporizador por señal | Buzón limitado a 30 sesiones y 64 señales por sesión, un temporizador por sesión. |
| Mensajes emitidos estando desconectado podían entrar en la cola de Socket.IO | Rechazo local si no hay conexión; comprobación de identidad de conexión en Peer y al resolver ICE/captura. |
| Señales/candidatos pendientes sin límite dentro de Peer | Límite de 64, cierre y liberación explícita de pistas, manejadores y elementos multimedia. |
| Autorización podía cambiar durante consultas de creación de stream | Revalidar estación y sesión del propietario antes de reservar; máximo global de 64 streams. |
| Lease vencido podía renovarse antes del próximo barrido | Rechazo de operaciones al superar su vencimiento. |
| Eventos de detección podían pasar una comprobación anterior a revocación | Comprobar credencial vigente en la propia consulta de inserción. |
| Barridos de autorización superpuestos con DB lenta | Exclusión de barridos concurrentes. |

Pruebas añadidas de colas, cierre, señales ajenas y operaciones después de cerrar. Job de auditoría npm de dependencias de producción genera informe revisable; aún no implica ausencia de vulnerabilidades, ni bloquea por severidad hasta revisar hallazgos. No actualiza dependencias automáticamente.

Pendiente: revisar informe npm y paquetes .NET, autorización de endpoints REST concurrentes, pruebas físicas y prolongadas, perfiles y uso de memoria de Chromium/WebView2, revisión independiente. No realizar pruebas agresivas en producción. Los límites no son defensa completa contra DoS distribuido. No se modifica producción ni se generan secretos.

## Corrección de dependencias
La CI 47871949001 encontró tres entradas de severidad alta (express-rate-limit, ip-address transitivo y zod). La resolución exacta de npm en CI 47872398210 actualizó express-rate-limit a 8.7.5 y zod a 4.6.7, con ip-address actualizado transitivamente, sin eliminar paquetes. La auditoría del lockfile candidato reportó 0 vulnerabilidades. Se incorpora el lockfile, tests de compatibilidad de Zod 4 (UUID, rechazo de campos adicionales, tipos, límites y valores por defecto) y una puerta de CI que falla si el informe de producción contiene hallazgos altos/críticos o no puede obtenerse. Pendiente confirmar CI completa sobre manifiesto final; un informe limpio no garantiza ausencia de fallos desconocidos. Auditoría .NET, REST y pruebas físicas pendientes.

## Auditoría complementaria REST y Windows
CI 47872592470 completa aprobada tras actualizar dependencias. Se añade ownerMutation: revalida sesión vigente dentro de la transacción y bloquea primero propietario, luego sesión, coordinado con cambio/restablecimiento de contraseña. Aplicado a registrar cámara, renovar credencial, selección de receptor, deshabilitar cámara (credencial y dispositivo atómicos), cierre remoto individual y de otras sesiones. Se revalida la sesión al registrar Push. Pruebas unitarias de orden, rechazo y rollback; integración de solicitudes revocadas. No es una revisión exhaustiva de toda concurrencia REST. Windows: libera la solicitud de energía si el estado del modo cámara no puede confirmarse durante 60 segundos; no cambia el consentimiento guardado. Auditoría de NuGet directa/transitiva y bloqueo de advertencias altas/críticas. La revisión no cubre el runtime WebView2 instalado en el equipo, ni sustituye sus actualizaciones de Windows. CI nueva pendiente. Sin cambios de infraestructura.

CI 47873221381 aprobó la auditoría complementaria REST y Windows, con NuGet findings: 0. Se añade ensayo reproducible de resistencia local y CI de 90 s con métricas de renderer/Node y verificación de liberación de pistas y recuperación. Duraciones 1/4 h bajo demanda y 8/24 h local; no se han ejecutado todavía. Ver RESISTENCIA.md.

CI 47874634071 aprobó las comprobaciones completas y resistencia corta (90 s, 3 ciclos, 1 recuperación, 3 verificaciones de voz, 25 muestras). Se consolida documentación y puerta de publicación en ACEPTACION_V1.md. Pendientes las pruebas largas y físicas y autorización de publicación.
