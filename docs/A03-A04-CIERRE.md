# A03 y A04 — Cierre de la auditoría 2026-12

## A03 — Service Worker / PWA offline

**Estado: NO APLICA. Verificado en producción.**

El audit reportó que `sw.js` dependía de `/hbg-offline-assets.json` y
que ese archivo no se generaba. La verificación demuestra lo contrario:

- `vite.config.ts:38-57` declara el plugin `hbg-offline-assets-manifest`
  que genera el JSON en cada build, con la lista de todos los chunks
  y assets (incluidos los lazy-loaded).
- `.github/workflows/hbg-universe-ci.yml:112-120` verifica que
  `dist/public/hbg-offline-assets.json` exista y no esté vacío.
- En producción, `GET https://universo-hbg-pwa-public.onrender.com/hbg-offline-assets.json`
  responde 200 con una lista válida de 13 assets.

Por tanto, la instalación del Service Worker no falla y la PWA puede
funcionar offline. No se modifica código.

## A04 — Automatizaciones y cron de TERMINADOR

**Estado: BLOQUEO INTENCIONAL DE SEGURIDAD. No es bug.**

TERMINADOR no es un módulo de usuario final. Es la herramienta de
administración del OWNER, que controla el ecosistema desde cualquier
dispositivo (móvil, ordenador, tableta) mediante HBG CORE y HBG AUTHORITY.

El scheduler de automatizaciones está **bloqueado de forma intencional**
hasta que HBG AUTHORITY tenga el aislamiento de procesos verificado.
Esto es coherente con la regla de diseño del proyecto:

> La inteligencia puede proponer y preparar acciones, pero no puede
> concederse permisos a sí misma. TERMINADOR no debe poder modificar
> código por iniciativa propia, aunque tenga capacidad para interpretar
> una solicitud o preparar un plan.

El propio audit reconoce este bloqueo como intencional en el fallo M11:

> "La ejecución de comandos de Code Tools está bloqueada de forma
> permanente hasta disponer de aislamiento de procesos verificado.
> Es un bloqueo de seguridad intencional, no una ejecución insegura."

**No hay que desbloquear A04 en esta entrega.** Se implementará en la
fase de HBG AUTHORITY, cuando exista el aislamiento requerido.

## Resumen

- M18: bug real, arreglado.
- A01: no existe, verificado.
- A02: bug real, arreglado.
- A03: no existe, verificado en producción.
- A04: bloqueo intencional de seguridad, se implementa en fase futura.
