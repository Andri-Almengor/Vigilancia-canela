# Checklist de validación pendiente
Las pruebas físicas integrales siguen pendientes. El propietario reportó video mediante datos móviles en una versión anterior; repetir en el SHA candidato. Marcar solo después de observar resultados. Ver [criterios de aceptación](ACEPTACION_V1.md).
 
- [ ] Crear propietario desde base vacía; repetir instalación rechazada.
- [ ] Acceder sin sesión a API y sockets: rechazado.
- [ ] Windows Edge/Chrome: activar cámara tras autorización local.
- [ ] Android Chrome: visualizar y escuchar video real en la misma Wi-Fi.
- [ ] Deshabilitar Wi-Fi del teléfono: conexión móvil; verificar tipo de ICE.
- [ ] Receptor principal: reproducir voz y detener al soltar/cancelar/ocultar.
- [ ] Dos cámaras: abrir ambas, escuchar una y hablar solo por principal.
- [ ] Cerrar monitor: cámara vuelve a espera y no envía medios.
- [ ] Desconectar Internet: los medios se cierran; volver a activar si procede.
- [ ] Deshabilitar cámara: cerrar sesiones existentes.
- [ ] Reiniciar Render: usuarios y dispositivos persisten.
- [ ] TURN obligatorio: video, audio y estadísticas; revisar cuotas.
- [ ] Pruebas 15 min, 30 min, 1 h, 4 h, 8 h: MB, batería, CPU, reconexiones, congelamientos, temperatura.
- [ ] Confirmar ausencia de archivos de medios y datos sensibles en logs.
- [ ] Verificar PWA en Android/Windows/iOS y permisos de autoplay.

- [ ] Cerrar sesión del propietario en otra pestaña: la estación independiente sigue disponible.
- [ ] La cámara sin sesión de propietario no puede listar otros dispositivos ni obtener ICE sin una transmisión autorizada.
- [ ] Revocar estación: no puede volver a conectar ni obtener ICE.

- [ ] Interrumpir Wi-Fi de una cámara o monitor durante 10 segundos: recuperar la transmisión si vuelve la presencia.
- [ ] Cerrar o minimizar durante la reconexión: cancelar intentos; no reactivar voz ni video en segundo plano.
- [ ] Perder el control del servidor: la cámara cierra los medios por vencimiento de autorización local.

- [ ] Instalar en Edge/Chrome Windows y Android, comprobar iconos y modo standalone.
- [ ] Activar mantener pantalla activa, ocultar aplicación y comprobar liberación.
- [ ] Verificar pantalla sin conexión y diagnóstico sin credenciales.

- [ ] Renovar autorización desde estación detenida, comprobar nueva fecha y reactivar. La credencial antigua debe ser rechazada.
- [ ] Pulsar voz desde teléfono, observar indicador de autorización en cámara y comprobar que sale por las bocinas. Soltar y comprobar silencio.
- [ ] Dos monitores intentando hablar: solo uno adquiere el canal; el otro no transmite.

- [ ] Preparar micrófono desde teléfono, probar bocinas y Habilitar audio desde estación activa. Mantener pulsado hasta Hablando, probar con video abierto, soltar para cortar. Confirmar que los estados corresponden al audio audible. Si falla, informar si se queda en Conectando voz, Verificando bocinas o Hablando.

- [ ] Zoom: + y − hasta 4×, arrastrar imagen ampliada, restablecer 1× y verificar pantalla completa. En móvil, comenzar con + y luego probar gesto de dos dedos. No crea otro stream.

- [ ] Recarga con red lenta: skeleton visible antes de datos, sin texto de iconos ni fotografías de ejemplo; error y reintento al vencer la solicitud.
- [ ] Verificar navegación escritorio lateral, móvil inferior, ajustes y actividad con skeletons independientes; video espera primer cuadro sin ocultar controles.

- [ ] Usuario reportó video desde datos móviles; verificar si indica Directa o TURN y comprobar audio bidireccional fuera de Wi-Fi. No habilitar TURN si la conexión directa satisface la necesidad.
- [ ] Con video activo desconectar Wi-Fi de la estación durante 2 minutos, reconectar y comprobar disponibilidad y recuperación visible sin micrófono remoto activo. Probar cancelación manual y cambio de pestaña. No reactivar después de revocar.
- [ ] Ejecutar prueba de 1 h, luego 4 h y 8 h; registrar congelamientos, reconexiones, MB, ruta de conexión y si estación permanece activa. Probar reinicio de Render, no confundir con reinicio de PC o navegador.

- [ ] Activar modo cámara con nueva versión, reiniciar Render, esperar recuperación sin tocar PC. Recargar la estación y confirmar que vuelve automáticamente. Detener manualmente y recargar: debe permanecer desactivada. Revocar credencial: debe quedar bloqueada, sin medios. Comprobar reinicios largos y audio tras recarga.

- [ ] Revisar teléfono 320–430 px: controles de video, zoom, voz, carrusel de cámaras, actividad, ajustes, safe areas y teclado. Revisar Android e iOS físicos y orientación horizontal.

- [ ] Tras instalar el service worker, recargar la estación durante una interrupción del servidor: debe aparecer Modo cámara guardado y regresar automáticamente al restablecerse. Probar Detener desde pantalla offline.

