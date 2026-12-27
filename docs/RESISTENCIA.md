# Pruebas de resistencia

El ensayo automatizado usa Chromium y medios sintéticos; inicia su propio servidor local y exige PostgreSQL local vacío con nombre canela_soak (o canela_soak_sufijo). Nunca apunta a Render ni Neon, ni usa Cloudflare TURN o Push. No graba video/audio, capturas ni trazas. CI ejecuta una prueba corta de 90 segundos por actualización.

## Ejecutar
Node 22, PostgreSQL local, Chromium de Playwright. Crea una base de prueba nueva y vacía, no reutilices producción. Desde PowerShell:
```powershell
npm ci
npm run build
npx playwright install chromium
$env:SOAK_DATABASE_URL = 'postgres://USUARIO:CLAVE@127.0.0.1:5432/canela_soak'
$env:SOAK_SECONDS = '3600'
npm run test:soak
```
Duración admitida 60–86400 s. Para 4, 8 y 24 horas usa 14400, 28800, 86400 respectivamente. El workflow manual ofrece 1 y 4 horas (límite de runner hospedado y posible consumo de minutos de Actions; no se ejecuta automáticamente). Puede requerir que el workflow exista en la rama por defecto. Los ensayos 8/24 h deben ejecutarse en equipo propio con base aislada; no se han realizado aún.

## Criterios
- El video debe decodificar cuadros nuevos y la voz debe obtener autorización mientras hay video.
- Una desconexión WebSocket inducida debe recuperar video y detección autorizada.
- Al cerrar cada transmisión deben quedar cero peers y cero pistas de monitor; solo la pista local de detección en cámara hasta desactivarla.
- Al detener detección deben liberarse las pistas; detener modo cámara debe borrar preferencia local.
- El informe JSON recoge muestras de heap JS y tiempo de tareas del renderer por CDP, memoria RSS y ticks CPU de Node en Linux, contadores de peers/pistas, ciclos y recuperaciones. No mide CPU porcentual ni RAM total de Chromium/Windows. Las muestras son diagnósticas, no certificación de fugas ni umbrales de rendimiento absolutos; comparar tendencia, picos y estado idle entre ciclos. No incluye nombres reales, contraseñas o medios.

Resultados en soak-results/**/soak-report.json o artefacto soak-smoke-report/soak-long-report. La prueba corta no equivale a 1–24 h ni a conexión celular real. En Windows real seguir checklist manual, medir Task Manager (procesos de app y WebView2) y probar pantalla apagada, bandeja, reinicios y audio físico. No suspender ni cerrar sesión durante vigilancia; recuperación no garantizada si Windows se apaga.

## Resultado de referencia
CI 47874634071, commit ed5dd09: ensayo corto aprobado, 90 s, 3 ciclos, 1 recuperación, 3 verificaciones de voz, 25 muestras. Pruebas de 1–24 h pendientes; no confundir la prueba corta con estabilidad de todo el día.
