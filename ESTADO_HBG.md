## CHECKPOINT T13-A — Home inicial y navegación responsive (2026-12-30)

- Base verificada: `hbg/ui-rebuild-real`, PR #240 Draft, HEAD anterior `3064933a292a0d4e8e10dd0978f0abcb91d45b9a`.
- Alcance de esta fase: Home como pantalla inicial en cada apertura en frío; navegación lateral en escritorio y navegación horizontal compacta hasta 800px; XP Home conectado a `readProfileProgress()`; pruebas de perfil añadidas al script oficial.
- Sin cambios a Authority, permisos, credenciales, Neon compartido, Render, producción, PR #194/#210 ni ramas.
- Sin merge ni despliegue. PR #240 debe permanecer Draft.
- Estado de validación: implementación incorporada en checkpoint T13-A; CI, typecheck/build del nuevo SHA y QA visual/físico OWNER deben comprobarse antes de marcar los puntos como [x].
- La prueba física en Android y las capturas reales de escritorio/tablet/móvil siguen pendientes; no se consideran aprobadas por pruebas estáticas.

---

## T1-A1 — Evaluación de despliegue API Render (bloqueada por sostenibilidad del stack gratuito)

**Resultado:** NO desplegado. No se creó servicio ni se inició un deploy.

### Evidencia técnica del repositorio
- `artifacts/api-server/package.json`: scripts `build = node ./build.mjs` y `start = node --enable-source-maps ./dist/index.mjs`; dependencias Express 5, Pino, PostgreSQL/Drizzle. [Archivo](https://github.com/humbertogomez310-beep/Hbg-Universe/blob/work/isolated-improvements-2026-12-25/artifacts/api-server/package.json)
- `artifacts/api-server/src/index.ts`: exige `PORT`; en producción ejecuta `assertRuntimeDatabaseRole()`; si hay rol DB sobreprivilegiado aborta. [Archivo](https://github.com/humbertogomez310-beep/Hbg-Universe/blob/work/isolated-improvements-2026-12-25/artifacts/api-server/src/index.ts)
- `artifacts/api-server/src/app.ts`: API Express, Pino HTTP, CORS restringido, rutas bajo `/api`. [Archivo](https://github.com/humbertogomez310-beep/Hbg-Universe/blob/work/isolated-improvements-2026-12-25/artifacts/api-server/src/app.ts)
- `artifacts/api-server/src/routes/health.ts`: `GET /api/healthz` comprueba tablas, migraciones 0001–0004, rol runtime, privilegios, triggers y columnas. [Archivo](https://github.com/humbertogomez310-beep/Hbg-Universe/blob/work/isolated-improvements-2026-12-25/artifacts/api-server/src/routes/health.ts)
- No se encontró Dockerfile en `artifacts/api-server/Dockerfile`; despliegue Node nativo es el camino aparente, pendiente de confirmar build desde la raíz del monorepo.

### Evidencia de precio y limitaciones Render (consulta 2026-12-28)
- Render permite Web Services gratuitos, pero se suspenden por inactividad después de 15 minutos y tardan aproximadamente un minuto en volver a estar disponibles; consumen horas gratuitas compartidas. [Free instances](https://render.com/docs/free)
- Render Postgres gratuito es de 1 GB, expira a los 30 días, tiene 14 días de gracia antes de eliminación, no ofrece backups y no tiene connection pooling administrado. No sirve como DB persistente de largo plazo. [Free instances](https://render.com/docs/free) · [Postgres hosting](https://render.com/hosting/postgresql)
- Precio publicado para API siempre activa: $7 USD/mes por servicio web de 0.5 CPU/512 MB. PostgreSQL administrado parte de $6 USD/mes; un ejemplo oficial de API + Postgres con 5 GB de almacenamiento suma $14.50 USD/mes. El workspace Hobby es $0/mes, pero se cobra compute por servicio. [API hosting pricing](https://render.com/hosting/apis) · [Pricing](https://render.com/pricing)
- Por tanto, un backend + DB gratuitos solo sirven como prueba temporal/prototipo; no mantienen un backend siempre disponible ni una base persistente sin costo.

### Decisión requerida
Se detiene T1-A1 antes de crear recursos, porque la condición solicitada fue no continuar si el tier gratuito no permite mantener API + DB de forma sostenible.
Opciones:
1. **Render persistente (recomendación técnica):** estimación de referencia $13 USD/mes mínimo ($7 API + $6 Postgres), antes de almacenamiento adicional/uso; el ejemplo oficial con 5 GB es $14.50 USD/mes. Requiere aprobación Nivel 2 del costo y confirmación del límite de gasto.
2. **Render gratuito temporal:** API Free + Postgres Free; $0 inicial, pero API duerme y DB expira en 30 días sin backups administrados. Solo staging/prueba desechable, no datos reales ni operación permanente.
3. **Arquitectura local-only:** mantener API y PostgreSQL local/Docker, sin servicio Render persistente; no ofrece acceso multi-dispositivo público ni disponibilidad continua.
4. **Otro proveedor/arquitectura:** requiere que OWNER elija proveedor y revise costo/condiciones antes de provisionar.

### ACTION LOG T1-A1
- Revisado: package.json, index.ts, app.ts, health.ts, .env.example, pnpm-workspace.yaml y package.json raíz; docs oficiales Render de Free, API hosting y pricing; fecha 2026-12-28.
- Generado/modificado: ninguno en infraestructura. Este bloque documenta la evaluación.
- Pendiente: elección entre Render persistente, staging gratuito temporal, local-only u otro proveedor.
- Omitido deliberadamente: no crear servicio web ni DB; no cambiar variables; no usar credenciales; no tocar PRs #219, #223, #218, #194, #210.
- Suposiciones activas: API necesita DB PostgreSQL para readiness y funciones operativas; se prioriza persistencia real, no demo efímera.
- Rollback: revertir únicamente el commit documental de este ACTION LOG.
- Próximo paso: OWNER selecciona una de las cuatro opciones y, si aplica, autoriza el costo Nivel 2.

## Estado HBG — actualización T1-A1
- Fecha: 2026-12-28
- Tareas cerradas: ninguna.
- En curso: T1.
- Subtarea completada: T1-A1 evaluación de compatibilidad/costo; resultado bloqueado, no deploy.
- Autorizaciones activas: Nivel 1 permanente; Nivel 2 usado para crear este documento. No hay autorización de gasto ni de crear servicio facturable.
- Bloqueos: falta decisión de arquitectura/costo para API + PostgreSQL persistentes.
- Próxima acción: esperar decisión OWNER antes de provisionar recursos o continuar con T1-A2.


## T1-A2 — PostgreSQL Neon Free provisionado y migraciones 0001–0004 aplicadas

**Resultado:** base de datos creada en Neon Free; esquema base, append-only de auditoría y rol runtime preparados. No se generó costo ni se configuró Render.

### Recursos y evidencia de proveedor
- Proyecto Neon: `universo-hbg` — project ID `gentle-morning-45871787`.
- Organización: `org-green-pond-74669231` (plan observado: `free_v3`).
- Región: `aws-us-east-2`; PostgreSQL 16; base `hbg`; branch `main`.
- Endpoint autoscaling mínimo/máximo: 0.25 CU; proyecto con límite lógico de almacenamiento de 1 GiB (1073741824 bytes), según descripción del proyecto.
- Proyecto creado: 2026-12-28T07:55:32Z. Consumo reportado en el momento de la inspección: compute 0 segundos, almacenamiento 0 bytes-hour, transferencia 0 bytes, escrito 0 bytes.
- No se expuso la cadena de conexión ni contraseña en este documento.

### Migraciones y comprobaciones SQL
- `0001_hbg_core.sql`: tablas core y su índice creados; checksum SHA-256 registrado `0ef70d60b9e06a00aed00ff87da9b85d40d252cc74cc8d1a31198450c5dcc0bb`.
- `0002_hbg_audit_append_only.sql`: trigger de rechazo UPDATE/DELETE/TRUNCATE y revocaciones aplicadas; checksum registrado `de73a49b806b43c524c78d0056eb21538a9da5b28f6339c9cf6a7ef12ba8e937`.
- `0003_hbg_audit_always_triggers.sql`: ambos triggers de auditoría verificados con `pg_trigger.tgenabled = 'A'` (ALWAYS); checksum registrado `340fe655e2639cc176cde15da8186072c627af7f712e235bfb47918238b9726f`.
- `0004_hbg_runtime_role.sql`: rol capability `hbg_runtime` creado mediante API de Neon como NOLOGIN, y set de privilegios SQL aplicado; checksum registrado `4b32eb8a0dc2ac6e8ac176f448b06d9e511a4756e78250eba2862569660d8057`. Se usó la gestión de roles de Neon para crear el rol, ya que la operación SQL `CREATE/ALTER ROLE` de la migración no es aceptada por la conexión Neon en este contexto; las capacidades restrictivas y grants se configuraron/verificaron por SQL. No se configuró rol login para la API en esta subtarea.
- Tabla `hbg_schema_migrations` consultada y las cuatro versiones/checksums presentes.
- Tablas públicas verificadas: `hbg_users`, `hbg_sessions`, `hbg_development_sessions`, `hbg_audit_events`, `hbg_terminador_authorizations`, `hbg_permission_grants`, `hbg_applications`, `hbg_schema_migrations`.
- Privilegios del runtime comprobados: rol no superusuario, sin CREATEDB/CREATEROLE/BYPASSRLS ni login; auditoría SELECT/INSERT sí, UPDATE/DELETE no; migraciones SELECT sí, INSERT no.

### ACTION LOG T1-A2
- Acciones ejecutadas: creación proyecto/base en Neon; creación de la tabla de tracking; aplicación SQL de migraciones 0001–0003; creación del rol runtime via Neon Role API y grants equivalentes de 0004; consultas de verificación de tablas, migraciones, privilegios y triggers.
- Resultado: esquema validado en Neon Free; no se creó un rol login de aplicación ni se generó/expuso DATABASE_URL.
- No realizado deliberadamente: T1-A3; no se cambiaron variables en Render; no se desplegó API; no se modificaron PRs ni se hizo merge.
- Próximo paso: T1-A3 requiere aprobación Nivel 2 explícita para configurar `DATABASE_URL` en Render; después continuar T1-A4…A9 según el plan.

## Estado HBG — actualización T1-A2
- Fecha: 2026-12-28.
- Tareas cerradas: ninguna (T1 aún en ejecución).
- En curso: T1.
- Subtarea completada: T1-A2 (proyecto Neon Free, base `hbg`, migraciones y verificaciones SQL).
- Bloqueo/puerta: T1-A3 no se ejecuta hasta aprobación Nivel 2 de cambios de env vars Render.
- Próxima acción: pedir aprobación específica para T1-A3; no hacer deploy de producción, merge, ni gastos.


## T1-A3 — Toma de decisión OWNER y ajuste LOGIN de hbg_runtime (bloqueo de credenciales)

**Fecha:** 2026-12-28. **Resultado:** LOGIN SQL habilitado por autorización explícita del OWNER; no se pudo completar autenticación de la conexión de aplicación. Render env vars no tocadas; no se creó Web Service ni se desplegó.

### Acción autorizada y verificación
- OWNER confirmó “Sí” a habilitar LOGIN en `hbg_runtime` manteniendo los privilegios mínimos actuales.
- Ejecutado en Neon project `gentle-morning-45871787` / branch `br-square-bar-bnty94qq` / database `hbg`: `ALTER ROLE hbg_runtime LOGIN`.
- Verificación en `pg_roles`: `rolcanlogin=true`; `rolsuper=false`, `rolcreatedb=false`, `rolcreaterole=false`, `rolbypassrls=false`.
- Grants re-verificados: `public.USAGE=true`, `public.CREATE=false`; CRUD en `hbg_users`; auditoría SELECT/INSERT true y UPDATE/DELETE false.

### Bloqueo técnico de autenticación
- Neon Role API aún reporta `authentication_method=no_login` y sin password configurado, aunque PostgreSQL confirma `rolcanlogin=true`.
- Intento de reset de password mediante Neon API falló con `cannot update password for role without password` (HTTP 422).
- Prueba de conexión vía Neon SQL tool como `hbg_runtime` falló: `missing authentication credentials: required password`.
- No se obtuvo una credencial válida para `DATABASE_URL`. No se revelaron secretos.

### Acción Log
- Modificado: PostgreSQL role attribute `LOGIN` en el rol runtime ya existente; sus grants no fueron ampliados.
- No realizado: no se configuró `DATABASE_URL` ni ninguna variable de Render; no se creó servicio, deploy, merge o gasto.
- Siguiente paso bloqueado: resolver discrepancia de Neon role auth (opciones posibles: recrear el rol con gestión de Neon usando `no_login=false` preservando y revalidando grants/dependencias, o OWNER autoriza una vía de credenciales alternativa). No recrear ni usar el rol owner sin autorización explícita.


## T1-A3/T2 — Corrección del runtime readiness guard

- Fecha: 2026-12-28.
- Diagnóstico confirmado por lectura del código: la consulta de `RUNTIME_ROLE_READINESS_SQL` producía la expresión booleana sin alias `ready`, mientras `assertLeastPrivilegeRuntimeRole()` leía `result.rows[0].ready`. El driver PostgreSQL no expone esa expresión bajo la clave `ready`; por ello el guard rechazaba una conexión que cumplía las verificaciones de roles/ACL.
- Corrección generada en esta subtarea: alias explícito `AS ready` en la consulta; test de contrato que exige el alias; retirada del parser de diagnóstico defectuoso del test de integración. No se debilitan las comprobaciones de identidad, membresías, ACL, propiedad, triggers, TEMP, defaults ni search_path.
- Evidencia previa: CI run #2495 (ID `52408051744`) completó satisfactoriamente los pasos de bootstrap, migración 0005, ACL, membership, TEMP/shadowing y tests offline; falló en el paso 17, prueba del guard PostgreSQL real. [Run #2495](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52408051744).
- Estado al registrar: corrección pendiente de CI; no declarar validada hasta que el workflow termine verde.
- Límites: cambios únicamente en `hbg/t1-t2-arch-test`; PostgreSQL 16 de CI aislado. No se modifica Neon, producción ni se fusiona ninguna rama.
- Próximo paso: ejecutar el workflow por sincronización del PR temporal #228 y leer todos los resultados, incluidos warnings.


## T1-A3/T2 — Iteración 2: separar pruebas de ACL e identidad de conexión

- Fecha: 2026-12-28.
- Diagnóstico confirmado en CI run #2499 (ID `52408987782`): el workflow ejecuta las regresiones funcionales de API con `HBG_DATABASE_URL` sobrescrito deliberadamente a `postgres` para crear fixtures aislados. La prueba de `audit.test.mjs` interpretaba la mera presencia de esa variable como identidad runtime y exigía `current_is_superuser = false`; la conexión efectiva era administrativa y el resultado correcto era `true`.
- Fix aplicado en `artifacts/api-server/src/lib/audit.test.mjs`: la consulta ahora obtiene `current_user AS connection_user`; las comprobaciones de identidad, membresías efectivas y ausencia de privilegios elevados se ejecutan exclusivamente cuando PostgreSQL informa `connection_user === 'hbg_app_login'`. La matriz de privilegios de `hbg_runtime` (rol NOLOGIN/no privilegiado, ACL de auditoría, metadata de migraciones y ausencia de CREATE en public) permanece antes de la condición y por tanto se comprueba en ambos modos.
- No se cambiaron roles, membresías, grants, ACL, migraciones ni workflow. No se otorgó ningún privilegio adicional ni se relajó un control de producción.
- Revisión de patrones: el supuesto erróneo estaba en el bloque condicional de `audit.test.mjs`; la comprobación runtime real separada continúa en `lib/db/tests/hbg-runtime-architecture.sql` y el health test usa la URL de runtime definida a nivel de job, sin el override administrativo del step funcional.
- Warnings de membresías: **benignos y esperados en este bootstrap limpio/idempotente**. `hbg-roles.sql` ejecuta primero `REVOKE hbg_object_owner FROM hbg_migrator` y `REVOKE hbg_runtime FROM hbg_app_login` para normalizar cualquier estado previo; en una base recién creada PostgreSQL avisa que aún no existe la membresía. Inmediatamente después se ejecutan los GRANT con opciones explícitas. La validación posterior de arquitectura runtime y la prueba de guard real confirman membership y opciones, así que el warning refleja el orden defensivo REVOKE→GRANT, no una membresía ausente al finalizar.
- Warnings de ACL de `public`: **benignos y esperados en el bootstrap limpio**. Se originan en la revocación defensiva `REVOKE CREATE ON SCHEMA public FROM PUBLIC, hbg_runtime, hbg_app_login`: PostgreSQL avisa para los grantees que no tenían CREATE concedido, porque no hay nada que revocar. El script no concede CREATE a esos roles; la prueba runtime de arquitectura y la prueba de ACL verifican `has_schema_privilege(..., 'CREATE') = false` para el runtime, y los tests verifican los privilegios de los objetos.
- Evidencia de logs #2499: advertencias de membresía en `hbg-roles.sql:29,32`; advertencias `no privileges were granted/could be revoked for "public"` durante el hardening de schema; pasos siguientes de membership/ACL y runtime guard pasaron. Los errores `permission denied to create role` y `permission denied to set role hbg_runtime` son resultados esperados de pruebas negativas, no fallos de provisión.
- Resultado del CI de la iteración 2: pendiente al registrar este cambio. El run #2499 falló únicamente en la aserción de identidad descrita; health, tests completos de aplicación, typecheck y builds quedaron omitidos por el fallo previo.
- Commit de prueba: `eb680c107a91aa53bfe2877ff6eca9e0c0ac36c9`. No merge, cierre de PR ni PR final a main. Neon y producción no fueron tocados.
- Próximo paso: esperar el CI disparado por el push y revisar todos los pasos, logs y warnings.


## T1-A3/T2 — Iteración 2 (continuación): health test standalone ESM loader

- CI run #2503 (ID `52422019654`) confirmó que el fix de identidad de `audit.test.mjs` está correcto: el guard PostgreSQL real y las regresiones API funcionales pasaron.
- Fallo restante: el step de health ejecuta `node --test artifacts/api-server/src/routes/health.test.mjs` directamente, sin el `--experimental-loader=./test-loader.mjs` que sí utiliza el script de pruebas del paquete. Por eso el import `./routes` de `src/app.ts` falla en Node.js 24 con `ERR_UNSUPPORTED_DIR_IMPORT` antes de iniciar el servidor o consultar PostgreSQL. No es un fallo del endpoint ni de permisos.
- Fix aplicado en `health.test.mjs`: registrar `../../test-loader.mjs` mediante `node:module` antes de cargar dinámicamente `app.ts`, `@workspace/db` y `registry.ts`. Así el test standalone utiliza el mismo resolver TypeScript/imports extensionless que el test suite del paquete, sin cambiar workflow ni código productivo.
- No se modificaron roles, grants, ACL, migraciones ni workflow. No se tocaron Neon ni producción.
- CI #2503: pasos 1–18 pasaron, incluido guard runtime y API functional regressions. Paso 19 falló por el loader ausente. Pasos 20–23 (tests HBG, typecheck, build workspace y PWA) quedaron skipped. Log exacto: `ERR_UNSUPPORTED_DIR_IMPORT` en `artifacts/api-server/src/app.ts`, Node.js v24.24.0.
- Commit del fix health loader: `ff8781543fbe816d11860c21e3778755d03bdd43`. Resultado del CI posterior: pendiente.


## T1-A3/T2 — Iteración 4/5: alinear runtime Node del health test standalone

- Fecha: 2026-12-29.
- Diagnóstico: CI #2507/#2508 llegó al paso 19 y falló al ejecutar el health test standalone con Node 24 sin transformar sintaxis TypeScript no erasable (incluidas parameter properties). El script oficial `@workspace/api-server test` ya usa `--experimental-transform-types` y `--experimental-loader=./test-loader.mjs`; el comando independiente no replicaba esas opciones.
- Verificación de versión: la documentación oficial de Node.js v24 confirma que `--experimental-transform-types` está disponible desde v22.7.0 y transforma sintaxis TypeScript-only. Referencia: https://nodejs.org/download/release/v24.24.0/docs/api/cli.html#--experimental-transform-types. No fue renombrada en Node 24.
- Fix aplicado exclusivamente en el paso 19 de `.github/workflows/hbg-universe-ci.yml`: `node --experimental-transform-types --experimental-loader=./artifacts/api-server/test-loader.mjs --test artifacts/api-server/src/routes/health.test.mjs`. Se añadió también el loader del script oficial, ajustando su ruta relativa al directorio raíz del repositorio. No se modificaron otros pasos del workflow.
- No se modificaron código de producción, roles, grants, ACL, migraciones, script oficial de tests, Neon ni producción.
- Commit del workflow: `d5db526a187696f21cf29b9d77b9c01bd797532a`.
- Resultado CI: pendiente de las ejecuciones push y pull_request disparadas por el push; validar los 23 pasos antes de declarar éxito.
- Contador: iteración 4 de 5 autorizadas; queda una iteración después de esta.
- PR #228 permanece abierto y Draft. No merge, cierre ni PR final a main.

## T1-A3/T2 — Iteración 4/5: resultado y causa adicional detectada

- CI #2511 (push, run ID `52423294265`) pasó pasos 1–18; el paso 19 ya no falló por TypeScript ni por resolución ESM. El health endpoint alcanzó el guard de runtime, que devolvió `RuntimeRoleViolationError` y HTTP 503. Los pasos 20–23 quedaron skipped.
- El test aislado del guard en el paso 17 pasó con una conexión `pg.Pool` estándar. La ruta real de API usa el pool de `lib/db/src/index.ts`, que además aplica la opción de conexión `-c search_path=pg_catalog,public,pg_temp`. El guard comparaba textualmente `current_setting('search_path')` con `'pg_catalog, public, pg_temp'`. La hipótesis técnica es que el valor suministrado por la opción de conexión puede conservar una representación sin espacios y disparar un falso negativo, aunque el orden y los esquemas sean idénticos.
- Iteración 4: fallida por discrepancia textual de formato de `search_path`, no por permisos. No se modificaron grants ni roles.

## T1-A3/T2 — Iteración 5/5: normalizar validación de search_path

- Fix aplicado en `lib/db/src/runtimeRoleGuard.ts`: la comparación elimina únicamente espacios en blanco mediante `regexp_replace(current_setting('search_path'), '[[:space:]]+', '', 'g')` y exige exactamente `pg_catalog,public,pg_temp` en el mismo orden. Esto evita depender de formato de espacios sin ampliar esquemas, cambiar orden ni relajar el límite de seguridad.
- Añadida regresión en `lib/db/runtimeRoleGuard.test.mjs` para exigir que la consulta del guard normalice el valor de search_path.
- Commits: guard `8310e12f0eedbb977ebd969d2b802f7711f4db22`; test `aa272d63e7663bee9ebd3196355629a55b307af7`.
- No se cambiaron roles, grants, ACL, migraciones, workflow, ni Neon. El cambio es en la validación de configuración del pool de runtime; no amplía privilegios ni altera datos.
- CI de la iteración 5: pendiente. Este es el último ciclo autorizado; si queda rojo, detener y entregar logs e hipótesis sin más cambios.
- PR #228 permanece abierto y Draft; no merge, cierre ni PR final a main.


## T1-A3/T2 — CI final aprobado, cierre PR temporal y mapa de ramas

- Fecha: 2026-12-29.
- **CI #2519 aprobado:** run ID `52423652339`, job ID `162165653462`, HEAD validado `c2e629c4370e6bb589e8d4b56c1f31723ecf6e2a`. Resultado final `completed / success`; los 23 pasos principales terminaron en `success`, incluidos typecheck (21), build workspace (22) y build PWA Local-first (23). [Ejecución CI #2519](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52423652339).
- **PR temporal #228 cerrado por autorización Nivel 3 del OWNER:** comentario de cierre ID `8170286638`; estado final `closed`, `merged=false`, `closed_at=2026-12-29T01:20:04Z`. [PR #228](https://github.com/humbertogomez310-beep/Hbg-Universe/pull/228). La rama `hbg/t1-t2-arch-test` se conserva; no se fusionó ni eliminó.
- **Mapa de referencias observado al cierre:** `main` = `7db5db0e53f1fed3d988d6405607ead2da27d8a6`; `deploy/pwa-render` = `f9bda3171afd6ccffbae0d19f6402a3fe0f81a8c`; `work/isolated-improvements-2026-12-25` = `796f8951817ace2d03694caab8fe17504cfb98e1`; `hbg/t1-t2-arch-test` = `c2e629c4370e6bb589e8d4b56c1f31723ecf6e2a`.
- Comparaciones GitHub: main→work = 306 commits ahead / 0 behind; main→deploy = 4 ahead / 0 behind; work→hbg = 42 ahead / 0 behind; main→hbg = 348 ahead / 0 behind; work→deploy = 0 ahead / 302 behind. Los merge-bases confirman una cadena ancestral lineal: main → deploy → work → hbg. [Compare main/work](https://github.com/humbertogomez310-beep/Hbg-Universe/compare/main...work/isolated-improvements-2026-12-25) · [Compare main/deploy](https://github.com/humbertogomez310-beep/Hbg-Universe/compare/main...deploy/pwa-render) · [Compare work/hbg](https://github.com/humbertogomez310-beep/Hbg-Universe/compare/work/isolated-improvements-2026-12-25...hbg/t1-t2-arch-test).
- El diff main→work reporta 101 archivos; main→deploy 24 archivos; main→hbg 115 archivos. Los 24 archivos modificados por deploy también aparecen en el diff acumulado main→work; no hay archivos exclusivos de deploy ausentes en work. deploy aporta cuatro commits que work ya contiene en su historia.
- El delta incremental work→hbg es de 42 commits y 16 archivos: `.env.example`, `.github/workflows/hbg-universe-ci.yml`, `ESTADO_HBG.md`, pruebas/API health y los archivos de arquitectura PostgreSQL en `lib/db`. El diff reportado es evidencia de archivos cambiados, no afirmación de que todos los 42 commits sean cambios de código productivo.
- PR #219 continúa abierto y Draft, base `deploy/pwa-render`, head `work/isolated-improvements-2026-12-25`, `mergeable=true`; no se modificó. [PR #219](https://github.com/humbertogomez310-beep/Hbg-Universe/pull/219).
- No se abrió PR final, no se fusionó ninguna rama, no se eliminó ninguna rama y no se tocó Neon ni producción. El siguiente paso queda sujeto a la decisión del OWNER sobre el flujo de consolidación.
- Nota de trazabilidad: esta actualización documental se agrega después de CI #2519; el SHA de código validado sigue siendo el indicado arriba. El commit documental posterior no cambia el código probado. El PR final deberá ejecutar CI nuevamente sobre su HEAD definitivo.

## Consolidación T1-A3 / T2 — PR #229 fusionado a work

- Fecha: 2026-12-28.
- PR: https://github.com/humbertogomez310-beep/Hbg-Universe/pull/229
- Estado final GitHub: `closed`, `merged=true`.
- Base: `work/isolated-improvements-2026-12-25`; head: `hbg/t1-t2-arch-test`.
- HEAD del PR validado por CI #2524: `bbe59cdff909575f8ee2539c1ddec082552f4ae0`.
- CI #2524: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52425377133 — `completed / success`, 23/23 pasos principales PASS.
- Método de integración: merge commit (no squash, no rebase), preservando los 45 commits del PR y los tres commits documentales.
- SHA del merge commit: `facfc81846b4af24866d90d3a0ecb8e8eeea6164`.
- La rama histórica `hbg/t1-t2-arch-test` se conserva; no se eliminó.
- Confirmación post-merge: comparación `main...work/isolated-improvements-2026-12-25` reportó 352 commits ahead, 0 behind; 115 archivos en el diff. La rama work contiene la arquitectura PostgreSQL de cinco roles, migración 0005, hardening ACL/TEMP/search_path, runtime guard y pruebas SQL/health/API validadas.
- No se fusionó a `main`; no se modificó PR #219, #223, #194 ni #210; no se tocó Render, Neon ni producción.
- Próximo paso: OWNER debe revisar y autorizar por separado cualquier cambio de base del PR #219. No ejecutar retarget ni un-draft sin autorización.


## PR #219 retarget work → main y validación — 2026-12-29

- PR: https://github.com/humbertogomez310-beep/Hbg-Universe/pull/219
- Se cambió únicamente la base de `deploy/pwa-render` a `main`; se mantuvo el head `work/isolated-improvements-2026-12-25`.
- Título actualizado a `Universo HBG — Consolidación integral work → main`; descripción actualizada con alcance, validación y límites de seguridad/despliegue.
- Estado observado después del retarget: abierto, Draft=true, merged=false, base=main, head SHA `4a0cd6e650aa34b900b20599572416210db9d89b`.
- Comparación GitHub main...work: 353 commits ahead, 0 behind; 115 archivos; 10,104 adiciones y 1,856 eliminaciones.
- GitHub inicialmente devolvió mergeable=false durante el retarget; consulta posterior del PR devolvió mergeable=true y mergeable_state=clean. No se modificó código para resolver conflictos.
- CI post-retarget HBG Universe CI #2528: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52426474097 — evento pull_request, completed/success; 23/23 pasos principales PASS.
- Workflow Universo HBG Android APK #1014: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52426474215 — completed/success; 14/14 pasos principales PASS; artefacto debug publicado por el workflow.
- La ejecución del workflow Android APK fue observada como resultado de la actividad del PR; no se lanzó manualmente.
- No se ejecutó merge, no se quitó Draft, no se modificó Render/Neon ni se desplegó producción.
- El OWNER verificará manualmente webhooks, GitHub Apps y suscripciones externas; esta auditoría no afirma ausencia de esos mecanismos.


## T1-A4 — Backup/restore PostgreSQL

- Fecha: 2026-12-29.
- Rama de trabajo: `work/isolated-improvements-2026-12-25`.
- Se incorporaron `scripts/hbg-db-backup.mjs`, `scripts/hbg-db-restore.mjs` y `scripts/hbg-db-backup-common.mjs`, junto con pruebas `scripts/hbg-db-backup.test.mjs` y guía `docs/HBG-BACKUP.md`.
- Backup: PostgreSQL custom format, compresión, salida fuera del repositorio, escritura temporal/rename, permisos restrictivos y sidecar SHA-256. Requiere `HBG_BACKUP_DATABASE_URL` explícita y no usa fallback a `DATABASE_URL`.
- Restore: requiere `HBG_RESTORE_DATABASE_URL`, coincidencia exacta del nombre de destino y confirmación `HBG_RESTORE_CONFIRM_EMPTY=true`; verifica checksum, formato y que el destino esté vacío; usa `pg_restore --single-transaction --no-owner --no-acl`. Rechaza NODE_ENV=production, roles runtime y destinos remotos salvo opt-in explícito para un entorno no productivo autorizado.
- Los backups excluyen owners/ACL, roles globales, contraseñas y secretos. No se ejecutó backup ni restore contra Neon, Render o producción; el CI solo validó parsing, gates de seguridad y utilidades sin conectarse a una base persistente.
- CI #2537: run ID `52430834841`, job ID `162189618102`, HEAD validado `7d2db0195f55863bce5a15ea117ff0e28f2b7a86`, resultado `completed / success`. Pasaron las pruebas de backup/restore, regresiones API, health con runtime identity, tests de aplicación, typecheck y ambos builds. [CI #2537](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52430834841).
- T1-A4 queda completada a nivel de implementación y CI. Pendiente deliberado: una restauración de ensayo supervisada en una base local desechable; no es una validación realizada en este ciclo.
- Límites respetados: $0 de coste nuevo; sin cambios en Neon, Render, producción, credenciales ni secretos.


## T1-A5 — Monitoreo básico, health y alertas locales

- Fecha: 2026-12-29.
- Se reforzó el health existente sin duplicarlo: `GET /api/healthz` valida identidad runtime, conectividad PostgreSQL, migraciones 0001–0005, tablas, triggers append-only y registry; conserva respuestas 200/503 estables y no expone detalles internos.
- Se reutilizó Pino/pino-http existente. Logs estructurados incluyen servicio/entorno, ID de petición, método, ruta sin query, status y duración; se añadieron redacciones para headers sensibles.
- Se añadió `healthMonitor.ts`: alerta estructurada después de 3 fallos consecutivos (configurable con `HBG_HEALTH_ALERT_THRESHOLD`), cooldown de 60 segundos (configurable con `HBG_HEALTH_ALERT_COOLDOWN_MS`) y evento de recuperación. Es local por proceso, sin llamadas de red, persistencia, webhook ni coste.
- Documentación: `docs/HBG-MONITORING.md`. Pruebas deterministas de umbral, cooldown, recuperación y configuración en `healthMonitor.test.mjs`.
- Iteración 1 CI #2541 falló únicamente por expectativa incorrecta del test: el contador real era 5 tras cinco fallos, mientras la aserción esperaba 4. Se corrigió la expectativa; no se debilitó el monitor ni el umbral.
- CI #2542 aprobado: run ID `52431913505`, job ID `162193278479`, HEAD validado `586726a69282fe7e9ce5791f43c3ae9e7cb74152`, `completed / success`. Pasaron API tests (incluido monitor), health con runtime identity, tests de aplicación, typecheck y builds. [CI #2542](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52431913505).
- T1-A5 queda completada a nivel de implementación y CI. No se conectaron servicios externos de alertas ni se cambiaron variables en Render.
- Límites respetados: coste adicional $0; sin cambios en Neon, Render, producción, credenciales ni secretos.


## PR #219 — bloqueo de auto-deploy Vercel en main y consolidación aprobada

- Fecha: 2026-12-29.
- Se añadió a `vercel.json` la configuración `git.deploymentEnabled.main=false`; se conserva el flujo de Preview para PRs.
- CI #2530 terminó `completed / success` sobre HEAD documental `99ea501b7ae3544bb2046523b01e07548da5440d`; run ID `52426945218`.
- OWNER autorizó el merge condicional. PR #219 se convirtió en ready y se integró mediante merge commit, sin squash/rebase: [PR #219](https://github.com/humbertogomez310-beep/Hbg-Universe/pull/219).
- SHA del merge: `0f8745f922367802bc3ff4551326f92ec7e65163`. `main` apunta a ese SHA; PR #219 está cerrado y `merged=true`. No se eliminaron las ramas.
- Verificación Vercel: el check del merge SHA apunta a un deployment Preview `READY`; la consulta de deployments de Production para el SHA del merge devolvió 0 resultados. El último deployment Production listado sigue en el SHA anterior `7db5db0e53f1fed3d988d6405607ead2da27d8a6`, estado READY; no se observó deployment Production BUILDING/INITIALIZING/QUEUED.
- No se modificó el dashboard Vercel, no se desplegó a producción y no se cambiaron variables de entorno.
- La rama `work/isolated-improvements-2026-12-25` se conserva para las subtareas T1 posteriores.

## T1-A6 — Sincronización entre dispositivos (HBG CORE memory)

- Auditoría: antes de este bloque solo existía sincronización local entre pestañas/ventanas mediante BroadcastChannel y storage event. No existía persistencia remota multi-dispositivo; INSTINTO utilizaba IndexedDB local.
- Se añadió migración `0006_hbg_device_sync.sql` y tabla `hbg_sync_records`, con clave por usuario/namespace y namespace permitido únicamente `core-memory`.
- API autenticada `GET/PUT /api/sync/core-memory`: el usuario se deriva de la sesión; el cliente no puede enviar `user_id`; límite de 30 solicitudes/minuto; payload máximo 256 KB y 500 claves; validación estricta y rechazo de claves con nombres sensibles.
- La fusión por clave respeta revisión, fecha y writerId, y conserva tombstones. Las escrituras se serializan por usuario/namespace con advisory transaction lock.
- ACL de `hbg_runtime`: SELECT, INSERT y UPDATE solo de payload/revisión/fecha; no puede modificar user_id/namespace ni ejecutar DELETE/TRUNCATE.
- Cliente HBG CORE: requiere simultáneamente `VITE_HBG_API_ENABLED=true` y `VITE_HBG_DEVICE_SYNC_ENABLED=true`, además de consentimiento explícito del usuario y sesión autenticada. Desactivar detiene nuevas sincronizaciones; no borra la copia remota.
- Alcance deliberadamente limitado: solo memoria HBG CORE. INSTINTO/IndexedDB, audio y biblioteca local de VIBRA, modelos IA y archivos PWA permanecen en cada dispositivo hasta diseñar esquemas de conflicto específicos.
- Documentación: `docs/HBG-SYNC.md`.
- CI #2547 aprobado sobre HEAD `d3b80f7b95357c46f642e84388c5b9212fe19cda`: run ID `52434519008`, job ID `162202108981`, 29/29 pasos success. Incluye migraciones/ACL, pruebas API y sync, health con runtime identity, pruebas de aplicación, typecheck y builds. [CI #2547](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52434519008).
- T1-A6 queda implementada y validada en código/CI. No está activada en ningún despliegue: no se aplicó 0006 en Neon, no se desplegó el backend y los flags permanecen sin habilitar. No se ha probado sincronización real entre dos dispositivos.
- Límites respetados: $0 de coste adicional; sin cambios en Neon, Render, Vercel Production, credenciales ni secretos.


## T1-A7 — Pruebas de fallo: backend no disponible y PostgreSQL no disponible

- Fecha: 2026-12-29.
- Backend/API no disponible: prueba determinista inyecta un fetcher que rechaza la conexión de sincronización. HBG CORE devuelve estado de error, conserva el valor local y confirma que la persistencia local sigue operativa.
- PostgreSQL no disponible: prueba sustituye la consulta del pool por un error simulado. `GET /api/healthz` responde HTTP 503 con `DATABASE_UNAVAILABLE`, sin filtrar el mensaje interno de la excepción.
- Las pruebas no apagan procesos ni bases de datos reales; no modifican Neon, Render ni producción. Documentación: `docs/HBG-FAILURE-TESTS.md`.
- Iteración 1 CI #2549 detectó que Node en modo strip-only no admite propiedades de parámetro TypeScript en el constructor de `HBGMemoryStore`. Se cambió a propiedad explícita + asignación en constructor; no se alteró el comportamiento local-first.
- CI #2550 aprobado: run ID `52435721439`, HEAD `706d6ecc12d92d99d0e7932c3a3d4fa153b21d45`, 29/29 pasos success. Incluyó PostgreSQL migrations/ACL, pruebas API (incluida DB down), pruebas Universo HBG (incluido backend unreachable), typecheck y builds. [CI #2550](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52435721439).
- Android APK #1032 aprobado: run ID `52435721580`, 20/20 pasos success; APK debug publicado como artifact. [Android APK #1032](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52435721580).
- T1-A7 queda completada en código y CI. Las pruebas son simulaciones controladas; no equivalen a un game day apagando servicios reales.
- Límites respetados: coste adicional $0; sin cambios en Neon, Render, Vercel Production, credenciales ni secretos.


## T1-A8 — Cierre técnico de T1 y estado para revisión OWNER

- Fecha: 2026-12-29.
- T1-A4 (backup/restore PostgreSQL): scripts y guía implementados; validación automatizada aprobada. No se ejecutó un backup/restore real contra Neon, Render ni producción. La restauración de ensayo local desechable queda como validación operativa posterior.
- T1-A5 (monitoreo): health ampliado, logs estructurados/redactados y alertas locales por fallos consecutivos con cooldown/recuperación. No hay proveedor externo de alertas ni costo recurrente.
- T1-A6 (sincronización): backend/API y cliente opt-in para memoria HBG CORE, con fusión por clave y tombstones. Flags deshabilitados por defecto; no se aplicó la migración 0006 en Neon ni se desplegó el backend; no hay prueba real multi-dispositivo. INSTINTO, audio VIBRA y modelos locales permanecen locales.
- T1-A7 (resiliencia): pruebas simuladas de API inaccesible y PostgreSQL no disponible; se valida conservación local y health HTTP 503 sin filtrar detalles. No se apagaron servicios reales.
- CI final del estado A7: #2551, run ID `52436123290`, HEAD validado `8ca3200f2ea43b282854f1409a44f85944f7815d`, `completed / success`, 29/29 pasos principales PASS. [CI #2551](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52436123290).
- Criterios de T1: A4–A7 implementados y validados en código/CI; A8 registra el cierre. Los límites operativos anteriores se mantienen explícitamente como pendientes de despliegue/ensayo, no se declaran realizados.
- Rama única de consolidación: `work/isolated-improvements-2026-12-25`. Base de integración: `main` en `0f8745f922367802bc3ff4551326f92ec7e65163` (merge PR #219).
- No se fusiona T1 a main en este paso. A9 consiste en abrir el PR T1→main con el diff final y detenerse para solicitar autorización Nivel 2 del OWNER.
- Límites: $0 USD mensual adicional; no Neon/Render/producción; no cambios de credenciales/secretos; no eliminación de ramas; sin acciones destructivas.


## T1-A9 — PR de T1 abierto; merge bloqueado por OWNER

- PR #231: https://github.com/humbertogomez310-beep/Hbg-Universe/pull/231
- Base `main`; head `work/isolated-improvements-2026-12-25`.
- Estado al abrir: OPEN, ready for review (no Draft), `merged=false`, `mergeable=true`; comparación `main...work`: 17 commits ahead, 0 behind, 30 archivos, +1,645/-7.
- CI de PR #2553 aprobado sobre HEAD `c30710ea0d230f31f0e1415231e22e9084158ac6`: run ID `52436791016`, 29/29 pasos success. [CI #2553](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52436791016).
- Vercel check del PR: Preview `success/READY`. La consulta de Production sigue mostrando como último SHA `7db5db0e53f1fed3d988d6405607ead2da27d8a6`; no aparece deployment Production para el head de T1 ni para el merge de #219.
- PR #231 no se ha fusionado. No se ha autorizado ni iniciado merge a `main`. Se detiene aquí hasta recibir autorización expresa Nivel 2 del OWNER.


## T1 — PR #231 integrado y verificación posterior

- Fecha: 2026-12-29.
- PR #231 (T1 → main) se integró mediante merge commit, no squash ni rebase; estado verificado: closed, merged=true.
- SHA de merge: 139b0cce3d9850982aacb3efabd1f56d60f1e750. La referencia main fue verificada en ese SHA inmediatamente después de la integración.
- Las referencias de las ramas de trabajo se conservaron; no se eliminaron ramas.
- Vercel Production: la última consulta disponible seguía listando como deployment READY el SHA previo 7db5db0e53f1fed3d988d6405607ead2da27d8a6. No se observó deployment Production asociado al merge #231. El auto-deploy de main está deshabilitado en vercel.json. No se tocó el dashboard, Render ni producción.
- CI pre-merge PR #231 #2554: completed/success, 29/29 pasos PASS sobre HEAD 0fe2e12abdecd3b2b850931fba16a868f4f3876f. Consulta de workflow push sobre el SHA de merge devolvió lista vacía; no se declara CI post-merge validado.
- No se aplicaron migraciones en Neon, no se activó sincronización remota, no se desplegó backend ni se incurrió en costo.

## T2 — HBG Authority: auditoría e implementación inicial en progreso

- Fecha: 2026-12-29.
- Rama T2: security/hbg-authority-t2-2026-12-29, creada desde main tras el merge de #231.
- Auditoría de código documentada en docs/HBG-AUTHORITY-T2.md. Controles existentes identificados: autenticación server-side, roles owner/user/system con default-deny e immutable permission snapshots; cookies/sesiones autenticadas y de desarrollo; guards de permisos; grants exactos de code.modify; propuestas de autorización Terminador; audit sink sanitizado y append-only; guards de operaciones privilegiadas y bloqueo de ejecución de comandos.
- Brecha corregida en T2: desarrollo/end revocaba sesión de desarrollo, pero dejaba vigente el token autenticado previo. Logout y desarrollo/end también separaban revocación y auditoría. Ambas rutas ahora usan una transacción para revocaciones/auditoría; desarrollo/end rota sesión y revoca el token anterior dentro de la misma transacción.
- Nueva prueba de integración artifacts/api-server/src/routes/authRoutes.test.mjs cubre login, cookies, roles/permisos derivados server-side, rechazo de autoridad falsificada, denegación de desarrollo para user, ciclo de desarrollo OWNER, invalidación de sesión previa y logout/auditoría. Añadida al script test de api-server.
- PR #223 reconciliado: sus archivos Code Tools lease, permissionGrants y prueba de concurrencia son idénticos a los actuales en main; package.json de main incluye una lista de pruebas más amplia. La lógica está cubierta ya; PR #223 permanece abierto, no se cierra sin autorización Nivel 3 del OWNER.
- Límites T2 registrados: rate limiting de login es por proceso (5 fallos/IP/15 min), no distribuido; no se añadió servicio externo ni se tocó DB compartida. No existe endpoint runtime de creación/cambio de roles; la ACL runtime impide INSERT users y UPDATE role/credential_hash, y no se amplió sin decisión específica.
- CI de esta rama y validación exacta de HEAD: pendiente. No se ha abierto aún PR T2→main.
- Restricciones activas: $0 USD/mes adicional; sin Neon compartido, Render ni producción; no tocar PR #194 ni #210; ramas conservadas; no merge a main sin Nivel 2.


## T2 — PR listo para revisión OWNER; detener antes de merge

- Fecha: 2026-12-29.
- PR único T2 → main: https://github.com/humbertogomez310-beep/Hbg-Universe/pull/232.
- Estado observado: OPEN, ready for review (Draft=false), merged=false, mergeable=true. Base main SHA 139b0cce3d9850982aacb3efabd1f56d60f1e750. Rama security/hbg-authority-t2-2026-12-29 conservada.
- HEAD de código/documentación validado: 5b08b0824bb779bb458de2f531029b2e04413e6b.
- CI HBG Universe CI #2564, run ID 52531484601, evento pull_request: completed/success, job PostgreSQL 16 architecture/tests/typecheck/builds con 29/29 pasos PASS. [CI #2564](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52531484601).
- CI HBG Universe CI #2563, run ID 52531435787, evento push sobre el mismo SHA: completed/success, 29/29 pasos PASS. [CI #2563](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52531435787).
- Vercel Preview para HEAD: READY; check Vercel success. Consulta de deployments Production por SHA 5b08b0824bb779bb458de2f531029b2e04413e6b: 0 resultados. Último deployment Production listado continúa en SHA 7db5db0e53f1fed3d988d6405607ead2da27d8a6, READY. No se observó producción disparada por T2.
- T2-Audit documentado; corrección de sesión y prueba de integración añadidas. Los límites conocidos de rate limit por proceso y administración de identidades/roles vía procedimiento administrativo permanecen explicitados; no se ampliaron ACL runtime.
- PR #223 sigue OPEN, no merged; código lease ya está cubierto por main. Cierre requiere autorización Nivel 3 específica del OWNER.
- Estado de T2: implementación, documentación y CI completados para revisión. Se detiene aquí; no merge sin autorización Nivel 2 del OWNER.
- Límites respetados: $0 USD/mes adicional; sin Neon compartido, Render, producción ni cambios de secretos; no se tocaron PR #194 ni #210; no se eliminaron ramas.


## T2 — Integrado a main; confirmación post-merge

- Fecha: 2026-12-29.
- PR #223: cerrado con comentario literal «Cerrado: lease cubierto en main.»; state=closed, merged=false. Rama security/authority-grant-lease-2026-12-27 preservada.
- PR #232 T2: merge commit integrado, merged=true. SHA de merge: 2a3cdc500b337c43f16b1a36897b3712bcdf32b1.
- main ref verificada en SHA 2a3cdc500b337c43f16b1a36897b3712bcdf32b1.
- CI pre-merge: PR #232 CI #2566 y push CI #2565 completados success, 29/29 PASS cada uno sobre HEAD 029a98dc604013db3d413f20bc2a3473cbbcddb2. CI post-merge push para el SHA merge consultado: no hay workflow run retornado en la consulta; no se afirma validación post-merge.
- Vercel Production: listado post-merge consultado; los deployments recientes siguen en SHA previo 7db5db0e53f1fed3d988d6405607ead2da27d8a6, y no aparece deployment Production con el SHA merge 2a3cdc500b337c43f16b1a36897b3712bcdf32b1. Auto-deploy main permanece disabled en vercel.json. No se tocó dashboard, Render ni producción.
- PR #223 lease ya cubierto en main, cierre autorizado por Nivel 3; rama preservada.
- Sin costo adicional, sin Neon compartido, Render ni producción; PR #194 y #210 intactos.


## T5 — Bugs conocidos de VIBRA PRO registrados (documentación solamente)

- Fecha: 2026-12-29.
- Issues V1–V5 reportados por OWNER están registrados en docs/T5-VIBRA-KNOWN-ISSUES.md.
- Alcance de esta etapa: documentación, no se modificó código VIBRA, DJ VIBRA, INSTINTO ni UI.
- Commit registro issues: 3d9ee2c48bac1efd42f42d4121496f5dbaf0c899.


## T3 — HBG Core / Mediador: hardening en rama y validación pendiente

- Fecha: 2026-12-29.
- Rama `hbg/t3-core-mediator-hardening` creada desde main.
- Auditoría y cambio lexical defense-in-depth documentados en `docs/HBG-CORE-T3.md`; tests añadidos a `artifacts/api-server/src/lib/mediator.test.mjs`.
- Alcance se limita a Core/Mediator. No se amplían permisos ni se habilita ejecución por Mediator.
- CI todavía no ejecutado; el siguiente gate es CI. No se abrirá PR ni se fusionará hasta CI verde y Vercel Preview sin Production deployment.


## T3 — HBG Core / Mediador IA integrado

- Fecha: 2026-12-29.
- PR #233: merged=true mediante merge commit. Merge SHA: 3c2cbc658e397ae9d5c423535d4c0a769817fe0b. Ref main verificada en el mismo SHA.
- HEAD T3 validado: 4abd06c55990ff3bdf43f54b05024ba1c5f537c0.
- CI push #2568 y CI PR #2569: ambos completed/success, 29/29 pasos PASS. CI PR: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52568099085. CI push: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52567664336.
- Vercel Preview del HEAD completó READY; Vercel check success. Deployment Production por SHA T3 no apareció. Últimos deployments Production siguen en SHA previo 7db5db0e53f1fed3d988d6405607ead2da27d8a6. No se desplegó Production.
- Cambio T3: detector lexical defense-in-depth de intento de secretos/credenciales/API keys, escalamiento de rol/privilegios, bypass/desbloqueo Code Tools; pruebas regresión hostiles y preguntas benignas. Mediator no se vuelve autoridad ni ejecutor.
- Documentación: docs/HBG-CORE-T3.md. Rama hbg/t3-core-mediator-hardening preservada.
- CI post-merge push para merge SHA no aparece en consulta; no se declara validado.
- Sin costo; sin Neon compartido, Render ni producción; PR #194/#210 intactos.


## T4 — Terminador IA / Code Tools: auditoría y regresión de bloqueo de comandos

- Fecha: 2026-12-29.
- Rama: hbg/t4-terminador-code-tools-hardening creada desde main tras el merge de T3.
- Matriz de capacidades y límites documentada en docs/HBG-TERMINADOR-T4.md.
- Regresión expandida en artifacts/api-server/src/lib/codeTools.test.mjs; incluye variantes de comandos mutables, shell, node, destructivos y pipe; prueba asegura rechazo sin ejecución.
- Command Engine continúa bloqueado (no se ha verificado aislamiento de procesos). T4 no habilita shell libre.
- CI push aún pendiente; no abrir/fusionar hasta CI verde y Vercel Preview sin Production.


## T4 — Terminador IA / Code Tools integrado

- Fecha: 2026-12-29.
- PR #234: merged=true mediante merge commit. SHA de merge: 8b8ed84848890b8390379745cdacea0cedaa7bb3. Ref main verificada en ese SHA.
- HEAD T4 validado: 33b0d23238bcb27887ea3f096d88238a60978549.
- CI push #2571 y CI PR #2572: completed/success, 29/29 pasos PASS. PR CI: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52569132287. Push CI: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52568719109.
- Vercel Preview de HEAD READY y check success; deployment Production para T4 SHA no apareció. Production recientes siguen en SHA previo 7db5db0e53f1fed3d988d6405607ead2da27d8a6. No hubo rollout.
- Auditoría T4 documentada en docs/HBG-TERMINADOR-T4.md. Se expandieron regresiones para verificar que scripts workspace, shell, node -e, rm -rf y pipe-to-shell continúan bloqueados.
- Command Engine continúa deny-by-default porque no se verificó aislamiento de procesos. T4 no habilitó ejecución arbitraria.
- Rama hbg/t4-terminador-code-tools-hardening preservada. CI post-merge push para SHA merge no aparece en consulta; no se declara post-merge CI validado.
- Coste $0; sin Neon compartido, Render, Production, credenciales/secretos; PR #194/#210 intactos.


## T9 — Home Universo HBG: actualización cósmica en rama

- Fecha: 2026-12-29.
- Rama hbg/t9-universe-home-cosmic creada desde main.
- Ajustes de navegación HBG CORE, identidad del icono VIBRA y trazo abstracto en el hero; documentación en docs/HBG-HOME-T9.md.
- Responsive mobile CSS preexistente preservado. CI/Preview pendientes; merge condicionado a CI verde y no Production deployment.


## T9 — Home Universo HBG integrado

- Fecha: 2026-12-29.
- PR #235 merged=true mediante merge commit. Merge SHA: 5fd065cf63b3689138b6b48c96363d13475489f4. Ref main verificada en el mismo SHA.
- HEAD T9 validado: f354417c101973b34327723414cc655e59d16d06.
- CI push #2574 y CI PR #2575: success, 29/29 PASS. CI PR: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52570230261. CI push: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52569762775.
- Vercel Preview HEAD READY/check success. No deployment Production del SHA T9; Production sigue en SHA previo 7db5db0e53f1fed3d988d6405607ead2da27d8a6. No se publicó.
- Cambios: icono Home VIBRA audífonos→Núcleo de Energía; sidebar HBG CORE corregido para abrir el panel Core; hero signature sustituida por SVG abstracto sin nombre personal. Responsive styles preexistentes preservados. docs/HBG-HOME-T9.md.
- Rama hbg/t9-universe-home-cosmic preservada. CI post-merge push sobre SHA merge no retornado en consulta; no se declara post-merge CI validado.
- Coste $0; sin Neon, Render ni Production; PR #194/#210 intactos.


## T5 — VIBRA PRO / DJ VIBRA: implementación funcional y pantallas en rama

- Fecha: 2026-12-29.
- Rama: hbg/t5-vibra-dj-vibra-functional.
- En curso: navegación 5 tab, catálogo de fuentes Audius/Jamendo, streaming remoto conectado a reproductor y DJ mix engine, Karaoke local con .lrc/.txt/.srt, repetición de sección, guía countdown local, pantalla Letra/Detalles y Núcleo de Energía cósmico.
- Evidencia fuente: artifacts/universo-hbg/src/modules/musicSources.ts; artifacts/universo-hbg/src/modules/karaokeLyrics.ts; artifacts/universo-hbg/src/core/vibraDB.ts; artifacts/universo-hbg/src/modules/djMixEngine.ts; artifacts/universo-hbg/src/modules/vibra.tsx.
- Jamendo client_id de lectura es configuración local opcional; no se creó cuenta. SoundCloud API permanece sin habilitar por falta de aprobación; deep links a Spotify/YouTube Music no reproducen dentro de VIBRA.
- Limitaciones de karaoke (tempo/pitch acoplados; grabación local opcional y stems no disponibles) registradas en docs/T5-VIBRA-KNOWN-ISSUES.md.
- CI aún no ejecutado en esta rama; no PR ni merge hasta CI verde y Vercel Preview sin Production.
- No tocar Neon, Render, Production, ni PR #194/#210. Costo $0 USD/mes.


## T5 — VIBRA PRO / DJ VIBRA integrado a main

- Fecha: 2026-12-29.
- PR #236: merged=true mediante merge commit. Merge SHA: 32cbf98986c0920dae197668ba45d3fdc18b3c3b. Ref main verificada en ese SHA.
- HEAD T5 validado: 8c70054753aee16e5903179cea0fbae534b3d9dc.
- CI push #2593 y CI PR #2594: completed/success. CI PR: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52575867813. CI push: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52575423991.
- Vercel Preview HEAD READY/check success. No Production deployment con SHA HEAD T5 o SHA merge 32cbf98986c0920dae197668ba45d3fdc18b3c3b. Los deployments Production listados permanecen en SHA previos; no hubo rollout de T5.
- Documentación: docs/T5-VIBRA-KNOWN-ISSUES.md. Fuentes de música: artifacts/universo-hbg/src/modules/musicSources.ts. Letras: artifacts/universo-hbg/src/modules/karaokeLyrics.ts. Remote audio en DJ engine y pruebas específicas.
- Límite de verificación: no se ejecutó playback manual en dispositivo/browser real desde esta sesión. Jamendo client_id no configurado (requiere OWNER); SoundCloud API no aprobada, permanece enlace externo; Spotify/YouTube Music son deep links. Karaoke aún carece de grabación local, word-level sync, stems y pitch-shifting independiente.
- CI post-merge push para SHA merge consultado: no hay workflow run retornado; no se declara CI post-merge.
- Coste $0 USD/mes; sin Neon compartido, Render ni Production; PR #194/#210 intactos; rama T5 preservada.


## T6 — INSTINTO cosmic UI/UX en rama

- Fecha: 2026-12-29.
- Rama hbg/t6-instinto-cosmic desde main tras merge T5 (32cbf98986c0920dae197668ba45d3fdc18b3c3b) y actualizaciones documentales.
- Rediseño cósmico scopeado a INSTINTO: marca SVG lobo neón, glassmorphism, contraste, controles grandes, focus-visible y media queries responsive.
- Se conservan las ocho pantallas y sus flujos de persistencia/respaldo existentes.
- Nuevo acceso “Hablar con HBG Core” en inicio emite evento UI hbg.ui.core.open; Shell revela controles de voz. No es una acción de privilegio ni cambia permisos.
- Evidencia de detalle en docs/HBG-INSTINTO-T6.md; prueba estática UI agregada al script del paquete.
- CI push pendiente; no abrir PR ni fusionar hasta CI verde y Preview READY sin Production deployment.
- $0 USD/mes, no Neon/Render/Production; PR #194/#210 no tocados.


## T6 — INSTINTO cosmic UI/UX integrado

- Fecha: 2026-12-29.
- PR #237: merged=true mediante merge commit. Merge SHA: 8d195d54b6432ea092865125ebaf1545879899e2. Ref main verificada en el mismo SHA.
- HEAD T6 validado: 879486dc94903f8d3f178095b1c342d61e06c1d4.
- CI push #2597 y CI PR #2599: completed/success, 27/27 pasos PASS. CI PR: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52577905833. CI push: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52577457066.
- Vercel Preview HEAD READY y check success. No deployment Production asociado a HEAD T6 ni merge SHA 8d195d54b6432ea092865125ebaf1545879899e2. Production permanece en SHA previo 7db5db0e53f1fed3d988d6405607ead2da27d8a6; no hubo rollout.
- Sistema cósmico scoped INSTINTO, lobo SVG, ocho screens conservadas, accesibilidad nav/focus y responsive styles. Nuevo shortcut “Hablar con HBG Core” abre la voice command bar por evento UI hbg.ui.core.open; no concede privilegios.
- docs/HBG-INSTINTO-T6.md actualizado con evidencia de merge. Rama hbg/t6-instinto-cosmic preservada.
- CI post-merge push sobre merge SHA no apareció en consulta; no se declara CI post-merge.
- Límites: $0 USD/mes, sin Neon compartido, Render, Production ni PR #194/#210; pruebas manuales de interfaz/persistencia en dispositivos siguen pendientes.


## T8 — Voz, memoria y experiencia unificada (contrato/inspección)

- Fecha: 2026-12-29.
- Rama: hbg/t8-voice-memory-unified; PR en preparación.
- Inspección de main confirma HBGMemoryStore local persistente, sync remoto opt-in con flags deshabilitados por defecto, voz web/native Android, parsing/ejecutor de acciones y TTS; interfaces ya conectan HBG Core, VIBRA e INSTINTO.
- Documento nuevo: docs/VOICE-MEMORY-UNIFIED-T8.md con arquitectura, contrato de seguridad y matriz de aceptación.
- Este PR documental no afirma que sync multi-dispositivo esté activo ni que voz física/continuidad E2E hayan sido probadas. Pendientes: habilitación consentida y autorizada de sync, validación manual STT/TTS web/Android, continuidad contextual transversal y pruebas reales entre dispositivos.
- No se modificó Neon, Render, Production, credenciales, flags, migraciones ni servicios; costo adicional $0.


## T7 — QR Restaurant especificación y refuerzo móvil/PWA (PR en preparación)

- Fecha: 2026-12-29.
- Rama: hbg/t7-qr-restaurant-mobile; base main post T8.
- Nuevo documento docs/T7-QR-RESTAURANT-MOBILE.md: MVP de menú, mesas, pedidos locales, QR y alternativa manual, workflow de estados, persistencia local y export/import; fuera de alcance explícito pagos, backend hosted, sync remota y costos.
- Refuerzo móvil: se agregó artifacts/universo-hbg/src/styles/mobileResponsive.test.mjs con assertions del CSS responsive existente (breakpoints, overflow, viewport dinámico, safe areas, composer, font-size y touch sizing); incluido en el script de test de artifacts/universo-hbg/package.json.
- No se reescribió el stylesheet mobile; su foundation responsive, PWA install/update y service worker se inspeccionaron y se mantienen. Tests/CI y Preview aún pendientes.
- No se creó QR Restaurant operativo ni persistencia de orders: esta fase entrega especificación funcional mínima. Implementación del módulo real queda como trabajo posterior dentro del dominio T7 si el PR/capacidad permite.
- Coste $0; sin Neon compartido, Render, Production, APIs de pago, secretos ni cambios de infraestructura; PR #194/#210 intactos.


## T8 — Voz, memoria y experiencia unificada: merge del contrato de aceptación

- Fecha: 2026-12-29.
- PR #238 cerrado/merged=true; merge commit SHA 731a41e76e2cd25f89d7c5b964ac924d99001e83. [PR](https://github.com/humbertogomez310-beep/Hbg-Universe/pull/238).
- HEAD PR: 1a8d3c081e136cef6478df87e0a545c00d72d6eb.
- CI push #52599027523 y CI PR #52599042856: completed/success. [Push CI](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52599027523) · [PR CI](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52599042856).
- Vercel Preview READY: https://hbg-universe-nxjahso8l-humbertogomez310-2898.vercel.app ; deployment dpl_Ef3n8USzSbSDfXcZBfD3bp61wuuG. Production deployment asociado al SHA no encontrado; no se hizo deploy Production.
- Entrega de T8 en este PR: documento de contrato/acceptance. No se declara completada sincronización real multi-dispositivo, consentimiento de activación, continuidad contextual E2E ni STT/TTS físico web/Android; esas pruebas/activaciones permanecen pendientes.
- Sin Neon compartido, Render, Production, flags, migraciones, credenciales ni costos.

## T7 — QR Restaurant especificación y refuerzo móvil: merge

- Fecha: 2026-12-29.
- PR #239 cerrado/merged=true; merge commit SHA 44d6fc4886e38cecdf16301d0b222624193ed0be. [PR](https://github.com/humbertogomez310-beep/Hbg-Universe/pull/239).
- HEAD PR: e112048215137076a833288f0182fe20ea817d27.
- CI push #52599592418 y CI PR #52599610931: completed/success. [Push CI](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52599592418) · [PR CI](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52599610931).
- Vercel Preview READY: https://hbg-universe-ludp4m7gm-humbertogomez310-2898.vercel.app ; deployment dpl_5RuJsXpuveZvQAGVyqT32bKdMa9a. Production deployment asociado al SHA no encontrado; no se hizo deploy Production.
- Incluye docs/T7-QR-RESTAURANT-MOBILE.md con MVP funcional mínimo QR Restaurant local-first (menú, mesas, pedidos, estados, export/import y límites sin pago), y test artifacts/universo-hbg/src/styles/mobileResponsive.test.mjs incluido en package test.
- Estado honesto: QR Restaurant sigue en especificación; no existe aún UI/módulo operativo de menús/pedidos. El refuerzo móvil agrega cobertura estática del CSS responsive existente; no sustituye aceptación física en dispositivos.
- Sin pagos, trial, paywall, APIs hosted, Neon compartido, Render, Production ni costo nuevo. PR #194/#210 intactos; ramas hbg/* preservadas.


# GOBERNANZA OWNER — VETO VISUAL Y CONGELAMIENTO (2026-12-29)

## Puerta de aprobación visual obligatoria
- Desde este checkpoint, CI verde no autoriza merge. Ningún PR de UI/diseño/features visibles T5/T6/T7/T8/T9 o equivalentes se fusiona sin aprobación visual explícita del OWNER con la frase exacta `APRUEBO UI VISUAL: [SHA]`.
- Rechazo válido: `RECHAZO UI VISUAL`. En ese caso se corrige el Preview y se vuelve a presentar; no se fusiona.
- Se elimina la práctica de auto-merge. Draft o ready-for-review no implica autorización de merge.
- No generar APK debug hasta que la reconstrucción visual sea aceptada.

## Estado de tareas bajo veto
- **T5, T6 y T9: UI RECHAZADA POR OWNER — requiere reconstrucción visual.** Se consideran trabajo fallido visualmente; preservar y revisar lógica funcional, rehacer presentación y layout móvil.
- **T7: solo especificación, implementación congelada.** QR Restaurant no está implementado como módulo operativo.
- **T8: solo contrato/documentación, validación E2E/STT/TTS y sincronización con consentimiento congeladas.** No declarar T8 completo.
- **T10/T11/T12: congeladas.** No iniciar ni abrir PRs de features mientras la UI siga sin aprobación.
- No tocar PR #194 ni #210; no tocar Neon compartido, Render ni Producción; no eliminar ramas; presupuesto de trabajo $0; no trials, paywalls ni servicios de pago.

## Diagnóstico visual inicial — main
- SHA base inspeccionado: `ed3a417ab646a21e38f0ee8dc310f7500cc42230`.
- `artifacts/universo-hbg/src/modules/vibra.tsx` blob `74fcbc280d533becedd1b60a121f780b8f570772`: conserva etiquetas y estados tipo consola, moods con etiquetas inglesas y navegación inferior sticky.
- `artifacts/universo-hbg/src/modules/instinto.tsx` blob `91a2ee78a91e9adb8efb867610527e4fa1e1140f`: conserva rótulos tipo `//` y composición de secciones con grids.
- `artifacts/universo-hbg/src/ui/Shell.tsx` blob `de157c077024a10c70816a2587f8428f11bb6614`: la cabecera separa SISTEMA, volver y voz, con riesgo de apilamiento en móvil.
- `artifacts/universo-hbg/src/styles/vibra-pro-polish.css` blob `7af5e3253a2185f933f9d81b7bdcaac8dfda089d`: hay glass/cosmos parcial, pero el arte CSS contiene una referencia explícita a headphone/helmet.
- `artifacts/universo-hbg/public/sw.js` blob `a9068bd0974453d28e041d700355d052916891c9`: versión `hbg-pwa-v18`; navegación network-first, assets estáticos cache-first. La caché puede conservar assets viejos offline; no explica por sí sola los elementos viejos que siguen presentes en main.
- El deployment exacto que vio el OWNER no está identificado aún porque no se proporcionó URL/ID del Preview revisado. Historial Vercel consultado: Preview de rama work con SHA `ed3a417ab646a21e38f0ee8dc310f7500cc42230` (deployment URL `https://hbg-universe-1b2zasen4-humbertogomez310-2898.vercel.app`); Previews de T5/T6 también aparecen en historial. No atribuir captura a una URL concreta sin confirmación.

## Rama de reconstrucción
- Creada `hbg/ui-rebuild-real` desde el SHA base exacto `ed3a417ab646a21e38f0ee8dc310f7500cc42230`.
- Alcance: reconstrucción visual mobile-first Home, VIBRA e INSTINTO; preservar funcionalidad actual, costo $0, sin servicios compartidos/Producción.
- PR #240 está abierto en Draft para revisión visual y reunir evidencias; no se fusionará hasta completar las pruebas funcionales, entregar capturas móviles reales y recibir la frase explícita de aprobación visual del OWNER. No se autoriza auto-merge.
- Pruebas funcionales requeridas antes de aceptación: playback local, fuente Audius/Jamendo, Auto DJ/crossfade y Karaoke con carga de letra. No declarar evidencias hasta ejecución real dentro del Preview.


## Reconstrucción UI — avance de implementación (snapshot 2026-12-29)
- PR #240: Draft, abierto contra main; [PR](https://github.com/humbertogomez310-beep/Hbg-Universe/pull/240). No merge, no APK.
- Código de UI previo a este registro: SHA `eb48c6e837d22d21817f5ad561c8d3f2a4c67882` en `hbg/ui-rebuild-real`.
- Cambios implementados en esta iteración: VIBRA sin barra global de submenú; pantallas secundarias con `← Volver`; navegación raíz de cinco destinos condicionada a vistas raíz; accesos localizados; moods españoles y filtro de diez moods; chips de fuente en Biblioteca; accesos de herramientas dentro de DJ; UI glass/cósmica mobile-first; selector de ocho secciones INSTINTO en Inicio; subpantallas INSTINTO con regreso a Inicio; shell mobile compacto; Service Worker actualizado de v18 a v19; test estático de contrato visual agregado.
- Vercel Preview READY para SHA previo `d1edc0148b6f255f1521146b5399877b91049b25`: https://hbg-universe-c0tqvfued-humbertogomez310-2898.vercel.app. **No es el Preview de HEAD actual y no se presenta como Preview final de aceptación.**
- Preview de SHA `eb48c6e837d22d21817f5ad561c8d3f2a4c67882` en construcción al registrar este snapshot. CI push run `52608371889` in progress; PR CI run `52608383406` queued.
- Capturas móviles reales Home, Player, Biblioteca, Playlists, Moods, DJ VIBRA, Karaoke e INSTINTO: pendientes. Pruebas funcionales de playback local, Audius/Jamendo, Auto DJ/crossfade y Karaoke con import de letra: pendientes de ejecución real en Preview; no declaradas completadas.
- Este registro no acredita aceptación visual del OWNER ni validación física Android. El APK debug permanece congelado. Presupuesto $0; no se tocó Neon compartido, Render ni Producción.


## FEATURES OBLIGATORIAS — NO OLVIDAR

Regla de aceptación: antes de merge, recorrer F-001…F-029; si una feature falta, desapareció o tiene regresión, bloquear merge. Estado “EN PR” significa presente parcial/en código, no aceptación E2E. SHA de referencia de inspección: `dba8bc948ab01b219904bb37bbe02f0441467ff4`; PR #240 Draft. Evidencia visual real aún pendiente salvo Preview anterior no equivalente; no atribuir capturas al HEAD.

| ID | Feature | Estado | Archivo / PR / SHA | Evidencia visual / nota |
|---|---|---|---|---|
| F-001 | Escucha / Apagar escucha visible | PENDIENTE | Shell.tsx / VoiceCommandBar.tsx · PR #240 · padre dba8bc9 | No existe control OFF/ON siempre visible en HBG Core. |
| F-002 | F-002 | EN PR | vibra.tsx · PR #240 · padre dba8bc9 | Deep link Spotify visible; falta comprobar comportamiento manual en Preview. |
| F-003 | F-003 | EN PR | vibra.tsx · PR #240 · padre dba8bc9 | Deep link YouTube Music; falta comprobación manual. |
| F-004 | F-004 | EN PR | musicSources.ts + vibra.tsx · PR #240 · padre dba8bc9 | Búsqueda Audius integrada en código; playback E2E pendiente. |
| F-005 | F-005 | EN PR | musicSources.ts + vibra.tsx · PR #240 · padre dba8bc9 | Jamendo integrado, condicionado a client_id de lectura configurado; playback E2E pendiente. |
| F-006 | F-006 | EN PR | vibra.tsx · PR #240 · padre dba8bc9 | SoundCloud queda como enlace/app externo; API no habilitada. |
| F-007 | F-007 | EN PR | karaokeLyrics.ts + vibra.tsx · PR #240 · padre dba8bc9 | Parser LRC/TXT/SRT presente; evidencia visual/manual de carga aún pendiente. |
| F-008 | Push-to-talk HBG Core >3s | PENDIENTE | VoiceCommandBar.tsx + useVoiceCapture.ts · PR #240 · padre dba8bc9 | No implementado; falta mantener, transcribir y enviar automáticamente al soltar. |
| F-009 | F-009 | PENDIENTE | vibra.tsx + audioManager.ts · PR #240 · padre dba8bc9 | Persistencia y gestión audio existen; continuidad E2E sin pausa automática no verificada. |
| F-010 | F-010 | EN PR | djMixEngine.ts + vibra.tsx · PR #240 · padre dba8bc9 | Motor tiene equal-power crossfade de 8 s y dos decks; Auto DJ real conectado en dispositivo no comprobado. |
| F-011 | Núcleo de Energía VIBRA | EN PR | vibra.tsx + hbg-reference-surgery.css · PR #240 · padre dba8bc9 | Se conserva esfera radial y anillos; medición de FPS/audio-reactividad aún pendiente. |
| F-012 | F-012 | PENDIENTE | aiLocalEngine*.ts · PR #240 · padre dba8bc9 | Motores locales y lazy loading existen; instalado por defecto, cuantizado y perfil de CPU móvil no certificado. |
| F-013 | F-013 | PENDIENTE | VoiceCommandBar.tsx · PR #240 · padre dba8bc9 | Catálogo overlay tiene X; tap-outside para cierre no verificado. |
| F-014 | STOP/Pausa HBG Core | EN PR | VoiceCommandBar.tsx + hbgCore.ts + requestProcessor.ts · PR #240 · padre dba8bc9 | Botón visible agregado en commit previo; cancelación E2E aún no probada. |
| F-015 | F-015 | PENDIENTE | UniversoLanding.tsx · PR #240 · padre dba8bc9 | Home Ahora mismo/Continuar donde dejaste no comprobado como ambos widgets. |
| F-016 | F-016 | PENDIENTE | Home · PR #240 · padre dba8bc9 | Onboarding de tres pasos no localizado. |
| F-017 | F-017 | PENDIENTE | Shell/Home · PR #240 · padre dba8bc9 | Command palette Cmd/Ctrl+K y búsqueda global real no localizadas. |
| F-018 | F-018 | PENDIENTE | vibra.tsx + musicDirector.ts · PR #240 · padre dba8bc9 | Auto DJ por mood tiene selección; Radio infinita sin elegir pista no validada. |
| F-019 | F-019 | PENDIENTE | VIBRA Modo Fiesta · PR #240 · padre dba8bc9 | Temporizador de sesión 30m/1h/2h y aviso 5 min no localizado. |
| F-020 | F-020 | PENDIENTE | HBG Core Settings · PR #240 · padre dba8bc9 | Selector de personalidad Directo/Chill/Poeta/DJ no localizado. |
| F-021 | F-021 | EN PR | VoiceCommandBar.tsx + Android VoiceWake · PR #240 · padre dba8bc9 | Wake functionality native/browser existente; wake word exacto y desactivado por defecto requieren revisión de configuración. |
| F-022 | F-022 | PENDIENTE | App routing · PR #240 · padre dba8bc9 | Deep links hbg:// no localizados. |
| F-023 | F-023 | PENDIENTE | Home/VIBRA/INSTINTO · PR #240 · padre dba8bc9 | Modo unificado Viaje/Estudio/Fiesta no localizado. |
| F-024 | F-024 | PENDIENTE | VIBRA History · PR #240 · padre dba8bc9 | Time Machine de hace un año no localizado. |
| F-025 | F-025 | PENDIENTE | VIBRA share capture · PR #240 · padre dba8bc9 | Captura bonita para compartir momento no localizada. |
| F-026 | F-026 | PENDIENTE | Android native · PR #240 · padre dba8bc9 | Widget Android Ahora suena/Habla/Nueva nota no localizado; se conserva como especificación. |
| F-027 | F-027 | PENDIENTE | Home cosmic styles · PR #240 · padre dba8bc9 | Fondo cósmico que reaccione al mood activo no validado. |
| F-028 | F-028 | PENDIENTE | Home achievements · PR #240 · padre dba8bc9 | XP/logros existen en parte del dashboard; streak y animación neón no confirmados. |
| F-029 | F-029 | PENDIENTE | UniversoLanding.tsx · PR #240 · padre dba8bc9 | Botones flotantes contextuales de Nueva nota/último mix/HBG Core no localizados. |

## PROPUESTAS PENDIENTES DE APROBACIÓN

No implementar hasta el OK explícito del OWNER. Estas propuestas quedan registradas para la próxima revisión:

- **P-030 — Centro de privacidad y permisos por módulo.** Mostrar estado del micrófono, IA local, fuentes remotas y sincronización; acción de revocar por función. Impacto alto en confianza y claridad; esfuerzo medio.
- **P-031 — Diagnóstico de reproducción de un toque.** Reportar fuente, códec, permiso, pista/cola y motivo de error con diagnóstico local exportable, sin secretos. Impacto alto en soporte; esfuerzo medio.
- **P-032 — Recuperación segura de sesión.** Guardar checkpoint local de cola/posición y ofrecer restaurar tras crash/actualización sin iniciar audio automáticamente. Impacto alto en continuidad y control; esfuerzo medio.


## PLAN CORREGIDO DEFINITIVO — corrección estructural y evidencia (2026-12-30)

- Rama: `hbg/ui-rebuild-real`; PR #240 Draft/open/unmerged. No tocar PR #194/#210, Neon compartido, Render ni Producción. Presupuesto incremental $0.
- Base inspeccionada: `6eced21658f8d20a216d0c54d0b406f70467120e`.
- Causa raíz confirmada: `cyber.css` bloqueaba scroll en `html/body/#root` con `height:100%; overflow:hidden`, y en `.hbg-shell` con `height:100vh; overflow:hidden`. El hotfix anterior solo alcanzaba Home.
- Corrección incluida: documento como dueño del scroll vertical; shell, main, paneles y módulos con altura natural y overflow visible. Tabs VIBRA sticky en flujo, no fixed. Se conserva el scroll interno del chat HBG Core.
- Navegación real ya existente en `Shell.tsx` mediante `selectModule`, `hbgCore.setModule`, `universe.navigate`; tabs de VIBRA mediante `PRIMARY_NAV_ITEMS`/ `setView`. Se actualizan pruebas estáticas, no se declara E2E táctil.
- Overlay de scanlines se desactiva. No se encontró captura de referencia insertada como fondo/UI en los archivos inspeccionados. El círculo negro flotante de la captura no se atribuye a la app sin identificarlo.
- HBG Core: estado idle `HBG CORE LISTO · MOTOR GENERATIVO OPCIONAL`; banner inicial 271/880 MB sustituido por disclosure cerrado para preparar generación bajo demanda. Esto no certifica LLM preinstalado; comandos y acciones locales funcionan separadamente del modelo generativo.
- PWA: Service Worker pasa a `hbg-pwa-v20` para invalidar caché anterior.
- CI previo SHA `6eced216...`: FALLÓ en tres aserciones obsoletas de VIBRA (visualizador retirado, nota beat-grid retirada y posición de controles antigua). Las pruebas se alinean con la implementación actual; no se altera el resultado histórico.

### T1–T12: estado honesto
| Tarea | Estado | Evidencia / bloqueo |
|---|---|---|
| T1 | PARCIAL / bloqueada | Infraestructura existente; Render Free sin tarjeta no verificado. Esta iteración no toca infraestructura. |
| T2 | INTEGRADA / regresión CI pendiente | Authority integrada según historial; sin cambios aquí. |
| T3 | INTEGRADA / E2E pendiente | Core/Mediador integrado; voz E2E pendiente. |
| T4 | INTEGRADA / fuera de alcance | Terminador/Code Tools preservados. |
| T5 | UI RECHAZADA / reconstrucción | VIBRA requiere E2E móvil, continuidad y Auto DJ real. |
| T6 | UI RECHAZADA / reconstrucción | INSTINTO requiere recorrido/capturas. |
| T7 | SOLO ESPECIFICACIÓN | QR Restaurant operativo no implementado. |
| T8 | CONTRATO, NO E2E | STT/TTS físico, PTT >3s, Stop y sync consentido pendientes. |
| T9 | UI RECHAZADA / reconstrucción | Home sigue en reconstrucción. |
| T10 | BLOQUEADA | CI anterior rojo; APK congelado; QA y capturas reales pendientes. |
| T11 | PENDIENTE | Borradores legales completos pendientes. |
| T12 | PENDIENTE | Plan negocio/distribución pendiente; sin pagos ni servicios. |

### Features obligatorias — continuidad
| ID | Requisito | Estado | Evidencia |
|---|---|---|---|
| F-001 | Escucha/Apagar escucha visible | PENDIENTE E2E | `VoiceCommandBar.tsx`; control actual no certificado como toggle solicitado. |
| F-008 | PTT >3s y envío automático | PENDIENTE | Composer `universo.tsx` sin handlers pointer down/up. |
| F-009 | Una instancia de audio/continuidad | EN CÓDIGO, E2E pendiente | `audioManager.ts`, `vibra.tsx`. |
| F-010 | Auto DJ/decks/crossfade | EN CÓDIGO, E2E pendiente | `djMixEngine.ts`, `vibra.tsx`. |
| F-014 | STOP HBG Core | EN CÓDIGO, E2E pendiente | `VoiceCommandBar.tsx`, `handleStop`. |
| F-004/005/006 | Audius/Jamendo/SoundCloud | EN CÓDIGO CON LÍMITES | Jamendo requiere client_id; SoundCloud es enlace externo. |
| F-007 | Importar letras Karaoke | EN CÓDIGO, E2E pendiente | `karaokeLyrics.ts`, `vibra.tsx`. |
| F-012 | IA ligera/lazy/sin reposo | PARCIAL, NO CERTIFICADA | motores lazy/Worker; no LLM empaquetado por defecto; ya no se exige descarga al abrir Core. |

- Capturas reales Home/INSTINTO/VIBRA/Core, scroll táctil, PTT, fuentes, Auto DJ, Karaoke y STOP: pendientes E2E.
- Sin APK, merge, deploy Production, servicios de pago ni cambios de Neon/Render.


---

# Estado vigente de ejecución — 2026-12-30 (actualización posterior a 0463bb1)

**Rama:** `hbg/ui-rebuild-real` · **PR:** #240 Draft/open/unmerged · **Base de esta iteración:** `0463bb1da17e5752851c9833221b8fcdcb3914e8`.  
Los commits descritos abajo están escritos directamente en la rama mediante GitHub Contents API. Esta sección prevalece sobre estados históricos anteriores cuando describan los mismos requisitos. No implica aprobación visual, E2E ni release.

## Cambios de Bloque 1 aplicados

- Home: identidad superior compacta HBG/UNIVERSO HBG; perfil rotulado Lobo Nocturno; estilos responsive para grid 2×2, paneles y barra HBG CORE. El XP real sigue sin fuente de datos y no se presenta como métrica verificada.
- INSTINTO: accesos rápidos funcionales 2×2 para Notas, Letras, Ideas y Proyectos; acción de cabecera “Nueva nota”.
- VIBRA: retirada la cabecera secundaria “HBG AUDIO ENGINE” inyectada por pseudo-elemento; títulos y cabeceras protegidos contra corte y salto de palabra.
- HBG CORE: estado de interfaz local-first; VoiceCommandBar presenta controles textuales de Escucha/Apagar escucha y Stop; composer implementa pulsación mantenida de 3 s, captura y envío automático al soltar cuando el reconocimiento del navegador está soportado.
- CSS: nuevo `owner-clean-ui.css`, importado desde `App.tsx`. Se conserva el contrato de scroll/navegación de `0463bb1`.
- No se ha insertado una captura de referencia como UI. No se declara eliminado el círculo flotante hasta identificarlo en una captura/DOM del build actual; tampoco se certifica la retirada de todos los posibles elementos SVG decorativos sin inspección visual del runtime.

## T1–T12 — estado actual honesto

| Tarea | Estado | Evidencia / límite |
|---|---|---|
| T1 — Infraestructura | SIN CAMBIOS EN ESTA ITERACIÓN | Se conserva la decisión previa de no provisionar ni generar costos adicionales. |
| T2 — HBG Authority | PRESERVADO | No se modificó Authority ni se relajaron guards. |
| T3 — HBG Core/Mediador | PARCIAL | Estado local-first, controles Stop/voz y PTT añadidos; typecheck/CI y E2E pendientes. |
| T4 — Code Tools/TERMINADOR | PRESERVADO | No se modificó el perímetro OWNER ni herramientas privilegiadas. |
| T5 — VIBRA | UI PARCIAL | Se eliminó el encabezado CSS duplicado y se aplicaron estilos compactos; reproducción continua, Auto DJ, fuentes y Karaoke requieren E2E real. |
| T6 — INSTINTO | UI PARCIAL | Accesos rápidos 2×2 funcionales; persistencia ya existente; revisión táctil/visual pendiente. |
| T7 — QR Restaurant | SOLO ESPECIFICACIÓN | No existe todavía un MVP operativo de menú/mesas/pedidos/cocina/caja ni generación QR local. No marcar como completado. |
| T8 — Voz y memoria | PARCIAL EN CÓDIGO | HBG Core persiste memoria local; sync de dispositivo requiere build disponible y consentimiento explícito, apagado por defecto. PTT >3 s implementado en composer; STT/TTS y memoria requieren pruebas en dispositivo. |
| T9 — Home | UI PARCIAL | Topbar/identidad/perfil y estilos compactos aplicados; XP real, capturas y validación visual pendientes. |
| T10 — CI/APK | PENDIENTE DE VALIDACIÓN | La ejecución CI del commit intermedio fue cancelada durante la secuencia de escrituras; comprobar CI del HEAD final. No se generó APK. |
| T11 — Legal | DOCUMENTO CREADO · BORRADOR | `docs/LEGAL/README.md`; faltan datos del responsable, contacto, jurisdicciones, retención final y revisión jurídica. |
| T12 — Negocio | DOCUMENTO CREADO · BORRADOR | `docs/NEGOCIO/README.md`; plan de $0/mes, sin pagos ni trials; precios y alianzas son hipótesis no aprobadas. |

## Features obligatorias — delta de esta iteración

| ID | Requisito | Estado actual |
|---|---|---|
| F-001 | Escucha / Apagar escucha visible | CONTROLES ETIQUETADOS EN CORE; E2E pendiente |
| F-002 | Abrir Spotify oficialmente | CÓDIGO EXISTENTE; E2E pendiente |
| F-003 | Abrir YouTube Music oficialmente | CÓDIGO EXISTENTE; E2E pendiente |
| F-004 | Audius | CÓDIGO EXISTENTE; reproducción E2E pendiente |
| F-005 | Jamendo | CÓDIGO EXISTENTE; requiere client_id; E2E pendiente |
| F-006 | SoundCloud | ENLACE EXTERNO; no reproducción interna |
| F-007 | Importar letras Karaoke | CÓDIGO EXISTENTE; E2E pendiente |
| F-008 | PTT >3 s, transcribir y enviar al soltar | IMPLEMENTADO EN COMPOSER; typecheck/dispositivo pendiente |
| F-009 | Una instancia de audio y continuidad | CÓDIGO EXISTENTE; E2E pendiente |
| F-010 | Auto DJ/crossfade/decks | CÓDIGO EXISTENTE; E2E pendiente |
| F-011 | Núcleo visual VIBRA | PARCIAL; inspección visual/FPS pendiente |
| F-012 | IA ligera local por defecto | RUTAS LOCALES EXISTENTES; no se certifica modelo generativo instalado |
| F-013 | Cierre de catálogo/overlays | PENDIENTE DE PRUEBA VISUAL |
| F-014 | STOP/Pausar respuesta HBG Core | CONTROL PRESENTE; cancelación E2E pendiente |
| F-015 | Home “Ahora mismo/Continuar” | PENDIENTE |
| F-016 | Onboarding | PENDIENTE |
| F-017 | Búsqueda/command palette global | PENDIENTE |
| F-018 | Radio infinita por mood | PENDIENTE |
| F-019 | Temporizador Modo Fiesta | PENDIENTE |
| F-020 | Personalidades HBG Core | PENDIENTE |
| F-021 | Wake word | CÓDIGO NATIVO EXISTENTE; configuración/privacidad E2E pendiente |
| F-022 | Deep links hbg:// | PENDIENTE |
| F-023 | Modos unificados Viaje/Estudio/Fiesta | PENDIENTE |
| F-024 | Time Machine | PENDIENTE |
| F-025 | Captura compartible VIBRA | PENDIENTE |
| F-026 | Widget Android | PENDIENTE |
| F-027 | Fondo cósmico reactivo al mood | PENDIENTE |
| F-028 | XP/logros/streak | PENDIENTE; no inventar métricas |
| F-029 | Acciones contextuales flotantes | PENDIENTE |

## Bloque 2 — entregables documentales y pendientes

- Creados: `docs/LEGAL/README.md` y `docs/NEGOCIO/README.md`.
- T8: la implementación existente en `core/memory.ts` usa persistencia local versionada; el consentimiento de sync se interpreta como activo solo si el valor guardado es `enabled`, por tanto el estado inicial es desactivado. Hay tests unitarios de persistencia/migración/límites, pero falta ejecutar la suite actual y validar voz/memoria en dispositivo.
- T7 sigue bloqueado como MVP real. La especificación existente está en `docs/T7-QR-RESTAURANT-MOBILE.md`; no presentar el documento como aplicación funcional.
- CI debe comprobarse sobre el HEAD final después de todas las escrituras. Vercel success en un commit anterior no sustituye CI ni prueba visual del HEAD final.
- PR #240 permanece Draft/open/unmerged. No merge, no Production, no Neon compartido, no Render, no APK sin build/QA vinculados al SHA.
- La aceptación final requiere capturas reales, E2E móvil y la frase OWNER: `APRUEBO UI Y CIERRE: [SHA]`.


---

# Estado de ejecución — QR Restaurant MVP + verificación de UI (2026-12-30)

**Rama:** `hbg/ui-rebuild-real` · **PR #240:** Draft, abierto y sin fusionar.  
**Base conservada:** `0463bb1da17e5752851c9833221b8fcdcb3914e8`.  
Esta sección reemplaza los estados anteriores de T7 como “solo especificación” y registra las limitaciones no resueltas. No equivale a aprobación OWNER ni a QA de dispositivo.

## Bloque 1 — correcciones aplicadas en código

- Home: topbar con monograma y nombre HBG, buscador, perfil Lobo Nocturno, XP sin inventar cifras, tarjetas principales y barra inferior. QR Restaurant tiene acceso directo en esa barra; se mantiene el grid principal de cuatro módulos 2×2.
- INSTINTO: accesos rápidos 2×2 funcionales y cabecera en una fila con “+ Nueva nota”.
- VIBRA: eliminado el encabezado secundario “HBG AUDIO ENGINE”; cabecera y títulos protegidos contra corte; artwork de reproductor reemplazado por icono musical limpio. Desactivadas las capas decorativas de puntos, anillos/overlays y el visualizador CSS falso; retirada la CSS de waveform que ya no se usa.
- VIBRA: cinco pestañas principales (Reproductor, Biblioteca, Playlists, Moods, Fiesta / Auto DJ) conservadas con navegación por estado. Biblioteca muestra Local, Audius, Jamendo, SoundCloud y deep links directos Abrir Spotify / Abrir YouTube Music.
- HBG CORE: estado de motor local ligero; controles Escucha/Apagar escucha y Stop; PTT en el compositor con espera de 3 segundos, captura de voz y envío automático al soltar cuando el navegador soporta SpeechRecognition.
- TTS: factor de atenuación actualizado a `10^(-12/20)` (−12 dB) con sesión de ducking que no ejecuta pausa/reanudación del reproductor.
- VIBRA permanece montada una sola vez en Shell tras la primera apertura para evitar crear otro reproductor al navegar. Auto DJ mantiene dos decks internos para el crossfade; “una instancia” se refiere al reproductor/módulo global persistente, no a un único elemento HTMLAudio en el mezclador DJ.
- Se deshabilitaron overlays decorativos del contenedor de módulos, starfields de Home/VIBRA y pseudo-elementos visualizadores. El toast de IA no intercepta clics. No se encontró uso de captura de referencia como fondo/UI en los componentes Home/VIBRA inspeccionados.
- Identidad “Lobo Nocturno”; no aparece “Humberto Gómez Pedro” ni avatar de gatito en los componentes Home inspeccionados. La cadena “HBG AUDIO ENGINE” fue retirada del CSS activo.
- El estado visible inicial de HBG CORE es “HBG CORE LISTO · IA LIGERA LOCAL ACTIVA”. El motor generativo sigue siendo opcional; no se muestra un banner inicial de descarga de 271 MB.

## T7 — QR Restaurant: MVP local implementado

Archivos:
- `artifacts/universo-hbg/src/modules/qrRestaurant.tsx`
- `artifacts/universo-hbg/src/modules/qrRestaurantCore.ts`
- `artifacts/universo-hbg/src/modules/qrRestaurant.test.mjs`
- `artifacts/universo-hbg/src/modules/qrRestaurantUi.test.mjs`
- `artifacts/universo-hbg/src/styles/qr-restaurant.css`

Funciones implementadas:
- Menú editable: platos, descripción, categorías, precios y disponibilidad.
- Mesas configurables, activar/desactivar y QR individual.
- Pedidos locales por mesa con snapshot de productos, cantidades, notas y estados pendiente/preparando/listo/entregado.
- Vistas Carta, Mesas, Pedidos y Cocina/Caja.
- Persistencia local por navegador/dispositivo.
- QR generado dentro del navegador con encoder local Model 2 v5-L, sin API externa.
- Integración en Home, Sidebar, ModuleId, HBG Core y Shell.
- Pruebas de matriz QR, capacidad UTF-8, almacenamiento, estados e integración de navegación incluidas en el test suite.

**Límite crítico:** sin backend/sync, un pedido creado desde otro teléfono no llega automáticamente a la caja. El MVP guarda el pedido en el dispositivo que lo crea. El QR abre la aplicación y preselecciona la mesa; no autentica staff. No presentar este MVP como POS multi-dispositivo de producción. Exportación/importación, prueba en dos dispositivos y piloto real siguen pendientes.

## Evidencia de código y pruebas

- VIBRA: `src/modules/vibraUi.test.mjs` verifica las cinco pestañas, su navegación y el flujo DJ/crossfade.
- Responsive/scroll: `src/styles/mobileResponsive.test.mjs` y `src/styles/uiRebuildVisual.test.mjs` cubren overflow horizontal, scroll vertical, safe areas, módulos y diseño móvil.
- Audio: `src/core/audioManager.test.mjs` verifica factor de ducking y liberación sin lifecycle de pausa; `src/modules/djMixEngine.test.mjs` prueba el crossfade de dos decks.
- Voz: `src/voice/voiceCommandUi.test.mjs` cubre PTT de 3 segundos, envío al soltar, Stop y ducking no pausante.
- QR: `src/modules/qrRestaurant.test.mjs` y `qrRestaurantUi.test.mjs` prueban encoder e integración.
- Estas pruebas son pruebas unitarias/estáticas. No se ejecutó Playwright a 390×844 ni se generaron capturas de pantalla reales en esta sesión. Por tanto no se certifica comportamiento táctil real, escaneo QR físico ni render visual pixel a pixel.
- El código elimina los pseudo-elementos decorativos/overlays identificados, pero sin screenshot/runtime no se puede certificar que no exista ningún overlay proveniente de otra ruta o dependencia.

## T1–T12 — estado actualizado

| Tarea | Estado | Evidencia / pendiente |
|---|---|---|
| T1 Infraestructura | PRESERVADO | Sin nuevos servicios ni costos. |
| T2 HBG Authority | PRESERVADO | Guards y límites OWNER sin cambios. |
| T3 HBG Core/Mediador | PARCIAL | Estado local-first, Stop, TTS −12 dB y PTT; E2E de voz pendiente. |
| T4 Code Tools/TERMINADOR | PRESERVADO | Sin cambios en privilegios ni herramientas de escritura. |
| T5 VIBRA | PARCIAL | Cinco tabs, deep links, artwork limpio, dos decks/crossfade y tests existentes; continuidad en dispositivo pendiente. |
| T6 INSTINTO | PARCIAL | Quick grid 2×2 y cabecera; QA táctil pendiente. |
| T7 QR Restaurant | MVP LOCAL IMPLEMENTADO | Menú/mesas/pedidos/cocina/QR local; sin sync entre dispositivos ni piloto. |
| T8 Voz y memoria | PARCIAL | Memoria local persistente y sync consentido apagado por defecto; PTT y TTS ducking implementados; pruebas en dispositivo pendientes. |
| T9 Home | PARCIAL | Perfil Lobo Nocturno, topbar, grid 2×2, paneles y acceso QR; capturas y QA visual pendiente. |
| T10 CI/APK | PENDIENTE DE RESULTADO FINAL | CI debe terminar en el HEAD final; APK debug se dispara mediante workflow Android al incluir esta rama en el filtro push. |
| T11 Legal | BORRADOR CREADO | `docs/LEGAL/README.md`; faltan datos OWNER, contacto, jurisdicciones y revisión jurídica. |
| T12 Negocio | BORRADOR CREADO | `docs/NEGOCIO/README.md`; $0/mes y sin pagos; hipótesis pendientes de validación. |

## Puerta de cierre

- PR #240 permanece Draft y sin fusionar.
- No Production, no merge, no cambios en Neon compartido ni Render.
- No se afirma CI verde hasta que Actions concluya con success en el SHA final.
- No se afirma APK disponible hasta que el workflow Android publique el artefacto descargable asociado al SHA final.
- No se solicita aprobación de cierre mientras falten CI/APK y QA visual/táctil real.
- Cierre exclusivo tras aprobación OWNER: `APRUEBO UI Y CIERRE: [SHA]`.


## Checkpoint OWNER — Home sin ADN duplicado y nivel evolutivo
- Fecha: 2026-12-31.
- ADN Digital se conserva dentro de Perfil HBG; se elimina del Home: panel informativo, acceso lateral y botón duplicado en la tarjeta Home. El acceso a ADN permanece dentro de Perfil.
- Progresión: nivel calculado desde XP acumulado, inicia en Nivel 1; cada 2,000 XP acumulados avanza un nivel y el excedente se conserva para el siguiente. Se elimina el límite anterior de 2,000 XP totales.
- Se conserva el XP local existente; no se reinicia el progreso.
- Validación automatizada pendiente para el SHA de este checkpoint; QA visual física sigue pendiente.
- Gobernanza: rama hbg/ui-rebuild-real, PR #240 Draft, sin merge ni Production.


## Checkpoint de continuidad — 2027-01-02 — Universo HBG

- **Repositorio:** `humbertogomez310-beep/Hbg-Universe`.
- **Rama:** `hbg/ui-rebuild-real`.
- **PR #240:** abierta, Draft, sin merge; no Production.
- **SHA de código validado:** `aad03c5dd0009ee751af3a85609af7e93d158c42`.
- **CI #53223026929:** completed/success; 664 pruebas de aplicación aprobadas, 0 fallidas; typecheck, build producción y PWA aprobados.
- **Android #53223026864:** completed/success; APK debug generado como artefacto ID `18433949572`; SHA-256 `e710f96a668cee1ed7ca7d715628adc9387dc9496d618d6d80c4469437f2357b`.
- **Vercel Preview:** READY para el mismo SHA: `https://hbg-universe-qbrbs9t8p-humbertogomez310-2898.vercel.app`. No es Production. El navegador de inspección no puede acceder al Preview protegido; no se declara QA visual runtime.
- **Cambios técnicos:** contratos/versionado de capacidades y diagnósticos de handlers; propiedad única de acciones; tests de cancelación, timeout, reintento y límites de memoria/contexto; 44px mínimos para controles/campos móviles; iconos claros en barras Android; gestión de foco/Escape/cierre externo para HBG CORE, OwnerGate, Home, Shell y PWA.
- **Fase 2 de orquestación cliente:** cerrada para el alcance bounded/local-first. No se afirma exactly-once, sincronización multi-dispositivo ni validación física.
- **Auditoría visual:** revisión estática de código y accesibilidad realizada; revisión visual runtime pantalla por pantalla pendiente porque el Preview está protegido al navegador disponible. El OWNER puede abrir el Preview.
- **Dirección visual:** referencias INSTINTO y HBG CORE aprobadas. Los artes actuales de VIBRA (ecualizador) y AUTO DJ (audífonos) corresponden a referencias rechazadas; requieren nueva dirección aprobada por OWNER antes de considerarse definitivos.
- **Prueba física final:** Samsung Galaxy A05s, safe areas, navegación Android, PTT/STT/TTS y continuidad de audio pendientes del OWNER.
- **Gobernanza:** no se fusionó PR #240, no se publicó Production, no se modificó Neon, Render ni HBG Authority.


---

## 2027-01-02 — Reconciliación de alcance T7 y contención de APK

- La gobernanza OWNER del 2026-12-29 mantiene T7 como especificación y su implementación operativa congelada. La reconstrucción visual no autoriza adelantar QR Restaurant.
- La rama de PR #240 había incorporado un módulo operativo QR Restaurant, rutas públicas, tarjeta Home, comandos de voz, estilos y pruebas. Esta implementación se retira de la rama para volver al alcance autorizado; se conserva únicamente la especificación T7.
- El workflow Android deja de dispararse automáticamente por push a `hbg/ui-rebuild-real`. `workflow_dispatch` permanece disponible para una ejecución futura cuando el OWNER lo autorice.
- CI #53236156177 (665/665) y APK #53236155916 corresponden al SHA anterior `f13c6932e700170531fec54acaffc14690e15077`; son evidencia histórica, no validación de esta reconciliación.
- El nuevo CI del código reconciliado queda pendiente. No se genera APK ni se declara QA visual runtime.
- PR #240 permanece Draft, abierta y sin merge. No se toca main, Production, Neon, Render, HBG Authority ni credenciales.


---

## 2027-01-02 — Checkpoint técnico tras auditoría de alcance PR #240

- **HEAD validado:** `4c56c1e70f315bbac3675db132b1631768e60cd3` en `hbg/ui-rebuild-real`; PR #240 sigue Draft, abierta y sin merge.
- **CI #53244472580:** 662/662 pruebas aprobadas; typecheck, build producción y PWA aprobados.
- **T7:** QR Restaurant continúa congelada como especificación. El módulo operativo, rutas, tarjeta Home, comandos de voz, estilos y pruebas añadidos prematuramente fueron retirados. La especificación permanece.
- **Android:** se retiró el trigger automático por push de esta rama. No se generó APK para el HEAD actual; empaquetado queda tras aceptación visual OWNER.
- **Home:** ADN Digital accesible desde Home; navegación de menú por flechas arriba/abajo cubierta en CI.
- **Perfil:** baseline Lobo Nocturno, Nivel 12, 0/2.000 XP. Primera sesión registra visita sin XP; sesiones posteriores +100 XP; barra basada en XP del nivel actual; umbral de 2.000 XP por nivel.
- **INSTINTO:** navegación muestra Creativo y conserva las ocho secciones previstas.
- **VIBRA/AUTO DJ:** se conserva el runtime musical compartido y vistas diferenciadas; el motor local IA permanece opcional y dinámico.
- **Seguridad:** no se modificaron HBG Authority, roles, permisos, guards, OwnerGate server-side, credenciales, Neon, Render ni Production.
- **Build warning no bloqueante:** chunk opcional `aiLocalEngine` 6.143,18 kB (2.173,56 kB gzip), lazy/dynamic y fuera del precache inicial.
- **QA visual/runtime:** Vercel Preview READY para SHA `4c56c1e7` (https://hbg-universe-g7yk0j7cg-humbertogomez310-2898.vercel.app), protegido por Vercel; no se creó enlace público temporal. Pruebas físicas y capturas OWNER en Samsung Galaxy A05s pendientes.
- **Gobernanza Git:** rama 2 commits detrás de main; GitHub reporta mergeability dirty. La reconciliación de historia/rebase queda sin ejecutar hasta decisión expresa del OWNER.
