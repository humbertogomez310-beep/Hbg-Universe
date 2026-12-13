# Control maestro de continuidad — UNIVERSO HBG
Fecha de corte: 2026-12-10
Versión del control: HBG-CONTROL-001
Fuente oficial del código: GitHub `humbertogomez310-beep/Hbg-Universe`
Rama de integración de trabajo: `integration/universe-hbg-mainline-2026-12-10`
Rama del trabajo activo: `integration/vibra-equalizer-contract-2026-12-10`
PR activo: #129 — https://github.com/humbertogomez310-beep/Hbg-Universe/pull/129

## Reglas obligatorias de continuidad
1. No empezar de cero ni pedir al OWNER que repita decisiones o contexto ya registrado.
2. GitHub es la fuente oficial de código y continuidad. Replit queda excluido.
3. Antes de cambiar código, inspeccionar únicamente los archivos y pruebas necesarios.
4. Preservar implementaciones existentes, historial, ramas y PR. No duplicar funciones.
5. Ejecutar cambios concretos, pruebas y validación; distinguir código escrito, CI aprobado, integración y operación real.
6. No declarar terminado algo que no tenga evidencia verificable.
7. No fusionar PR, publicar, desplegar, activar infraestructura con coste ni cambiar permisos sin autorización expresa del OWNER.
8. HBG Authority conserva la autoridad soberana. Mediador y Terminador no se autoautorizan; Terminador IA permanece privado del OWNER.
9. QR Restaurant queda fuera del alcance hasta finalizar UNIVERSO HBG.
10. Mantener el mismo identificador de trabajo entre chats. No reiniciar ni renumerar tareas.

## Índice maestro de trabajos
Los estados válidos son: PENDIENTE, EN CURSO, BLOQUEADO, EN REVISIÓN, VALIDADO, CERRADO. "VALIDADO" requiere evidencia de pruebas; "CERRADO" requiere integración aprobada y aceptación del OWNER cuando corresponda.

| ID | Frente de trabajo | Alcance de cierre | Estado al corte |
|---|---|---|---|
| HBG-01 | HBG Authority | Modelo de autoridad, permisos, guards, límites, auditoría y pruebas negativas/positivas | EN CURSO — prioridad crítica |
| HBG-02 | Mediador IA | Coordinación segura de solicitudes y motores, delegación gobernada por Authority | PENDIENTE DE CIERRE |
| HBG-03 | Code Tools | Herramientas de código gobernadas por Authority, validación, límites y trazabilidad | PENDIENTE DE CIERRE |
| HBG-04 | Auditoría y hardening | Evidencia, controles, regresiones, seguridad y revisión de integración | EN CURSO |
| HBG-05 | HBG Core | Orquestación real, workflow, eventos, contexto y selección de motores | EN INTEGRACIÓN; no declarar cerrado |
| HBG-06 | VIBRA PRO — reproducción y DJ | Playback, cola, sesiones, Music Director, Auto DJ, mezcla y voz | EN CURSO |
| HBG-07 | VIBRA PRO — audio y ecualizador | Cadena Web Audio, diez bandas, persistencia, límites, controles y pruebas | EN REVISIÓN — PR #129 |
| HBG-08 | INSTINTO | Flujos creativos, escritura, aprendizaje, persistencia y backup | PENDIENTE DE VALIDACIÓN INTEGRAL |
| HBG-09 | TERMINADOR IA | Acceso exclusivo OWNER, planificación/ejecución controlada, memoria y salvaguardas | PENDIENTE DE VALIDACIÓN INTEGRAL |
| HBG-10 | Voz y comandos | Captura, interpretación, catálogo, ejecución, permisos y respuesta de motores | EN INTEGRACIÓN |
| HBG-11 | Memoria y persistencia | Memoria transversal, almacenamiento, recuperación, migraciones, backup/restauración | PENDIENTE DE CIERRE |
| HBG-12 | Registry e integración de motores | Registro, descubrimiento, contratos, eventos y conexión real entre motores | EN INTEGRACIÓN |
| HBG-13 | Navegación y experiencia de usuario | Pantallas, rutas, estados, accesibilidad y consistencia entre módulos | PENDIENTE DE VALIDACIÓN |
| HBG-14 | PWA | Instalación, offline/local-first, caché, actualizaciones y recuperación | CI DE BUILD APROBADO; falta aceptación funcional completa |
| HBG-15 | Android | Compilación, empaquetado, permisos, capacidades del dispositivo y pruebas en dispositivo | APK DEBUG GENERADO EN CI; prueba física pendiente |
| HBG-16 | Pruebas integrales y regresión | Recorridos de usuario de extremo a extremo, integraciones y fallos recuperables | PENDIENTE |
| HBG-17 | Build de producción y release candidate | Build reproducible, configuración, migraciones y checklist de liberación | BUILD CI APROBADO EN LA REVISIÓN ACTUAL; release candidate pendiente |
| HBG-18 | Publicación y verificación final | Despliegue autorizado, smoke tests, monitoreo, rollback y aceptación OWNER | NO INICIADO — requiere autorización expresa |

## Registro de trabajo activo
### HBG-07 — VIBRA PRO / ecualizador de diez bandas
- PR: #129.
- Rama: `integration/vibra-equalizer-contract-2026-12-10`.
- Cambios: módulo compartido de bandas/frecuencias/filtros; normalización segura de preferencias; mapeo de 0–100 a -12…+12 dB; uso compartido en UI y grafo Web Audio; cuatro pruebas de contrato.
- CI de tipo, tests y build de producción: APROBADO, workflow run 48645924413.
- Build Android debug y tests de capacidades: APROBADO; APK publicado como artefacto del workflow run 48645924506.
- PR permanece ABIERTO. No fusionado.
- No se ha realizado escucha física en teléfono ni certificación de audio real.
- Próximo paso: revisión del PR, inspección de resultados detallados, atender cualquier observación y solicitar autorización antes de fusionar.

## Próxima secuencia operativa
1. Cerrar la revisión técnica del PR #129 sin fusionarlo automáticamente.
2. Continuar HBG-01 Authority con cobertura de reglas, guards y pruebas de autorización/denegación.
3. Avanzar HBG-02 Mediador y HBG-03 Code Tools solo sobre contratos aprobados por Authority.
4. Ejecutar HBG-04 auditoría/hardening y cerrar bloqueos de integración.
5. Continuar HBG-05 Core y los módulos HBG-06 a HBG-13 sin duplicar funciones existentes.
6. Completar HBG-14 PWA y HBG-15 Android con pruebas funcionales reales.
7. Ejecutar HBG-16 pruebas E2E y HBG-17 release candidate.
8. HBG-18 publicación solo con autorización explícita del OWNER.