- [ ] Teléfono con datos móviles: abrir video, tocar Hablar dentro del reproductor, confirmar audio en PC; tocar Detener voz, verificar silencio. Probar también mantener pulsado, única cámara sin principal, varias con principal, cierre de app, 60 s, bocinas después de recarga y bloqueo de autoplay.

- [ ] Estación activa: seleccionar detección de movimiento/sonido y ajustar sensibilidad. Verificar eventos en Actividad y límite de un minuto, ausencia de archivos o transmisión de muestras, pausa de sonido durante voz, video simultáneo y liberación de pistas al detener. Tras desconexión o recarga debe permanecer desactivada hasta autorización local; la estación sí sigue en modo cámara. Validar sensibilidad con Canela y luz ambiental real.

- [ ] Marcar Restaurar detección automáticamente, activar, cortar conexión y verificar pausa de captura y recuperación autorizada. Recargar y probar offline. Detener detección y recargar: no debe reactivarse; detener modo cámara borra consentimiento. Comprobar rechazo de permisos, micrófono suspendido, cámara revocada y ausencia de eventos offline.

- [ ] Activar avisos internos en Ajustes, verificar movimiento/sonido/conexión, desactivar y verificar que no se muestran más. Revisar que no se emiten a estaciones ni sustituyen el historial. Web Push cerrado pendiente.

- [ ] Configurar claves VAPID en Render, permitir Web Push en Android y PWA instalada en iPhone; enviar prueba, cerrar monitor y generar movimiento. Verificar preferencias, aviso genérico, apertura de app, baja y caducidad de sesión; probar servidor deshabilitado. No prometer aviso mientras Render no responde.

- [ ] En Ajustes > Estadísticas de consumo probar períodos, filtros por cámara, días vacíos y gráfico móvil; comparar con MB del monitor tras detener video. Verificar sincronizaciones duplicadas, cruce de medianoche/mes y valores directos, TURN y sin identificar. No activar TURN solo para generar tráfico sin revisar presupuesto.

- [ ] Desde dos navegadores, revisar sesiones, cerrar una remota, verificar corte de video/voz y que estación siga disponible. Cerrar otras sesiones y cambiar contraseña: contraseña anterior no funciona, todas las sesiones de propietario quedan cerradas, cámara autorizada sigue disponible, volver a configurar Push. No realizar en producción sin conocer la nueva contraseña.

- [ ] Desde navegador sin sesión, generar vinculación, abrir enlace en teléfono autenticado (o introducir código), revisar nombre/capacidades, autorizar, completar en PC y activar localmente. Probar rechazo, cancelación, vencimiento, código sin secreto, repetición y cierre de sesión aprobadora. Confirmar que no se capturan medios automáticamente.

- [ ] Escanear el QR real desde Android/iPhone, revisar el enlace en navegador autenticado, autorizar, completar en PC, comprobar que no inicia captura sin Activar modo cámara. Probar también enlace manual si el escáner no funciona.

- [ ] Windows real: abrir paquete portable, vincular perfil independiente y probar video, audio en ambos sentidos, detección, permisos; minimizar a bandeja y comprobar transmisión/reconexión. Reiniciar Render y Windows (iniciar sesión), confirmar recuperación; detener modo cámara y verificar que no se reactiva y libera solicitud de energía. Probar cierre manual, pérdida de Internet, revocación, desmarcar inicio automático y ausencia de runtime. Revisar consumo y comportamiento de captura oculta; mantener ventana visible si WebView2 limita temporizadores. CI solo verifica compilación y políticas puras, no hardware.

- [ ] En entorno de prueba, generar código de emergencia con contraseña actual, rotarlo, verificar que el anterior falla, restablecer una sola vez y comprobar invalidación de sesiones sin detener cámaras. Guardar el código fuera del sitio. No probar con la cuenta de producción sin conservar la nueva contraseña.

- [ ] Instalar en Windows con usuario normal, verificar acceso Inicio/escritorio opcional, activar estación y cerrar antes de actualizar. Confirmar perfil y consentimiento conservados, inicio automático opcional, desinstalación sin borrar perfil y baja remota al revocar. Verificar aviso de archivo sin firma y requisitos WebView2.

- [ ] Auditoría de recursos: abrir/cerrar repetidamente video y voz, cambiar de sección, desconectar durante preparación ICE o permisos; comprobar liberación de pistas y que no se reactiven mensajes de voz obsoletos. Medir memoria y CPU en sesiones prolongadas con dispositivo físico.

- [ ] Confirmar que una sesión revocada no puede registrar/renovar/deshabilitar cámaras ni cerrar sesiones ajenas. Windows: activar prevención de suspensión, detener cámara y comprobar liberación; ante fallo prolongado del motor, verificar que no se conserva indefinidamente una solicitud de energía obsoleta. Revisar informes npm/NuGet y versión real del runtime WebView2.

- [ ] Ejecutar ensayo de resistencia aislado según RESISTENCIA.md (1/4/8/24 h). Revisar reporte y tendencia de recursos. En Windows físico medir CPU/RAM de aplicación y WebView2, cámara y voz en redes diferentes, pantalla apagada/bandeja, reinicio Render y reconexión; no equiparar resultados sintéticos a hardware real.
