# Plan de cierre y candidato de publicación — 15 de diciembre de 2026

**OWNER deadline:** 2026-12-15  
**Control rector:** HBG-CONTROL-001  
**Repositorio:** humbertogomez310-beep/Hbg-Universe  
**Rama de integración:** integration/universe-hbg-mainline-2026-12-10

## Objetivo

Llegar al 15 de diciembre de 2026 con un candidato de publicación masiva verificable de Universo HBG. «Listo para publicación» significa que el producto supera los gates técnicos, funcionales, visuales, de seguridad y de plataforma, y que existe un procedimiento de despliegue/rollback documentado. No significa que se publique automáticamente: producción, tiendas, dominio, servicios externos o comunicación masiva requieren autorización expresa del OWNER.

## Prioridad absoluta: cerrar, no ampliar alcance

Durante este sprint quedan congeladas las nuevas funciones que no sean necesarias para los criterios de aceptación ya aprobados en HBG-CONTROL-001. No añadir módulos, servicios pagados, dependencias comerciales ni infraestructura con coste. No reconstruir componentes. Preservar datos, permisos y arquitectura existentes.

## Secuencia de cierre

### 11 de diciembre — Integración y seguridad HBG-05 (trabajo interno)
- Verificar el HEAD real de integración y no repetir pruebas ya aprobadas.
- Revisar PR #140: mapas de resultados sin prototipo y límites Authority del Mediador. CI y Android APK del HEAD de PR #140 están registrados como SUCCESS; mantenerlo sin fusionar hasta resolver la condición de mergeability y la decisión de integración.
- Completar implementación, inspección de código, pruebas unitarias y CI interno de la matriz Authority → Mediator → HBG Core → acciones/módulos. Distinguir endpoint remoto de Mediator de HBG Core local; no afirmar que son un puente integrado si no existe una prueba real que lo demuestre.
- Preparar guion de aceptación para que el OWNER ejecute y marque los recorridos completos el 14 de diciembre. No consumir ese día en desarrollo planificado.
- Antes del día 14, usar CI como control continuo de cambios, no como sustituto de las pruebas integrales del OWNER.

### 12 de diciembre — VIBRA PRO (implementación)
- Revisar PR #105 (Player normal independiente de Auto DJ) y su base: hoy apunta a `replit-agent`, no a la rama de integración; no fusionar directamente.
- Revisar PR #135 (contrato EQ 10 bandas): requiere reconciliar su base SHA con la integración actual y validar el diff antes de incorporarlo.
- Implementar/corregir la separación Player normal / Party Mode-Auto DJ con handoff explícito, biblioteca compartida y sin doble reproducción.
- Completar el contrato de ecualizador 10 bandas, Focus, Relax, perfil y conexión HBG; preparar datos y guion para aceptación OWNER del día 14.
- No pedir al OWNER que ejecute pruebas integrales antes del día 14.

### 13 de diciembre — Experiencia UNIVERSO HBG y preparación de aceptación
- Ajustar el escritorio existente a las referencias visuales aprobadas, sin reemplazarlas por imágenes genéricas ni reconstruir la aplicación.
- Confirmar marca HBG, firma abstracta H-B-G no legible, ausencia de TERMINADOR en navegación pública y reserva de TERMINADOR al OWNER.
- Completar conexiones y estados de navegación/datos para INSTINTO, VIBRA, UNIVERSO MUSICAL, HBG CORE, Perfil HBG, ADN Digital, Logros, Laboratorio HBG, Comunidad y Novedades.
- Preparar versión candidata y checklist de pruebas con pasos reproducibles, resultado esperado y espacio de resultado observado.

### 14 de diciembre — Jornada completa de pruebas integrales con el OWNER
- Este día queda reservado para que el OWNER pruebe el Universo completo: escritorio, navegación, cada módulo, acciones, integraciones, VIBRA, audio, Auto DJ/Mood Engines, web/PWA y Android.
- El OWNER reportará cada caso como APROBADO (✓) o FALLIDO (✗), describiendo qué ocurrió. No se le pedirá ejecutar pruebas técnicas internas ni interpretar logs.
- Registrar cada fallo con ID, módulo, pasos, resultado esperado/observado, severidad y evidencia; corregirlo inmediatamente, crear una nueva compilación y repetir el caso afectado y sus regresiones.
- CI, typecheck, tests unitarios, builds, análisis de seguridad y preparación de artefactos se realizan durante los días 11–13 y se mantienen como controles internos cada vez que cambie el código.
- Cerrar la jornada con una matriz de aceptación completa y lista de bloqueantes P0/P1. El 14 no se reserva para desarrollo planificado: es para pruebas del OWNER y correcciones reactivas.