## Protocolo para abrir un chat nuevo
El OWNER puede escribir únicamente:
**"Continuar UNIVERSO HBG desde HBG-CONTROL-001. Lee el control maestro y retoma el ID activo sin repetir trabajos validados."**

El nuevo chat debe:
1. Leer este archivo en GitHub.
2. Consultar el estado actual del PR/branch y workflows del ID activo.
3. Confirmar el último ID cerrado y el ID en curso.
4. Continuar la siguiente acción pendiente; no reiniciar el diagnóstico global.

## Regla de actualización
Cada vez que cambie un estado, registrar fecha, ID, cambio realizado, commit/PR, pruebas y resultado. Mantener IDs estables; nunca borrar historial ni marcar "CERRADO" solo porque exista un commit o un build.


## Actualización verificada — 2026-12-10 (HBG-01 / Android CI)
- PR #130 continúa ABIERTO y NO fusionado. Head: `5bb078ba5167e29766a96e2f8b1838e41c04c144`.
- Causa del fallo Android anterior: Maven Central respondió HTTP 429 (Too Many Requests) al descargar `com.google.code.findbugs:jsr305:3.0.2`; no fue un error de compilación del código HBG.
- Corrección incorporada en PR #130: `.github/scripts/gradle-retry.sh` reintenta hasta cuatro veces, con espera incremental, sólo ante HTTP 429/5xx; errores reales de compilación/pruebas conservan su fallo. El wrapper se aplica a tests Android y empaquetado APK.
- Se redujeron disparadores de push Android para no compilar cada rama de PR; los PR a `integration/**` siguen ejecutando Android.
- Evidencia final sobre el head exacto: workflow Android run `48659108292` COMPLETADO / SUCCESS. Pasaron los 14 pasos principales, incluidos tests de capacidades, `:app:assembleDebug`, comprobación de APK no vacío, checksum y publicación del artefacto.
- Artefacto generado: `universo-hbg-android-debug-5bb078ba5167e29766a96e2f8b1838e41c04c144`, artifact ID `16460977669`, SHA-256 `bc45f7e0d0bfae01d764e986e99a756c5e35cdeb048ccc3ed18722f8047455f1`, disponible hasta 2026-12-24.
- CI principal run `48659108303`: COMPLETADO / SUCCESS; API tests, tests de app, typecheck, build de producción y PWA aprobados.
- Estado de HBG-01: el bloqueo específico de CI Android queda RESUELTO Y VALIDADO en la rama del PR #130. HBG-01 global permanece EN CURSO: falta revisión/integración del PR y completar el alcance de Authority. No fusionar sin autorización OWNER.
- Estado HBG-15 Android: CI de APK debug VALIDADO para este commit; prueba física en dispositivo sigue pendiente.
- Siguiente paso: continuar HBG-01 con la revisión del alcance restante de Authority; HBG-02 Mediador conserva su primer incremento en PR #131, abierto y sin fusionar. No repetir la corrección de HTTP 429 salvo que aparezca evidencia de un nuevo fallo.


### Continuación HBG-01 — cobertura adicional en guard de desarrollo
- Commit nuevo en la rama del PR #130: `277d7894a04ee4d2c672c52251553402110345d0`.
- Se añadió prueba para demostrar que `requireDevelopmentPermission` responde 503 `AUTH_UNAVAILABLE` si Authority no está disponible y 401 `AUTH_REQUIRED` si no hay identidad; en ambos casos no permite continuar.
- Esta prueba adicional aún espera CI sobre el commit nuevo. La validación exitosa de Android/APK y CI principal indicada arriba corresponde al commit anterior `5bb078ba...`; no trasladar esa aprobación al commit nuevo hasta que corra CI.


## Actualización verificada — 2026-12-10 (HBG-01 y HBG-02)
- HBG-01 / PR #130 head `277d7894a04ee4d2c672c52251553402110345d0`: workflows Android run `48660628920` y CI principal run `48660628940` completados SUCCESS. La prueba adicional de `requireDevelopmentPermission` ante Authority no disponible (503) e identidad ausente (401) está incluida en ese commit y CI aprobó. PR #130 sigue abierto/no fusionado; el alcance global Authority no se marca cerrado.
- HBG-02 / PR #131: se conectó `POST /core/mediate` en `artifacts/api-server/src/routes/core.ts`. Ruta protegida con `requirePermission("core.action.execute")`, valida cuerpo/mensajes, planifica a partir del último mensaje del usuario, verifica el permiso requerido contra el contexto de HBG Authority y deriva a capacidades existentes: HBG Core chat, INSTINTO songwriter o lectura del registro con `universe.registry.read`. Las intenciones sensibles o ambiguas no se ejecutan. No acepta roles/permisos del cliente ni modifica HBG Authority.
- Commit de integración Mediator: `94cb6e0c7588a00ad6aecf1f7f19b2475bd77b20`. CI principal run `48662483809` quedó QUEUED al corte; no declarar validado hasta resultado final.
- PR #131 permanece abierto/no fusionado. El endpoint es integración backend inicial; no se afirma integración de UI/voz ni validación funcional de extremo a extremo.
- Siguiente: revisar resultado CI del commit `94cb6e0...`, añadir cobertura de pruebas para la ruta Mediator y revisar el flujo de Code Tools en paralelo sin cambiar permisos sensibles.


### HBG-02 — Mediador conectado también a la interfaz (pendiente CI)
- Se actualizó `artifacts/universo-hbg/src/modules/universo.tsx`: el chat remoto de HBG Core ahora envía los mensajes a `/api/core/mediate` en lugar de llamar directamente a `/api/core/chat`.
- La UI puede presentar respuestas de chat/INSTINTO, motivos de aclaración/denegación y nombres de aplicaciones devueltos por el registro.
- Se añadió prueba de unidad para confirmar que una lectura del registro no pasa sin `universe.registry.read`.
- Commits de esta extensión: `02460d90dbdcaf1a954a24f74de1052c58c70907`, `968a35836739d6a9841cf6b78e8a5d0a8a2be236`, `b7e4c6cea5ba7bba30baabb38e223548f9714948`.
- Los workflows del commit `968a358...` (CI `48662655433`, Android `48662655353`) estaban PENDING al corte. Los anteriores de `94cb6e0...` fueron cancelados por actualización posterior y no cuentan como validación final.
- Estado HBG-02: backend e interfaz conectados en PR #131; CI de la última revisión pendiente. No se declara integración validada hasta que los checks del último SHA finalicen.

- Cobertura adicional Mediator: nuevo `artifacts/api-server/src/routes/core.test.mjs` verifica que `POST /core/mediate` esté montado y que la cadena de middleware de Authority preceda al handler. Se agregó al script de pruebas del API. Commits `309eea7d776ff2b95f32f423e76ddf4b39b96ed4` y `70b8a0310844f70b9e08d172e96976634ebf01f0`; CI debe validar estos commits.


