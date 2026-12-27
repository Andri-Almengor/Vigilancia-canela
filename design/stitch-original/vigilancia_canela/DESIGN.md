---
name: Vigilancia Canela
colors:
  surface: '#0f1419'
  surface-dim: '#0f1419'
  surface-bright: '#353a3f'
  surface-container-lowest: '#0a0f14'
  surface-container-low: '#171c21'
  surface-container: '#1b2025'
  surface-container-high: '#252a30'
  surface-container-highest: '#30353b'
  on-surface: '#dee3ea'
  on-surface-variant: '#bdcac0'
  inverse-surface: '#dee3ea'
  inverse-on-surface: '#2c3136'
  outline: '#87948b'
  outline-variant: '#3e4942'
  surface-tint: '#72daab'
  primary: '#9dffd0'
  on-primary: '#003825'
  primary-container: '#7be3b3'
  on-primary-container: '#006545'
  inverse-primary: '#006c4a'
  secondary: '#afcdc0'
  on-secondary: '#1a352d'
  secondary-container: '#334e45'
  on-secondary-container: '#a1bfb3'
  tertiary: '#ffe7d5'
  on-tertiary: '#4b2801'
  tertiary-container: '#ffc38e'
  on-tertiary-container: '#7a4e24'
  error: '#F87171'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#8ff7c6'
  primary-fixed-dim: '#72daab'
  on-primary-fixed: '#002114'
  on-primary-fixed-variant: '#005237'
  secondary-fixed: '#cbe9dc'
  secondary-fixed-dim: '#afcdc0'
  on-secondary-fixed: '#042018'
  on-secondary-fixed-variant: '#314c43'
  tertiary-fixed: '#ffdcc0'
  tertiary-fixed-dim: '#f6bb86'
  on-tertiary-fixed: '#2d1600'
  on-tertiary-fixed-variant: '#663d14'
  background: '#0f1419'
  on-background: '#dee3ea'
  surface-variant: '#30353b'
  surface-secondary: '#121A21'
  surface-elevated: '#1A252D'
  text-primary: '#F4F6F8'
  text-secondary: '#94A3B8'
  border-subtle: '#29363F'
  warning: '#F4BE65'
  logo-surface: '#171D24'
typography:
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 36px
    fontWeight: '600'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.01em
  title-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.01em
  title-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 22px
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.01em
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 14px
    letterSpacing: 0.02em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  margin: 1.5rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Marca y Estilo

Este sistema de diseño define una experiencia de monitoreo privado de mascotas en tiempo real que combina calidez doméstica con precisión tecnológica. Está dirigido a cuidadores que buscan tranquilidad y cercanía con sus mascotas desde cualquier lugar, evocando calma, confianza y control inmediato sin fricción visual.

La estética adopta un **minimalismo tecnológico y cálido**, inspirado en la claridad espacial de Apple Home, la accesibilidad de Google Home y Nest, y la precisión estructural de Linear. Se priorizan las superficies oscuras integradas que reducen la fatiga visual en entornos de poca luz, evitando el exceso de contenedores anidados, los efectos de neón intensos y la sobrecarga decorativa. El logotipo original de Vigilancia Canela —con su marco redondeado en verde menta y la huella centrada sobre un círculo verde profundo— se conserva intacto como ancla visual de la identidad.

## Colores

La paleta cromática parte de un modo oscuro profundo (`#0B1015`) que cede el protagonismo al flujo de video en vivo. La jerarquía de superficies se construye mediante tonos pizarra progresivos (`#121A21` para tarjetas y paneles secundarios; `#1A252D` para elementos elevados y controles activos), delimitados por bordes sutiles (`#29363F`).

El **verde menta (`#7BE3B3`)** actúa como acento principal para acciones primarias, estados activos y focos de atención, acompañado del **verde profundo (`#203B32`)** para fondos de insignias, estados de confirmación y contenedores de acento suave. El texto principal (`#F4F6F8`) garantiza legibilidad óptima, mientras que el texto secundario (`#94A3B8`) organiza metadatos, marcas de tiempo y etiquetas. Los estados semánticos se reservan estrictamente para advertencias (`#F4BE65`, como batería baja o conexión inestable) y errores o alertas críticas (`#F87171`, como cámara desconectada o indicador de grabación en vivo).

## Tipografía

La jerarquía tipográfica combina **Plus Jakarta Sans** para encabezados y títulos de sección —aportando un carácter geométrico, amable y contemporáneo— con **Inter** para el cuerpo de texto, controles y etiquetas de interfaz.

Para datos en tiempo real como relojes, marcas de tiempo de eventos, tasas de bits (`kbps`), temperatura y contadores de cámaras activas, se debe aplicar `font-variant-numeric: tabular-nums` en Inter para evitar saltos visuales durante las actualizaciones en vivo. En pantallas móviles (`< 640px`), los encabezados principales escalan mediante `headline-lg-mobile` para mantener la legibilidad sin desbordamientos.

