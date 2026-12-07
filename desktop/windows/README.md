# Vigilancia Canela para Windows — primera versión de escritorio

Aplicación WinForms (.NET 10) que integra Microsoft Edge WebView2, usa la misma aplicación HTTPS desplegada en Render y conserva un perfil local independiente del navegador habitual. No es un servicio de Windows, no captura antes de la autorización local y no necesita cambios de Neon, TURN o VAPID.

## Instalar y configurar
1. Descarga el artefacto `vigilancia-canela-windows-x64` de una ejecución exitosa de GitHub Actions. Extrae **todo** el ZIP en una carpeta permanente de tu usuario (por ejemplo `%LOCALAPPDATA%\VigilanciaCanela\Aplicacion`). No ejecutes directamente desde el ZIP.
2. Requiere Windows x64 compatible con .NET 10 y Microsoft Edge WebView2 Runtime Evergreen. Si falta, instálalo desde https://developer.microsoft.com/microsoft-edge/webview2/. El paquete incluye .NET, no el runtime WebView2.
3. Abre `VigilanciaCanela.exe`. En esta primera versión solo se permite el origen HTTPS https://vigilancia-canela.onrender.com/. Vincula por QR desde el teléfono o inicia sesión y registra esta computadora. El perfil WebView2 es distinto del navegador: no se transfieren sus cookies ni preferencias.
4. Prueba cámara, micrófono y bocinas, concede permisos si corresponde y activa modo cámara. Si registras una nueva estación, deshabilita la anterior cuando ya no la uses; revisa cuál es el receptor principal de voz. No ejecutes simultáneamente dos estaciones para la misma cámara física.
5. En Opciones de Windows habilita voluntariamente **Iniciar al entrar en Windows** y **Evitar suspensión mientras el modo cámara esté activo**. El inicio se registra solo para tu usuario (HKCU Run), no requiere administrador y abre una ventana visible al iniciar sesión. La suspensión se solicita al sistema solo mientras se identifica el modo cámara local; se libera al detenerlo o salir. No impide suspensión manual, políticas del sistema o cierre de sesión.
6. Minimizar a bandeja mantiene la aplicación abierta y visible mediante un icono. Vuelve haciendo doble clic. Antes de salir debes confirmar. Cerrar la aplicación detiene la captura pero conserva la preferencia web para la próxima apertura. Para desactivar permanentemente, pulsa Detener modo cámara antes de salir y desmarca inicio automático.

## Compilar
En Windows con Node 22 y SDK .NET 10:
```powershell
node scripts/icons.js
dotnet publish desktop/windows/Canela.Desktop.csproj -c Release -r win-x64 --self-contained true -o desktop/windows/publish
```
La CI compila y ejecuta una prueba de políticas locales; no sustituye probar WebView2, dispositivos físicos, inicio de sesión de Windows, bandeja, suspensión ni audio. El runtime puede limitar temporizadores, reproducción o captura si la ventana está oculta. Si ocurre, mantenla visible. La credencial de estación sigue venciendo a los 30 días. No se elimina esa protección ni se fuerzan permisos. No hay recuperación si Windows está apagado, sin sesión de usuario o sin Internet. Render puede suspenderse. El paquete tiene instalador, pero aún no está firmado ni tiene actualizador automático; usa únicamente artefactos del repositorio que controlas.

## Desinstalar
Desmarca inicio automático, detén modo cámara y cierra la aplicación. Elimina la carpeta de binarios. Para borrar cookies y configuración local, elimina `%LOCALAPPDATA%\VigilanciaCanela\WebView2` con la aplicación cerrada y revoca la cámara en el monitor. El registro HKCU Software\VigilanciaCanela\Desktop contiene solo preferencias de energía; puedes eliminar esa clave si lo deseas.

## Instalador tradicional
El artefacto `vigilancia-canela-installer-windows-x64` contiene `VigilanciaCanela-Setup-x64.exe`, compilado con Inno Setup 6. Instala sin administrador en la carpeta local del usuario, crea acceso en Inicio y ofrece acceso de escritorio opcional. Cierra primero la estación (se interrumpirá la vigilancia durante la actualización); el instalador no fuerza el cierre ni inicia captura. Conserva el perfil WebView2 separado y no activa el inicio automático. Al desinstalar, retira la entrada de inicio si apunta exactamente a la instalación y conserva perfil y preferencias; para una baja definitiva detén modo cámara y revoca la estación desde el propietario. El instalador no incluye WebView2 Runtime y todavía no está firmado. Windows puede advertir sobre un ejecutable sin firma. Solo usa el artefacto de una CI exitosa del repositorio controlado. CI prueba instalación, reinstalación, ejecución de --self-test y desinstalación; no prueba hardware.

Última referencia validada: CI 47874634071. Descargar instalador y archivo SHA-256 del mismo artefacto cuando esté disponible. Comparar con `Get-FileHash .\VigilanciaCanela-Setup-x64.exe -Algorithm SHA256`; la coincidencia verifica integridad respecto al artefacto, no una firma digital. La prueba de hardware sigue pendiente.