## Actualización verificada — 2026-12-10 (HBG-02 CI y HBG-03 auditoría)
- HBG-02 / PR #131 head exacto `70b8a0310844f70b9e08d172e96976634ebf01f0`: CI principal run `48662787803` COMPLETADO / SUCCESS. Pasaron API tests, tests de aplicación, typecheck, build de producción y PWA.
- Android run `48662787794` COMPLETADO / SUCCESS. Pasaron tests de capacidades, compilación y empaquetado APK debug, metadata/checksum y publicación del artefacto. Esto acredita CI del APK, no prueba física en dispositivo.
- PR #131 continúa ABIERTO, no fusionado. HBG-02 queda VALIDADO en CI para este incremento de backend/UI; no queda cerrado integralmente ni se afirma prueba E2E en sesión real, voz integrada o ejecución en producción.
- HBG-03 / Code Tools: inspección de `codeTools.ts`, `routes/tools.ts`, `permissionGrants.ts`, `hbgAuth.ts`, `audit.ts` y guards de Terminador en la rama de integración. Controles comprobados en código: rutas de lectura protegidas por `universe.code.inspect`; escritura/borrado requieren guard de desarrollo `terminador.manage`, contexto OWNER/desarrollo vigente y grant exacto `universe.code.modify`; grants con TTL máximo de 15 minutos y auditoría transaccional; paths rechazan traversal, segmentos/archivos sensibles y symlinks; operaciones de filesystem usan descriptores de directorio en Linux y límites de tamaño; la ejecución de scripts/comandos permanece bloqueada explícitamente.
- Pruebas existentes de Code Tools cubren traversal, secretos, rutas protegidas, symlink escapes, escrituras sin contexto/grant, grant de ruta exacta, revocación y bloqueo de ejecución. El CI del PR #131 ejecutó el conjunto API y finalizó SUCCESS.
- Hallazgo de auditoría: el código revisado mantiene una postura fail-closed y no se identificó en esta inspección un bypass demostrado que justifique cambiar permisos o habilitar ejecución. Quedan pendientes pruebas de integración de filesystem/grants contra base de datos real, revisión adversarial de concurrencia/TOCTOU y validación de auditoría en operación. No marcar HBG-03 como cerrado.
- HBG-01 / PR #130 sigue ABIERTO y sin fusionar; los checks exitosos previos no sustituyen la revisión integral ni la integración.
- Método operativo vigente: tres carriles independientes por trabajo — Desarrollo, Validación y Cierre. Una validación pendiente no bloquea iniciar otro ID si no existe dependencia técnica; registrar por separado el estado de cada carril. No fusionar, desplegar, publicar ni modificar permisos sensibles sin autorización expresa del OWNER.


## Actualización de continuidad — 2026-12-10 (HBG-04)
- Se inició trabajo ejecutable de auditoría/hardening, sin esperar el cierre de los PR #129–#131.
- Hallazgo concreto: los dos tests unitarios de `audit.test.mjs` que inyectan un writer falso estaban condicionados a `DATABASE_URL`, aunque no necesitan conexión real. En entornos CI sin base de datos quedaban omitidos.
- Corrección propuesta en PR #132: establecer una URL local sintácticamente válida antes de importar el módulo (pool lazy) y ejecutar siempre los tests de redacción de metadatos y propagación de errores del writer. Los tests de base de datos real siguen condicionados a `DATABASE_URL`.
- PR #132: https://github.com/humbertogomez310-beep/Hbg-Universe/pull/132 — abierto, no fusionado. Commit `f3c94115af382bf7b7bc31e63094587e7b7c49db`. CI aún no había aparecido al momento de registrar esta actualización.
- HBG-04 continúa EN CURSO: falta comprobar que el CI ejecuta efectivamente esos tests, ampliar la revisión de auditoría/Authority y validar las protecciones con DB de integración. No se declara cerrado.


## Cierre integrado — 2026-12-10 (HBG-01 y HBG-02)
Esta actualización sustituye los estados anteriores de HBG-01 y HBG-02 registrados más arriba.

### HBG-01 — HBG Authority
- PR #130 fusionado: https://github.com/humbertogomez310-beep/Hbg-Universe/pull/130
- Commit de integración: `bf9b54e2f94698395bb147f5c9e7af05b7ead87f`.
- Se integró el middleware de Authority con limpieza de identidad previa y fail-closed cuando falla la carga del contexto; pruebas para identidad stale, solicitud anónima y guard de desarrollo con 503/401.
- Se integró la corrección del workflow Android ante respuestas HTTP 429/5xx de repositorios de dependencias, con reintentos acotados y sin ocultar fallos de compilación.
- CI del PR sobre el head `277d7894a04ee4d2c672c52251553402110345d0`: HBG Universe CI run `48660628940` SUCCESS y Android run `48660628920` SUCCESS.
- El merge quedó registrado por GitHub como fusionado el 2026-12-10.

### HBG-02 — Mediador IA
- PR #131 fusionado: https://github.com/humbertogomez310-beep/Hbg-Universe/pull/131
- Commit de integración: `9e804a88ab9aefa25d847663d8cccdc2f024122d`.
- Se integraron el planificador determinista y acotado, la ruta protegida `POST /core/mediate`, verificación de permisos desde el contexto de Authority, delegación a HBG Core/INSTINTO/Registry y conexión del chat de UNIVERSO HBG al Mediador.
- Se integraron pruebas del planificador, denegación de operaciones sensibles, permiso específico de Registry y montaje de la ruta detrás del guard de Authority.
- CI del PR sobre el head `70b8a0310844f70b9e08d172e96976634ebf01f0`: HBG Universe CI run `48662787803` SUCCESS y Android run `48662787794` SUCCESS.
- El merge quedó registrado por GitHub como fusionado el 2026-12-10.

### Verificación posterior a la integración
- La rama oficial `integration/universe-hbg-mainline-2026-12-10` apunta al commit `9e804a88ab9aefa25d847663d8cccdc2f024122d`, que contiene ambos merges.
- Workflows post-merge sobre el commit integrado: HBG Universe CI run `48666253481` y Android run `48666253410`; ambos estaban EN EJECUCIÓN al registrar este apunte. Deben verificarse sus conclusiones antes de afirmar que el CI post-merge está completamente validado.
- La prueba física en un teléfono se reserva para el cierre global de UNIVERSO HBG. No es bloqueo de cierre individual de HBG-01 ni HBG-02.
- Estado de trabajo: HBG-01 y HBG-02 integrados y sus PR cerrados como fusionados; sólo resta la confirmación automatizada post-merge en CI. No requieren una acción del OWNER ahora.