### 15 de diciembre — Cierre y versión lista para publicación
- Resolver los fallos que queden de la jornada de aceptación y repetir las pruebas afectadas.
- Congelar el commit candidato final y ejecutar/confirmar CI, typecheck, build, PWA y APK sobre ese SHA exacto.
- Confirmar cero bloqueantes P0/P1 de seguridad, integridad de datos, autenticación, reproducción, navegación e instalación.
- Entregar artefactos, hashes, checklist firmado por resultados, limitaciones conocidas, instrucciones de despliegue y rollback.
- La aplicación debe quedar técnicamente lista para publicación masiva. La publicación efectiva sigue requiriendo autorización expresa del OWNER.

## Gates de publicación (todos obligatorios)

1. **Seguridad:** Authority y guards probados; ninguna escalada; Terminador privado del OWNER.
2. **Integración:** flujos reales Mediator/Core/Registry/módulos demostrados; mocks identificados y no contados como E2E.
3. **Producto:** pantallas aprobadas y acciones conectadas a datos/servicios reales.
4. **VIBRA:** Player y Auto DJ separados; Party Mode integrado con Mood Engines; EQ 10 bandas; prueba física de audio.
5. **Plataformas:** build web/PWA y APK Android correctos; instalación y navegación verificadas.
6. **Calidad:** CI verde en SHA candidato; typecheck, tests, builds y regresión completos.
7. **Operación:** configuración, health checks, backups/rollback, observabilidad y soporte básico documentados.
8. **Costes:** sin servicios pagados ni compromisos financieros no aprobados.
9. **Autorización:** no desplegar ni publicar en masa sin decisión expresa del OWNER.

## Estado de partida verificado el 12 de diciembre

- Rama de integración `integration/universe-hbg-mainline-2026-12-10`: HEAD `d4b9cf9b8a7884a6c79bf44f1fb2ddf5030e3524` tras registrar el plan de cierre.
- CI y Android APK del HEAD anterior `ab2f789f377f13addefb89e27711c470bcf89dd2`: SUCCESS; el commit de documentación `d4b9cf9` no tenía runs de push asociados al momento de esta revisión.
- PR #140 HBG-05: abierto en draft; HEAD `a22569beb7591a700a30e3628a223dcf60680162`; CI y Android APK de PR: SUCCESS; GitHub reporta `mergeable=false`, por lo que requiere resolver base/mergeabilidad y revisar de nuevo. No fusionado.
- PR #135 EQ 10 bandas: abierto; diff acotado a contrato EQ, VIBRA y pruebas, pero base SHA no coincide con HEAD actual de integración y GitHub reporta mergeability false; requiere rebase/reconciliación y CI antes de integrar.
- PR #105 separación Player/Auto DJ: abierto y dirigido a `replit-agent`, no a integración. Su diff incluye decenas de archivos ajenos al alcance (workflow, PWA, entitlements, snapshots/inspecciones y otros), además del reproductor; no se debe fusionar como está. Hay que extraer solo cambios VIBRA necesarios tras revisar dependencias.
- PR #141 HBG-05 API origin: abierto en draft; HEAD `3354458c3a2d3e3902d91606bb273619b82955c3`; CI y APK estaban en ejecución en la última consulta. El cambio hace que HBG Core respete `VITE_HBG_API_BASE_URL` al consultar estado y Mediator; aún no está aprobado ni fusionado.
- Checklist de aceptación OWNER del 14 de diciembre: `docs/release/HBG_OWNER_ACCEPTANCE_CHECKLIST_2026-12-14.md` (43 casos preparados).
- PR #105 Player/Auto DJ sigue dirigido a `replit-agent`, no a integración; no fusionar directamente.
- HBG-05 no está cerrado: las pruebas actuales cubren límites de Authority y seguridad de workflow, pero no certifican por sí solas todo el recorrido E2E entre Mediator remoto, HBG Core local y módulos reales.
- La aceptación integral manual del OWNER se reserva explícitamente para el 14 de diciembre.
- No se declara validada la interfaz final ni la publicación masiva hasta superar sus gates.

## Regla de ejecución

INSPECCIONAR → IMPLEMENTAR → PROBAR → CORREGIR → REGRESIÓN → CERRAR → AVANZAR.

No repetir trabajos ya validados. No fusionar automáticamente PRs. No publicar automáticamente. Si una fecha límite entra en conflicto con un gate de seguridad o integridad, el gate prevalece: informar el bloqueo y no certificar falsamente el producto.
