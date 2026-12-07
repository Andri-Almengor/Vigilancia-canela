# Integración directa de Stitch

El ZIP contiene 18 pantallas HTML y DESIGN.md. Se mantienen los originales intactos en design/stitch-original, verificando su hash durante la compilación. CSS, fuentes e iconos locales, sin CDN ni scripts de demostración.

Primera integración: login, configuración inicial y estación activa, en escritorio y móvil, utilizando nodos y callbacks reales. Se sustituye la foto de ejemplo remota por el logotipo local para evitar un video ficticio. El resto de vistas permanece funcional con su interfaz previa. Pendiente integrar directamente En vivo, Multicámara/calidad, Mis cámaras, Actividad, Ajustes y Estados especiales, y verificar visualmente las 18 variantes.

Segunda integración: Mis cámaras, Actividad y Ajustes de escritorio/móvil. Se reutilizan directamente las tarjetas y filtros HTML de Stitch en dispositivos y actividad. Ajustes usa los cuatro contenedores originales con los controles de producción existentes (las filas individuales aún no son equivalentes píxel a píxel). La navegación común todavía es la anterior. Los estados de muestra se eliminan; el estado vacío de dispositivos reutiliza el fragmento original correspondiente. CI pendiente.