## Continuidad recuperada y actualización verificada — 2026-12-13

### Recuperación del documento maestro
- Se recuperó el archivo original exacto desde el commit histórico `cbaadd7f786d439fcf7c9bb917d0fd95d609d47d`, en el PR #129 (cerrado sin merge).
- Ruta original: `docs/checkpoints/CONTROL_MAESTRO_CONTINUIDAD_UNIVERSO_HBG_2026-12-10.md`.
- Blob SHA original: `086f1abbf55608baa5f825d1f86684d847b10cd8`.
- El PR #135 no contiene este archivo; su lista de archivos modificados se limita al contrato EQ de VIBRA.
- Esta copia conserva el contenido histórico y añade únicamente esta actualización; no se eliminan ni reescriben entradas anteriores.

### Rama oficial y frente activo
- Rama de integración: `integration/universe-hbg-mainline-2026-12-10`.
- HEAD verificado al corte: `65dc725aad4e6fcedc8322c42359c60bb9f478d6`.
- Frente activo: **HBG-05 — HBG Core**. La continuidad más reciente indica inspeccionar el recorrido HBG Core → Mediador → Authority → módulos y cerrar las brechas demostrables antes de avanzar.

### Cambios integrados desde el control original
- **HBG-01 / Authority:** PR #130 integrado; CI del head revisado aprobado. Esto registra el incremento integrado, no una certificación total de seguridad del ecosistema.
- **HBG-02 / Mediador:** PR #131 integrado; CI de aplicación y Android aprobado para ese incremento. La validación integral de todos los recorridos sigue dentro de HBG-05/HBG-16.
- **HBG-05 / HBG Core:** PR #147 integrado. Añadió cobertura para identidad ausente (401), Authority no disponible (503) y mapeo seguro de fallos del proveedor remoto. Se conserva el principio de no ejecutar acciones sensibles desde el Mediador.
- **HBG-06 / VIBRA reproducción y DJ:** PR #149 integrado; pruebas automatizadas cubren motores independientes, decks, handoff, preservación de estado y ducking. La validación física de audio en Android sigue pendiente.
- **HBG-07 / EQ 10 bandas:** PR #143 integrado; CI, typecheck, build PWA y APK debug aprobados en el head del PR. La escucha física sigue pendiente para el 14 de diciembre.
- **HBG-08 / INSTINTO:** PR #145 integrado; pruebas recorren handlers reales de INSTINTO mediante LINGUA y HBG Core. No se declara prueba E2E de montaje React/navegador/dispositivo.
- **HBG-10 / Voz y comandos:** PR #151 y PR #152 integrados; mejoras de reconocimiento local Android, teclado móvil, volumen físico, normalización y watchdog. No se habilitó fallback remoto. Prueba física en Samsung Galaxy A05s pendiente.
- **HBG-13 / Navegación y UX:** PR #146 integrado; refinamiento visual de la composición aprobada, sin alterar el orden ni las funciones de los módulos.
- **HBG-14 / PWA:** builds de CI aprobados en los incrementos revisados; aceptación funcional completa offline/instalación/actualización aún pendiente.
- **HBG-15 / Android:** APK debug generado y CI aprobado en los incrementos revisados; no equivale a prueba física del dispositivo.
- **HBG-16 / E2E y regresión:** existe cobertura de API/servidor y de handlers reales; permanecen pendientes recorridos completos en navegador y dispositivo de extremo a extremo.
- **HBG-17 / Release candidate:** no declarar candidato final listo; requiere consolidación, checklist y evidencia de validación completa.
- **HBG-18 / Publicación:** no iniciada. No publicar ni desplegar producción sin autorización expresa del OWNER.

### HBG-05 — trabajo en curso
- Hallazgo: el Mediador clasificaba una mención genérica de `INSTINTO` como una solicitud de composición, aunque podía ser una pregunta informativa o una petición de navegación.
- Corrección propuesta: retirar `instinto` como disparador aislado de `instinto.songwriter`; las peticiones informativas se mantienen en `core.chat` y la intención creativa explícita conserva el ejecutor existente.
- PR #153: https://github.com/humbertogomez310-beep/Hbg-Universe/pull/153.
- Rama: `fix/hbg05-mediator-intent-routing-2026-12-12`.
- Head: `a818e937e79f7dc47a466df0c2c6d5062f5a6682`.
- Pruebas API y de aplicación: SUCCESS. Typecheck, build y APK Android: en ejecución al corte. No fusionar ni marcar validado hasta que todos los checks del head exacto finalicen SUCCESS.
- No se modifica Authority, permisos, infraestructura de pago, proveedor remoto ni despliegue.

### Puntos que conservan su estado anterior
- **HBG-03, HBG-04, HBG-09, HBG-11 y HBG-12:** conservan sus pendientes y condiciones de cierre documentados en el índice original; no se adelantan ni se marcan cerrados por los cambios de otros frentes.
- Los estados de todos los IDs deben actualizarse con evidencia de su propio alcance; no inferir cierre por commits de módulos vecinos.

### Próxima secuencia
1. Terminar HBG-05 y validar PR #153 en CI/Android sobre el SHA exacto.
2. Completar brechas de integración HBG Core → Mediador → Authority → módulos sin repetir cobertura ya aprobada.
3. Mantener HBG-03/HBG-04 y los demás frentes para su turno en la secuencia de cierre; HBG-16/HBG-17 después de estabilizar los módulos.
4. Reservar pruebas físicas de audio y voz para el dispositivo indicado; no confundir APK CI con validación de hardware.
5. HBG-18 permanece sujeto a autorización soberana del OWNER.


## Actualización verificada — 2026-12-13 (post-merge y preparación RC)

