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

### 11 de diciembre — Integración y seguridad HBG-05
- Verificar el HEAD real de integración y no repetir pruebas ya aprobadas.
- Revisar PR #140: mapas de resultados sin prototipo y límites Authority del Mediador.
- CI y Android APK del HEAD de PR #140 están registrados como SUCCESS; mantener el PR sin fusionar hasta revisar su base/estado de integración y obtener autorización de merge.
- Completar la matriz de E2E real: Authority → Mediator → HBG Core → acciones/módulos. Distinguir endpoint remoto de Mediator de HBG Core local; no afirmar que son un puente integrado si no existe una prueba real que lo demuestre.
- Probar denegaciones, permisos, errores, timeout, desconexión y no ejecución de operaciones denegadas.

### 12 de diciembre — VIBRA PRO
- Revisar PR #105 (Player normal independiente de Auto DJ) y su base: hoy apunta a `replit-agent`, no a la rama de integración; no fusionar directamente.
- Revisar PR #135 (contrato EQ 10 bandas) sobre su base actual y CI; no fusionar hasta comprobar HEAD/base y regresiones.
- Verificar Player normal y Party Mode/Auto DJ como motores separados con handoff explícito, biblioteca compartida y ausencia de doble reproducción.
- Verificar biblioteca, importación, ecualizador 10 bandas, Focus, Relax, perfil y conexión HBG.
- Probar Auto DJ con biblioteca grande y pequeña, historial entre cambios de Mood Engine, no repetición inmediata y fallback compatible.

### 13 de diciembre — Experiencia UNIVERSO HBG y módulos
- Ajustar el escritorio existente a las referencias visuales aprobadas, sin reemplazarlas por imágenes genéricas ni reconstruir la aplicación.
- Confirmar marca HBG, firma abstracta H-B-G no legible, ausencia de TERMINADOR en navegación pública y reserva de TERMINADOR al OWNER.
- Verificar navegación/datos reales para INSTINTO, VIBRA, UNIVERSO MUSICAL, HBG CORE, Perfil HBG, ADN Digital, Logros, Laboratorio HBG, Comunidad y Novedades.
- Verificar estados vacíos, carga, errores, responsive y accesibilidad básica.

### 14 de diciembre — Regresión de plataforma y seguridad
- Ejecutar CI completo sobre el commit candidato exacto.
- Typecheck, tests API/app, build de producción, PWA y Android APK.
- Pruebas de regresión de Authority, default-deny, guards, sesión de desarrollo, auditoría y protección de Terminador.
- Prueba E2E web y prueba física Android de reproducción/audio, permisos, persistencia y recuperación.
- Verificar iconos/manifiesto PWA, instalación, service worker, rutas, configuración de producción, health checks, backups/rollback y ausencia de secretos en cliente/logs.
- Registrar evidencia por commit y cerrar todos los bloqueantes P0/P1.

### 15 de diciembre — Release candidate
- Congelar el commit candidato.
- Repetir o verificar checks obligatorios sobre ese mismo SHA; no reutilizar resultados de otro commit.
- Confirmar que no hay bloqueantes de seguridad, integridad de datos, autenticación, reproducción, navegación ni instalación.
- Entregar checklist de publicación, artefactos, hashes, instrucciones de rollback, limitaciones conocidas y decisión go/no-go.
- Solo después de aprobación expresa del OWNER se autoriza publicación en masa.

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

## Estado de partida verificado el 11 de diciembre

- Rama de integración `integration/universe-hbg-mainline-2026-12-10`: HEAD `ab2f789f377f13addefb89e27711c470bcf89dd2`.
- CI y Android APK de ese HEAD: SUCCESS.
- PR #140 HBG-05: abierto en draft; HEAD `a22569beb7591a700a30e3628a223dcf60680162`; CI y Android APK: SUCCESS. No fusionado.
- PR #135 EQ 10 bandas: abierto; base SHA no coincide con HEAD actual de integración; requiere revisión/rebase y validación actual.
- PR #105 separación Player/Auto DJ: abierto y dirigido a `replit-agent`, no a integración; requiere migración controlada y validación.
- HBG-05 no está cerrado: las pruebas actuales cubren límites de Authority y seguridad de workflow, pero no certifican por sí solas todo el recorrido E2E entre Mediator remoto, HBG Core local y módulos reales.
- No se declara validada la interfaz final ni la publicación masiva hasta superar sus gates.

## Regla de ejecución

INSPECCIONAR → IMPLEMENTAR → PROBAR → CORREGIR → REGRESIÓN → CERRAR → AVANZAR.

No repetir trabajos ya validados. No fusionar automáticamente PRs. No publicar automáticamente. Si una fecha límite entra en conflicto con un gate de seguridad o integridad, el gate prevalece: informar el bloqueo y no certificar falsamente el producto.
