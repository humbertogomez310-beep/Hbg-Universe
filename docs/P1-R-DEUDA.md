# P1-R — Deuda técnica documentada

Fecha de consolidación: 2026-12-15  
Rama de referencia: `core/p1r-block-05`  
Estado del Bloque 5: cerrado y aprobado por OWNER.

## Cerrado en bloque 5

- B2 caché entre pestañas: ✅ implementado en `artifacts/universo-hbg/src/core/learning.ts`. Suscripción filtrada por `SHARED_LEARNING_KEY`, idempotente, protegida frente a escrituras internas y limpiada por `_resetForTests()`. Ocho tests de sincronización cubren los comportamientos.
- Causa raíz 329 vs 322: ✅ documentada. El import sin extensión `.ts` impedía cargar `universo.aiLocal.test.mjs`; Node contabilizó 11 pruebas no ejecutadas como un fallo de carga. Cálculo del CI #1736: `329 + 3 - 11 + 1 = 322`. Tras corregirlo y sumar los 8 tests B2, CI #1743 reportó 340 tests aprobados.
- Import explícito de `../core/learning.ts`: ✅ corregido.
- CI #1743: ✅ tests, typecheck, build de producción y build PWA verdes.

## TODOs pendientes (con archivo:línea, prioridad, decisión)

| # | Deuda | Origen | Archivo:línea | Prioridad | Decisión |
|---|---|---|---|---|---|
| 1 | Test de integración que monte `UniversoModule` y verifique que `sendMessage` pasa los argumentos correctos a `resolveChatResponse` (`localStatus`, `remoteAvailable`, `preferRemote`). | Bloque 3 | `artifacts/universo-hbg/src/modules/universo.aiLocal.test.mjs:1-3` | Alta | Sprint post P1-R; requiere React Testing Library y jsdom. |
| 2 | Persistir `preferRemoteForSession` para que la elección sobreviva una recarga, si el comportamiento sigue siendo deseado. | Bloque 3 | `artifacts/universo-hbg/src/modules/universo.tsx:62-64` | Media | Resolver junto con Settings; no persistir hasta definir UX y alcance de la preferencia. |
| 3 | Permitir reabrir la instalación de IA local desde Settings y reiniciar `core.aiLocal.remindLaterUntil`. | Bloque 3 | `artifacts/universo-hbg/src/modules/universo.tsx:188-194` | Media | Implementar junto con Settings. |
| 4 | Evitar identificar el mensaje de bienvenida comparando su texto; considerar `isWelcome` en `ChatMessage` y compatibilidad/migración de historiales. | Bloque 4 | `artifacts/universo-hbg/src/modules/universoAI.ts:13-14` | Media | P2, cuando se vuelva a tocar el modelo de mensajes; diseñar compatibilidad retroactiva antes de migrar. |
| 5 | Test de que el botón de limpiar historial permanece deshabilitado durante `processing`. | Bloque 4 | `artifacts/universo-hbg/src/modules/universo.tsx:391-392` | Baja | Sprint de infraestructura de testing con montaje React. |
| 6 | Test de integración real de `VoiceCommandBar` con React Testing Library y jsdom. | Bloque 5 | `artifacts/universo-hbg/src/voice/VoiceCommandBar.tsx:13-15` | Alta | Sprint post P1-R, una vez disponible la infraestructura de testing. |
| 7 | Recuperación/persistencia del turno de chat si la aplicación se cierra durante la generación; actualmente el turno en curso no se persiste. | Bloque 5 | `artifacts/universo-hbg/src/modules/universo.tsx:258-259` | Media | Mantener como tradeoff de Variante C durante P1-R; evaluar una solución durable en una fase posterior, sin introducir escrituras parciales ahora. |
| 8 | Defensa en profundidad: limpiar `rafRef.current = null` también en el early return cuando `pendingTokensRef` está vacío. No es alcanzable con el flujo actual; protege ante futuras manipulaciones de refs. | Bloque 7 | `artifacts/universo-hbg/src/modules/universo.tsx:95` | Baja | Sprint post P1-R. |

## Criterio de seguimiento

- Esta lista registra deuda conocida; no autoriza ampliar bloques ni modificar código.
- Cada TODO se cierra únicamente con implementación, pruebas y verificación correspondientes.
- Los TODOs de integración React dependen de incorporar y validar la infraestructura de testing.
- Revisar y actualizar este documento al cerrar cada bloque P1-R que agregue, resuelva o reclasifique deuda.

## Conteo de tests — nota de reconciliación

CI #1752 (bloque 6): 40 API server + 340 Universo HBG + 23 adicionales = 403 tests aprobados.

El conteo histórico de "33 tests API" era una estimación inicial, no un conteo verificado. 40 es el número real actual ejecutado en CI.