### HBG-05 — HBG Core
- PR #153 quedó fusionado en la rama oficial mediante el commit `a2b243be6c438176003cfb3775f6b45519b7531c`.
- Se corrigió la clasificación de menciones informativas/navegación de INSTINTO para que permanezcan en `core.chat`; la composición explícita conserva `instinto.songwriter`.
- Workflows post-merge sobre el commit integrado: HBG Universe CI run `49048021218` (#1556) y Android APK run `49048021205` (#443), ambos COMPLETADOS / SUCCESS.
- La cobertura de `dispatchWorkflow`, eventos, secuenciación, límites, fallo seguro y contexto compartido ya existe en pruebas de HBG Core. HBG-05 conserva estado EN CURSO hasta completar la validación integral del recorrido HBG Core → Mediador → Authority → módulos y regresión.

### HBG-04 — auditoría y hardening
- Hallazgo: `artifacts/api-server/src/lib/terminadorGuards.test.mjs` omitía dos pruebas sin necesidad cuando no existía `DATABASE_URL`, aunque ambas usan writer simulado/contextos sintéticos o solo inspeccionan el montaje de rutas.
- PR #155: https://github.com/humbertogomez310-beep/Hbg-Universe/pull/155. Se eliminó el skip de esas dos pruebas y se añadió una URL local sintáctica para inicialización lazy del paquete DB. No se modificó runtime ni permisos.
- CI y Android del PR #155 deben finalizar SUCCESS sobre el SHA exacto antes de integrar el cambio. HBG-04 continúa EN CURSO; siguen pendientes las pruebas adversariales y de integración DB/TOCTOU.

### HBG-07, HBG-08 y HBG-09
- HBG-07: PR #143 integrado; CI/typecheck/build/PWA/APK aprobados. La escucha física del EQ de diez bandas queda reservada para el 14 de diciembre.
- HBG-08: PR #145 integrado; los handlers reales se ejercitan mediante LINGUA y HBG Core. No se declara E2E de montaje React/navegador/dispositivo ni persistencia integral.
- HBG-09: la UI del shell bloquea el montaje de TERMINADOR sin sesión OWNER confirmada y HBG Authority asigna `terminador.use` solo al rol OWNER. Las propuestas de administración exigen además permiso y sesión de desarrollo OWNER vigentes. La validación DB-backed del ciclo de autorización/consumo sigue pendiente; no cerrar HBG-09 todavía.

### Calendario de aceptación
- 14 de diciembre: pruebas físicas en Samsung Galaxy A05s, incluyendo voz local, teclado/viewport, teclas de volumen, tono de confirmación y escucha del EQ VIBRA PRO de diez bandas.
- 15 de diciembre: objetivo de preparar la versión candidata (RC) después de consolidar CI, pruebas físicas, regresión y checklist. La RC no equivale a publicación pública.
- HBG-18 continúa NO INICIADO; cualquier despliegue/publicación de producción requiere autorización expresa del OWNER.


## Actualización de validación automatizada — 2026-12-13 (HBG-04 / HBG-05 / HBG-07 a HBG-10)

### HBG-04 — Auditoría y hardening
- PR #155 fusionado en la rama oficial; commit: `36eae5fc9b60a8a5f9d5dd47335cd1890d3f0639`.
- Se reactivaron dos pruebas de guard de Terminador y montaje de rutas que no necesitaban DB real y estaban omitidas innecesariamente en entornos sin `DATABASE_URL`.
- En el head de PR #155, CI run #1557: SUCCESS; Android run #444: SUCCESS. Los dos tests reactivados pasaron. Los workflows post-merge del commit integrado (#1561 CI y #448 Android) estaban pendientes al registrar esta actualización.
- HBG-04 sigue EN CURSO: faltan revisión adversarial, hardening integral y cierre de TOCTOU/auditoría operacional.

### HBG-05 — HBG Core
- Estado: VALIDADO EN PRUEBAS AUTOMATIZADAS para el alcance actual. CI post-merge de PR #153: run #1556 SUCCESS y Android #443 SUCCESS.
- La suite de aplicación valida workflows secuenciales entre motores, contexto compartido explícito, eventos de ciclo de vida sin payload privado, fallos seguros y activación lazy de capacidades.
- La suite API valida el recorrido E2E del Mediador con origen permitido, cookie de sesión, permisos Authority y lectura real del Registry; también prueba que preguntas informativas y navegación de INSTINTO no se desvíen al compositor.
- La aceptación de recorridos de navegador/dispositivo y regresión transversal se mantiene en HBG-16; no confundir validación automatizada con cierre global.

### HBG-07 — VIBRA PRO / EQ
- Estado: VALIDADO EN PRUEBAS AUTOMATIZADAS; PR #143 integrado y sus CI/typecheck/build/PWA/APK aprobados.
- Contrato de diez bandas: 60Hz, 170Hz, 310Hz, 600Hz, 1kHz, 3kHz, 6kHz, 12kHz, 14kHz y 16kHz. El valor 50 representa 0 dB; 0 y 100 delimitan -12 dB y +12 dB.
- Pendiente obligatorio: escucha física de las diez bandas y persistencia/reset en Samsung Galaxy A05s el 14 de diciembre. No marcar CERRADO antes de esa prueba.

### HBG-08 — INSTINTO
- Estado: VALIDADO EN PRUEBAS AUTOMATIZADAS para handlers y persistencia. PR #145 integrado.
- CI de PR #155 ejecutó 340 pruebas de aplicación: 340 SUCCESS, 0 fallidas, 0 omitidas. Entre ellas: handlers reales de INSTINTO por LINGUA/HBG Core, songwriter, aprendizaje, IndexedDB/fallback, migraciones y backups completos.
- Falta aceptación de la experiencia montada en navegador/dispositivo y su recorrido integral, registrada en HBG-16. No declarar CERRADO sin esa aceptación.

### HBG-09 — TERMINADOR IA
- Estado: VALIDADO EN PRUEBAS AUTOMATIZADAS para guard, planificación, ejecución controlada, memoria y ciclo de autorización.
- CI de PR #155: 56 pruebas API SUCCESS, 0 fallidas, 0 omitidas; pasó el guard que niega al rol user, bloquea cuando auditoría falla y permite al OWNER con permiso. También pasó la prueba DB-backed de HBG Authority que verifica propuestas ligadas a identidad/sesión, expiración, revocación y consumo atómico.
- CI de aplicación: planner, bloqueo de ejecución de desarrollo desde uso normal, reproducción solo de pista verificada y memoria persistente/rollback/límites aprobados.
- Inspección de UI: `Shell.tsx` no monta TERMINADOR sin sesión OWNER confirmada; `hbgAuth.ts` reserva `terminador.use` al rol OWNER. La UI de administración exige sesión de desarrollo para las operaciones sensibles.
- Falta recorrido UI/browser de la sesión OWNER en HBG-16 y aceptación del OWNER; no declarar CERRADO todavía.

### HBG-10, HBG-14 y HBG-15 — límites de validación
- Voz/Comandos: pruebas automatizadas aprobadas en la suite de aplicación; el reconocimiento local, teclas físicas, tono y watchdog siguen sujetos a prueba física del 14 de diciembre.
- PWA: pruebas unitarias de service worker/versionado y build aprobados; instalación y uso offline real deben comprobarse en dispositivo.
- Android: workflow APK #444 SUCCESS en el head de PR #155. Es un artefacto debug de CI, no prueba física ni release candidate certificado.

### Limpieza de ramas/PR
- PR #135 quedó cerrado como supersedido por PR #143; ambos tocaban exactamente los mismos cuatro archivos del EQ y el PR #143 ya está integrado.
- PR #154 restauró y fusionó este documento maestro; commit de integración `0643df037c72c7159150645d9c40b64b3ee139f2`.

### Fechas de aceptación y release
- 14 de diciembre: pruebas físicas de audio EQ, voz local y controles Android en Samsung Galaxy A05s; registrar PASS/FAIL y observaciones, sin inferir resultados.
- 15 de diciembre: objetivo de generar la versión candidata RC solo después de integrar los checks post-merge pendientes, completar pruebas físicas y ejecutar regresión/checklist.
- HBG-18 sigue NO INICIADO. No hay autorización de publicación pública ni despliegue de producción.


## Actualización de cierre y memoria — 2026-12-13 (HBG-05 / HBG-11)

### HBG-05 — HBG Core: CERRADO en su alcance técnico
- El OWNER solicitó el cierre del punto 5; se confirma el cierre técnico tras integración y evidencia automatizada.
- PR #153 integrado en commit `a2b243be6c438176003cfb3775f6b45519b7531c`; CI post-merge #1556 SUCCESS y Android #443 SUCCESS.
- CI API #1557 validó el recorrido E2E Mediador → cookie/sesión → Authority → permiso → Registry; la suite de HBG Core valida workflow secuencial, contexto compartido, eventos, fail-safe y activación lazy de capacidades.
- La regresión transversal en navegador/dispositivo permanece en HBG-16 y no reabre el cierre técnico de HBG-05.

### HBG-11 — Memoria y persistencia: integrado; validado en PR
- PR #158 fusionado: https://github.com/humbertogomez310-beep/Hbg-Universe/pull/158.
- Commit de integración: `6e89839baf42f2545bb1acb6fa6f073e90cbfe1a`.
- HBG Core expone `exportMemoryBackup()` y `restoreMemoryBackup()`. El respaldo conserva valores y tombstones, usa envelope versionado, valida esquema, limita 256 KB y 500 claves, y fusiona por revisión/timestamp/writer sin borrar datos locales ni reemplazar registros más recientes.
- Pruebas nuevas: round-trip, tombstones, entradas corruptas/oversized, conflicto obsoleto, límite de claves, versión desconocida y API pública de HBG Core.
- CI de PR #158 sobre SHA `4fad640a669a789f36ef775d78cc2bbe2ab050a7`: run #1568 SUCCESS; API 56/56 y aplicación 346/346, cero fallos y cero omitidas; typecheck, build de producción y PWA SUCCESS.
- Android del mismo SHA: run #455 SUCCESS, APK debug empaquetado.
- Workflows post-merge del commit integrado: CI #1569 y Android #456 estaban EN EJECUCIÓN al registrar esta actualización. HBG-11 queda VALIDADO en el head del PR e INTEGRADO; confirmar post-merge antes de cerrar formalmente.
- El respaldo nuevo cubre la memoria transversal de HBG Core; no sustituye los backups específicos de datos de INSTINTO ni representa un backup completo del ecosistema.

### Estado actualizado de HBG-07, HBG-08 y HBG-09
- HBG-07: VALIDADO EN PRUEBAS AUTOMATIZADAS; PR #143 integrado. La escucha física de las diez bandas, persistencia y reset queda pendiente para el 14 de diciembre en Samsung Galaxy A05s; no cerrar antes de esa prueba.
- HBG-08: VALIDADO EN PRUEBAS AUTOMATIZADAS. Handlers reales LINGUA/HBG Core, songwriting, aprendizaje, IndexedDB/fallback, migraciones y backups pasan en la suite de aplicación. El recorrido montado de navegador/dispositivo sigue en HBG-16; no marcar CERRADO aún.
- HBG-09: VALIDADO EN PRUEBAS AUTOMATIZADAS. Guard niega rol user, fail-closed ante auditoría indisponible, ciclo DB-backed de propuestas OWNER con expiración/revocación/consumo atómico, planner, ejecución controlada y memoria pasan. El shell solo monta TERMINADOR con sesión OWNER confirmada y Authority reserva `terminador.use` al OWNER. Falta aceptación UI/browser de HBG-16; no marcar CERRADO todavía.

### Estado actualizado de los demás frentes
- HBG-03 sigue EN CURSO: Code Tools conserva ejecución de comandos bloqueada hasta verificar aislamiento de procesos; quedan revisión adversarial de grants y concurrencia/TOCTOU.
- HBG-04 sigue EN CURSO: PR #155 integrado en commit `36eae5fc9b60a8a5f9d5dd47335cd1890d3f0639`; las dos pruebas antes omitidas pasaron en CI #1557 y Android #444. El hardening integral no se declara cerrado.
- HBG-10: pruebas automatizadas de voz/catálogo/normalización/watchdog aprobadas; prueba física local en español, teclas de volumen, tono y teclado/viewport pendiente el 14 de diciembre.
- HBG-14: pruebas de service worker/versionado y build PWA aprobados; instalación/offline real en dispositivo pendiente.
- HBG-15: APK debug CI aprobado; validación física pendiente.
- HBG-16: falta recorrido completo navegador-dispositivo y regresión integral.
- HBG-17: RC aún no emitida; objetivo 15 de diciembre condicionado a pruebas físicas y regresión.
- HBG-18: NO INICIADO; no hay autorización de publicación pública ni despliegue de producción.

### Limpieza de PR
- PR #135 cerrado como duplicado de #143.
- PR #154 fusionado: restauración de HBG-CONTROL-001.
- PR #155 fusionado: reactivación de dos pruebas de HBG-04.
- PR #156 fusionado: actualización de evidencia y estados.
- PR #157 cerrado como supersedido por #158.

### Calendario de aceptación
- 14 de diciembre: prueba física Samsung Galaxy A05s: EQ diez bandas, playback/DJ, reconocimiento local en español sin fallback remoto, volumen físico, tono de confirmación, watchdog, teclado/viewport, instalación PWA y persistencia de INSTINTO.
- 15 de diciembre: objetivo de emitir RC después de que las pruebas físicas, regresión, CI post-merge y checklist resulten satisfactorios. La RC no autoriza publicación pública.


## Cierre de implementación y preparación de aceptación — 2026-12-13

### Cambios implementados e integrados en la rama oficial

- **HBG-03 — Code Tools:** PR #160 integrado en `ca8e7fddbe0d49720de80d6507d4aa4e4cae6f6b`. Las escrituras/eliminaciones ahora mantienen bloqueadas la concesión exacta y las filas de sesión OWNER/desarrollo durante la mutación del filesystem; una revocación concurrente se serializa y no puede adelantarse a una operación ya autorizada. La prueba DB-backed de concurrencia pasó. CI #1574 y Android #461 aprobaron el head del PR; post-merge CI #1580 y Android #467 SUCCESS. **Límite de seguridad:** ejecución arbitraria de comandos/scripts sigue deshabilitada hasta disponer de un runner aislado real; no se habilitó ejecución insegura.
- **HBG-04 — Auditoría/hardening:** PR #168 integrado en `e001a670b6d91d42b86270fbf3e4e0ff197999ec`. Sanitización de auditoría limitada por profundidad 8, máximo 256 nodos, 64 elementos por colección, 1.024 caracteres por string y 16 KB serializados; conserva redacción de secretos y marca truncamientos. CI #1598 / Android #477 SUCCESS; post-merge CI #1609 / Android #482 SUCCESS.
- **HBG-05 — HBG Core:** se conserva el cierre técnico registrado en la actualización anterior. PR #153 integrado en `a2b243be6c438176003cfb3775f6b45519b7531c`; post-merge CI #1556 y Android #443 SUCCESS. No se reabre por la regresión transversal pendiente de HBG-16.
- **HBG-08 — INSTINTO:** PR #181 integrado en `97c291fc4b3a78803495275d7347dcd3992604bb`. Exportación de backup completo validada y limitada a los mismos 10 MB que importación, evitando generar respaldos que la propia app no pueda restaurar. Pruebas de round-trip y exceso de tamaño aprobadas. CI #1633 / Android #496 SUCCESS; post-merge CI #1636 / Android #499 SUCCESS.
- **HBG-09 — TERMINADOR IA:** PR #172 integrado en `762c1f37f53e09415f1d3ce90949c499f8051ce3`. La visibilidad del módulo se centraliza y permanece denegada mientras OWNER no esté confirmado por el servidor o la sesión esté resolviéndose. Pruebas de estado desconocido, no-OWNER y OWNER confirmado aprobadas. CI #1616 / Android #483 SUCCESS; post-merge CI #1623 / Android #488 SUCCESS.
- **HBG-11 — Memoria/persistencia:** PR #158 integrado en `6e89839baf42f2545bb1acb6fa6f073e90cbfe1a`. HBG Core expone backup/restauración versionada, merge aditivo por revisión, tombstones, validación de esquema y límites de tamaño/claves. CI #1568 y Android #455 SUCCESS en el head del PR.
- **HBG-12 — Registry:** PR #163 integrado en `cce058fb24b231a06e9ec410497e8bb1dd2de40f`. El registro público ya no revela HBG Authority ni TERMINADOR IA; el registro completo sigue protegido por `universe.registry.read`. Pruebas HTTP con sesión real: acceso público, usuario denegado y OWNER autorizado. CI #1581 / Android #468 SUCCESS; post-merge CI #1591 / Android #475 SUCCESS.
- **HBG-16 — E2E/regresión:** PR #178 integrado en `b16db640d50d13a66ec4987d93af51b02567fb5d`. Se añadió recorrido HTTP real por Express para sesión OWNER, sesión de desarrollo, concesión exacta, write/read, revocación, denegación de delete y nueva concesión para delete. CI #1627: 60 pruebas API y 349 pruebas de aplicación, cero fallos y cero omitidas; Android #490 SUCCESS. La prueba cubre integración API/servidor, no reemplaza aceptación UI/browser/dispositivo.
- **HBG-17 — Build candidato:** PR #186 integrado en `b5a3b7beda8e1e75fd57259d25401e4a58190f7f`. CI #1643 y Android #506 SUCCESS en el head del PR; post-merge CI #1644 y Android #507 SUCCESS sobre el commit integrado. Los workflows producen artefactos inmutables de PWA y Android desde el mismo SHA, con BUILD-INFO y SHA-256 verificado.
  - PWA: `universo-hbg-pwa-b5a3b7beda8e1e75fd57259d25401e4a58190f7f`, 317.895 bytes.
  - Android debug APK: `universo-hbg-android-debug-b5a3b7beda8e1e75fd57259d25401e4a58190f7f`, 2.621.589 bytes.
  - Bundle unificado PWA + APK: `universo-hbg-candidate-b5a3b7beda8e1e75fd57259d25401e4a58190f7f`, 2.878.457 bytes.
  - Estos artefactos son candidatos instalables para aceptación, no una RC certificada ni una publicación pública.

### Matriz de pruebas físicas preparada

- PR #185 integrado en `6c8094789b3d7452295914cb86068304e8877a1b`.
- Documento operativo: `docs/checkpoints/PRUEBAS_FISICAS_UNIVERSO_HBG_2026-12-14.md`.
- Incluye Samsung Galaxy A05s: EQ 10 bandas, reproducción/Auto DJ, reconocimiento local español sin fallback remoto, controles de volumen, tono/watchdog, HBG Core/INSTINTO, backup, Terminador/Authority, PWA offline, Android y criterios de salida RC.
- Todos los resultados permanecen PENDIENTES hasta ejecución física el 14 de diciembre.

### Estado de salida de los 18 puntos

1. HBG-01 Authority: integrado; la revisión adversarial/global sigue dentro de hardening.
2. HBG-02 Mediador IA: integrado; validación transversal restante en HBG-16.
3. HBG-03 Code Tools: filesystem autorizado endurecido y probado; ejecución de comandos sigue bloqueada hasta runner aislado.
4. HBG-04 Auditoría/hardening: hardening de metadatos integrado; auditoría adversarial/global sigue pendiente.
5. HBG-05 HBG Core: CERRADO técnicamente.
6. HBG-06 VIBRA reproducción/DJ: implementación y tests automatizados integrados; aceptación auditiva/dispositivo pendiente.
7. HBG-07 VIBRA EQ: contrato de diez bandas y tests integrados; escucha física/persistencia/reset pendientes.
8. HBG-08 INSTINTO: backup export/import y límites integrados; aceptación de UI/dispositivo pendiente.
9. HBG-09 TERMINADOR IA: guard backend y gate UI OWNER integrados; recorrido físico/UI OWNER pendiente.
10. HBG-10 Voz/comandos: implementación local y tests integrados; pruebas físicas de español offline, volumen, tono y watchdog pendientes.
11. HBG-11 Memoria/persistencia: backup versionado/restauración aditiva integrado y probado.
12. HBG-12 Registry: integración y separación público/privado integradas y probadas.
13. HBG-13 Navegación/UX: cambios de UX integrados; aceptación funcional transversal pendiente.
14. HBG-14 PWA: build/offline y artefacto candidato integrados; instalación/actualización/offline físico pendiente.
15. HBG-15 Android: APK candidato integrado; aceptación en Samsung pendiente.
16. HBG-16 E2E/regresión: cobertura API real integrada; falta aceptación completa browser/UI/dispositivo y regresión física.
17. HBG-17 RC: empaquetado PWA+APK y checksums integrados; la RC final se emite después de pruebas físicas y correcciones.
18. HBG-18 Publicación: NO INICIADO. No hay autorización OWNER para publicar ni desplegar producción.

### Secuencia final
- 14 de diciembre: ejecutar la matriz física, registrar PASS/FAIL/BLOCKED, corregir defectos y repetir regresión.
- 15 de diciembre: generar la RC final desde un SHA integrado con CI + Android SUCCESS y pruebas físicas críticas aprobadas.
- No publicar producción sin autorización OWNER expresa.


---

## Actualización verificada — 2026-12-13 (HBG-16 browser E2E y candidato integrado)

Esta actualización prevalece sobre los estados anteriores de HBG-16/HBG-17 cuando describan el browser E2E como pendiente de implementación.

### Integración HBG-16
- PR #190 integrado por squash en la rama oficial.
- Commit oficial resultante: `cb64a8916d608e337cfb347a1165b2b9163eb29a`.
- El PR incorporó:
  - Suite Playwright/Chromium de navegador sobre el build PWA de producción, con API remota deshabilitada.
  - Cobertura de seis viewports: 320×640, 360×800, 412×915, 768×1024, 1024×768 y 1366×768.
  - Navegación landing → INSTINTO → landing, landing → VIBRA → landing y apertura/cierre de HBG CORE.
  - Verificación de que TERMINADOR no aparezca en la UI pública, ausencia de overflow horizontal en landing y ausencia de excepciones JS no capturadas.
  - Runner CI fijado en Ubuntu 24.04, compatible con Playwright 1.57.0.
  - Corrección responsive: la fila superior de `.hbg-shell` toma la altura intrínseca del topbar con controles de voz envueltos; evita que el topbar invada el área de contenido en tablet horizontal y escritorio.
- CI pre-merge del SHA `054fdc60823106aefa37a1fc72a3570ed5110f78`: SUCCESS (run 49121915242).
- Android pre-merge del mismo SHA: SUCCESS (run 49121915257).
- CI post-merge del commit oficial `cb64a8916d608e337cfb347a1165b2b9163eb29a`: SUCCESS (run 49122239259).
- Android post-merge del mismo commit oficial: SUCCESS (run 49122239346).
- Los seis recorridos de navegador pasaron. Esto acredita viewport/browser E2E automatizado, no aceptación física de batería, temperatura, audio, micrófono ni rendimiento en equipos reales.

### Artefactos del commit oficial
- Artefacto unificado descargable: `universo-hbg-candidate-cb64a8916d608e337cfb347a1165b2b9163eb29a`, artifact ID `16679956281`.
- APK Android debug: `universo-hbg-android-debug-cb64a8916d608e337cfb347a1165b2b9163eb29a`, artifact ID `16679916229`.
- El ZIP unificado contiene `Universo-HBG-Android-debug.apk`, `Universo-HBG-PWA.tar.gz`, `BUILD-INFO.txt` y `SHA256SUMS.txt`.
- SHA-256 APK: `4c00026be8efe87c707b853d4892cdebd925007a7aa0fc4180cf8431d48e3723`.
- SHA-256 PWA: `ad81dddb7e3ab814836c090569f674ddb2cca33eac04c8f5a711c9115eb75113`.
- SHA-256 del ZIP unificado descargado: `d9f678f597e145e77799fb45b8c7ffdd319ac32ca1ee13a70edbdfc57ea81161`.
- Checksums internos verificados contra los binarios del ZIP; el APK se identificó como paquete Android válido y el archivo PWA pasó la prueba de integridad del tar.
- Configuración del candidato: Local-first; API remota deshabilitada; APK debug instalable para pruebas, no APK release firmado para publicación.

### Estado actualizado de continuidad
- HBG-16: suite browser/viewport automatizada integrada y VALIDADA en CI; permanece EN CURSO para aceptación transversal de UI/OWNER, recorridos funcionales más amplios y regresión física posterior.
- HBG-17: candidato PWA + Android debug generado desde el mismo commit oficial y checksums verificados; sigue siendo candidato de pruebas, no RC final certificada hasta completar pruebas físicas y correcciones.
- HBG-14: build PWA y comprobaciones automatizadas validadas; instalación, actualización y comportamiento offline físico siguen pendientes.
- HBG-15: APK debug generado y compilación/tests Android CI validados; instalación y aceptación en Samsung Galaxy A05s y otros perfiles físicos siguen pendientes.
- LOW-01, MID-01, HIGH-01 y REF-01: continúan PENDIENTES de evidencia física. Los viewports automatizados no sustituyen esa cobertura.
- HBG-03: ejecución arbitraria de comandos sigue bloqueada hasta disponer de runner realmente aislado.
- HBG-18: NO INICIADO; no hay autorización para publicar ni desplegar producción.

### Próxima acción
Continuar HBG-16 con cobertura browser de recorridos transversales restantes y revisión UI/OWNER, sin declarar aceptación física. Mantener el candidato del commit `cb64a8916d608e337cfb347a1165b2b9163eb29a` como base de pruebas hasta que las pruebas físicas del OWNER generen hallazgos. No iniciar HBG-18 sin autorización expresa.


---

## Actualización verificada — 2026-12-13 (HBG-16 overflow de módulos)

- PR #192 integrado por squash en la rama oficial; commit: `fc35f83ce74062698a4fef2ae76219be6acf4935`.
- Se amplió la suite Playwright para medir overflow horizontal en el documento y en el panel principal no solo en landing, sino también después de abrir INSTINTO, VIBRA y HBG CORE, en cada uno de los seis viewports.
- CI pre-merge run `49123450056`: SUCCESS; Android pre-merge run `49123450037`: SUCCESS.
- CI post-merge del commit oficial `fc35f83ce74062698a4fef2ae76219be6acf4935`: SUCCESS (run `49123788205`).
- Android post-merge del mismo commit: SUCCESS (run `49123788149`).
- Se generó un candidato unificado nuevo desde ese commit: artifact ID `16679684297`; APK separado artifact ID `16680710176`.
- SHA-256 ZIP unificado: `b2d02ffd5e79ddb93e980806a2aef5c7d52e6d2d8aeb67db7a8a6da3d003f8c7`.
- SHA-256 APK: `bd04e7d1d4dbcf5e62c76f78d325fdce5e2b99b3e75995bfe96d035202052eb5`.
- SHA-256 PWA: `beabb7cd300a8d3a1599ea5095ff47141828dadd7d48b63836ae94677874d3fb`.
- Los checksums internos del paquete se verificaron correctamente; el APK se identificó como paquete Android válido y el archivo PWA superó la comprobación de integridad del tar.
- Este candidato sustituye al candidato anterior `cb64a891...` como artefacto de pruebas más reciente. Sigue siendo APK debug y PWA Local-first con API remota deshabilitada.
- HBG-16 permanece EN CURSO: la cobertura browser automatizada ampliada está validada; aceptación OWNER, pruebas físicas y recorridos adicionales transversales siguen pendientes.