## Distribución y Espaciado

El sistema utiliza una **cuadrícula fluida** que se adapta a las proporciones de video (16:9) y a la densidad de información de cada dispositivo:
- **Móvil (`< 640px`)**: 4 columnas con márgenes exteriores de `1rem` (`16px`) y medianiles (`gutter`) de `0.75rem` (`12px`). La navegación principal se fija en la parte inferior para facilitar el uso con una sola mano.
- **Tableta (`640px – 1024px`)**: 8 columnas con márgenes de `1.5rem` (`24px`) y medianiles de `1rem` (`16px`), permitiendo visualizar la cámara principal junto a la lista de actividad reciente.
- **Escritorio (`> 1024px`)**: 12 columnas con márgenes de `1.5rem` (`24px`) y medianiles de `1rem` (`16px`), integrando una barra lateral compacta y un lienzo principal organizado en bloques asimétricos.

El ritmo de espaciado interno sigue una escala base de `4px` (`0.25rem`), manteniendo aire generoso entre grupos de controles (`space-lg`) y compactando elementos relacionados dentro de tarjetas (`space-sm` y `space-md`) para evitar el anidamiento excesivo de contenedores.

## Elevación y Profundidad

La profundidad se comunica principalmente mediante **capas tonales** y **contornos de bajo contraste**, prescindiendo de sombras paralelas pesadas o brillos de neón:
- **Capas tonales**: El fondo base (`#0B1015`) sostiene superficies secundarias (`#121A21`) y elementos elevados (`#1A252D`), creando una separación clara pero sutil.
- **Bordes sutiles**: Se utilizan líneas de `1px` en `#29363F` para definir límites entre paneles y tarjetas sin fragmentar visualmente la interfaz.
- **Transparencia moderada en video**: Los controles flotantes sobre el reproductor de video en vivo (zoom, audio bidireccional, captura, selector de cámara e insignia `Live`) emplean **glassmorphism moderado** (`rgba(11, 16, 21, 0.65)` con `backdrop-filter: blur(12px)` y borde sutil al `15%` de opacidad) para garantizar legibilidad sobre cualquier escena sin ocultar a la mascota.
- **Degradados**: Se permiten únicamente degradados lineales muy sutiles en la parte inferior o superior de las miniaturas de video para asegurar el contraste del texto superpuesto.

## Formas

El lenguaje de formas es **redondeado y orgánico** (`roundedness: 2`), en sintonía con la geometría del logotipo original de Vigilancia Canela:
- **Base (`0.5rem` / `8px`)**: Botones estándar, campos de entrada, interruptores y casillas de verificación.
- **Grande (`1rem` / `16px`)**: Tarjetas de cámaras, paneles de actividad y contenedores de video.
- **Extra grande (`1.5rem` / `24px`)**: Modales, hojas inferiores (*bottom sheets*) en móvil y contenedores principales de reproductor.
- **Píldora (`9999px`)**: Chips de filtro por mascota o habitación, insignias de estado (`Live`, `HD`) y botones de acción flotantes circulares sobre el video.

## Componentes

Todos los componentes utilizan **iconografía lineal minimalista** con un grosor de trazo uniforme (`1.5px` o `2px`) y bordes redondeados:

- **Botones**:
  - *Primario*: Fondo `#7BE3B3` con texto `#0B1015` en peso semibold (`Inter`), reservado para acciones clave como «Añadir cámara» o «Hablar».
  - *Secundario / Contorno*: Fondo `#1A252D` con borde `#29363F` y texto `#F4F6F8`.
  - *Flotante de video*: Circular (`40px` × `40px`), fondo translúcido con desenfoque de fondo y trazo de icono en `#F4F6F8`.
- **Chips e Insignias**: Formato píldora. Los filtros activos (ej. selección de habitación o mascota) usan fondo `#203B32`, borde `#7BE3B3` y texto `#7BE3B3`. La insignia `Live` combina un punto indicador en `#F87171` con texto tabular.
- **Tarjetas de Cámara**: Superficie `#121A21` con borde `#29363F` y radio de `1rem`. Integran la vista previa 16:9 sin bordes internos adicionales, mostrando el nombre de la zona, estado de conexión y acceso directo al audio en una sola línea limpia.
- **Listas de Actividad**: Filas limpias separadas por divisores sutiles (`#29363F` al 50% de opacidad), con miniatura redondeada (`0.5rem`), icono lineal del tipo de evento (movimiento, ladrido, mascota detectada) y marca de tiempo tabular a la derecha.
- **Campos de Entrada**: Altura mínima de `44px`, fondo `#121A21`, borde `#29363F` (cambia a `#7BE3B3` en estado `:focus`) y texto de marcador de posición en `#94A3B8`.
- **Casillas y Botones de Radio**: Contorno `#29363F` en reposo; al seleccionarse, rellenan con `#7BE3B3` e icono de verificación en `#0B1015`.