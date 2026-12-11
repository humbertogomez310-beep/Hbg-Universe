# Auditoría técnica detallada — HBG-04 (Auditoría y hardening)
**Fecha de inspección:** 2026-12-11  
**Repositorio:** `humbertogomez310-beep/Hbg-Universe`  
**Rama auditada:** `integration/universe-hbg-mainline-2026-12-10`  
**Commit de código:** `818af6f2c1ecad132be8e499f517ea9592e020aa`  
**Alcance:** implementación, base de datos, permisos, registro de eventos, manejo de fallos, evidencia criptográfica y pruebas automatizadas.

## 1. Dictamen ejecutivo

**Resultado:** controles de auditoría y hardening implementados e integrados; CI general aprobada en el commit auditado. La validación Android del mismo commit se registra de forma independiente.

La solución tiene varias capas complementarias: sanitización de metadatos en aplicación, append-only en PostgreSQL, rol runtime de mínimo privilegio, comprobación de ese rol al arrancar producción y checkpoints externos firmados por el OWNER. No depende de que la aplicación sea la única barrera para preservar el historial.

El diseño no ofrece inmutabilidad absoluta frente a un superusuario o propietario de tabla. Ese límite está reconocido en la documentación del propio proyecto. El checkpoint firmado permite detectar modificaciones del prefijo histórico después de anclarlo, siempre que la clave privada del OWNER permanezca fuera del dominio comprometible.

## 2. Inventario de superficies revisadas

| Superficie | Archivo o artefacto | Resultado |
|---|---|---|
| Sanitización y escritura | `artifacts/api-server/src/lib/audit.ts` | Revisado |
| Pruebas del registro | `artifacts/api-server/src/lib/audit.test.mjs` | Revisado; se corrigió el gating |
| Endpoint de lectura | `artifacts/api-server/src/routes/audit.ts` | Revisado |
| Montaje de rutas | `artifacts/api-server/src/routes/index.ts` | Ruta audit montada |
| Esquema | `lib/db/src/schema/hbg.ts` | Revisado |
| Append-only | `lib/db/migrations/0002_hbg_audit_append_only.sql` | Revisado |
| Triggers ALWAYS | `lib/db/migrations/0003_hbg_audit_always_triggers.sql` | Revisado |
| Rol de runtime | `lib/db/migrations/0004_hbg_runtime_role.sql` | Revisado |
| Guard de privilegios | `lib/db/src/runtimeRoleGuard.ts` | Revisado |
| Arranque API | `artifacts/api-server/src/index.ts` | Revisado |
| Separación de credenciales | `lib/db/connectionConfig.test.mjs` y configuración importada | Revisado |
| Evidencia externa | `scripts/hbg-audit-evidence.mjs` | Revisado |
| Pruebas criptográficas | `scripts/hbg-audit-evidence.test.mjs` | Revisado |
| Procedimiento operativo | `docs/HBG-AUDIT-CHECKPOINTS.md` | Revisado |
| CI | `.github/workflows/hbg-universe-ci.yml` | Revisado |

## 3. Hallazgos técnicos por control

### 3.1 Sanitización de metadatos

`recordAudit` acepta un escritor inyectable, lo que permite probar el comportamiento sin conectarse a PostgreSQL. Antes de insertar:

- Elimina recursivamente claves que coinciden con patrones de secretos, tokens, contraseñas, credenciales, cookies, claves privadas, API keys, bearer y session IDs.
- Redacta valores de texto que contienen marcadores sensibles.
- Convierte buffers en `[REDACTED_BINARY]`.
- Detecta ciclos y los representa como `[CIRCULAR]`.
- Normaliza fechas válidas a ISO y fechas inválidas a null.
- Convierte números no finitos a null.
- Omite valores no serializables y transforma bigint a texto.
- Convierte el objeto final a objetos JSON planos antes de persistir.

**Valoración:** buen control defensivo en profundidad para metadatos JSON. La detección por palabras puede redactar algunos valores legítimos que contengan términos como “token”; es un falso positivo conservador, no una fuga. Los campos superiores `action`, `resource` y `errorCode` deben seguir recibiendo identificadores/códigos controlados, no secretos ni contenido arbitrario.

### 3.2 Persistencia append-only en PostgreSQL

La migración `0002`:

- Retira la FK de `actor_user_id` a usuarios para que el historial conserve el ID histórico aunque se elimine el usuario.
- Crea un trigger BEFORE UPDATE OR DELETE que rechaza mutaciones.
- Crea un trigger BEFORE TRUNCATE que rechaza el vaciado completo.
- Revoca UPDATE, DELETE y TRUNCATE a PUBLIC.

La migración `0003` habilita ambos triggers como ALWAYS, por lo que también se ejecutan en modo replica, y revoca además el privilegio TRIGGER a PUBLIC.

**Valoración:** la inmutabilidad ordinaria se aplica en la frontera de base de datos, no solo en el código de la API. La política no debe describirse como invulnerable: el dueño de la tabla puede alterar/eliminar triggers y el superusuario permanece dentro de una frontera de confianza superior.

### 3.3 Rol y credenciales de runtime

La migración `0004` crea `hbg_runtime` como NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION y NOBYPASSRLS. Le concede:

- Acceso de lectura/inserción a `hbg_audit_events`.
- Solo lectura a `hbg_schema_migrations`.
- Privilegios de operación necesarios en las tablas de aplicación enumeradas.
- Sin CREATE en el esquema público.

La configuración separa `HBG_DATABASE_URL` de `HBG_MIGRATION_DATABASE_URL`. En producción no se acepta el fallback heredado como credencial runtime ni una credencial compartida con migraciones.

El guard de arranque consulta catálogos PostgreSQL y valida que el login actual:

- Sea miembro de `hbg_runtime`.
- No sea superusuario ni tenga capacidades elevadas.
- No sea dueño de tablas, esquemas ni de la base actual.
- No herede membresías inesperadas o roles privilegiados.
- Pueda leer e insertar auditoría, pero no actualizar, borrar, truncar ni administrar triggers.
- Solo pueda leer la tabla de migraciones.
- No pueda crear objetos en el esquema público.

En producción, un rol conectado pero sobreprivilegiado provoca bloqueo de arranque. Una indisponibilidad temporal de base de datos se registra y la API permanece no lista para operar correctamente, en lugar de simular que la verificación fue exitosa.

**Valoración:** separación de funciones sólida y verificable. La puesta en producción requiere que el administrador de PostgreSQL cree un login separado y lo agregue a `hbg_runtime`; la migración deliberadamente no crea ni expone ese login.

### 3.4 Lectura de auditoría

`GET /api/audit` exige `universe.audit.read`, permiso incluido en el conjunto OWNER y no en los roles ordinarios. La consulta ordena por fecha descendente y limita la respuesta entre 1 y 250 eventos.

**Valoración:** control de acceso y límite de volumen presentes. No hay cursor ni paginación en esta ruta. Para historiales mayores a 250 eventos debe utilizarse el procedimiento de exportación completa documentado con una cuenta de solo lectura. No se debe presentar el endpoint como exportación íntegra.

### 3.5 Cobertura de eventos y comportamiento fail-closed

La búsqueda de usos de `recordAudit` encontró cobertura en:

- Autenticación: intentos fallidos, acceso correcto, reactivación OWNER y cierre de sesión.
- Permisos temporales: creación y revocación de grants.
- Terminador IA: autorización, propuestas, denegaciones y cambios de estado.
- Code Tools: inspección, lectura, escritura, eliminación y ejecución bloqueada.
- Registro de aplicaciones: eventos de inicialización/registro.

Las rutas de Terminador bloquean la operación si no pueden escribir la evidencia requerida. Code Tools registra intención antes de escritura/eliminación y después intenta registrar el resultado; si falla la escritura posterior, devuelve `AUDIT_RESULT_UNAVAILABLE` y avisa expresamente que el recurso puede haber cambiado.

**Valoración:** se evita continuar silenciosamente cuando falta una evidencia obligatoria. En operaciones ya ejecutadas no es posible revertir de forma segura solo porque falle el registro posterior; el evento de intención y la respuesta de error permiten detectar esa incertidumbre.

### 3.6 Checkpoints criptográficos externos

La utilidad `scripts/hbg-audit-evidence.mjs`:

- Ordena eventos cronológicamente y usa el ID como desempate.
- Canonicaliza JSON para producir hashes deterministas.
- Calcula una cadena SHA-256 encadenada desde un hash cero.
- Firma el checkpoint con Ed25519.
- Verifica con clave pública, sin revelar la clave privada.
- Detecta cambios, eliminaciones, reordenamientos y reconstrucciones del prefijo anclado.
- Permite anexar nuevos eventos después del prefijo verificado.
- Conserva verificación de checkpoints HMAC v1; los nuevos se crean en Ed25519 v2.
- Rechaza guardar la clave privada dentro del repositorio, incluso mediante symlink; crea el archivo privado con permisos restringidos y no sobrescribe archivos existentes.

**Valoración:** buen control de evidencia independiente. La clave privada no debe entrar en GitHub, CI, chat, PostgreSQL ni servidores. El primer checkpoint requiere que OWNER revise la historia previa; no demuestra retrospectivamente que nunca hubo manipulación antes del anclaje.

## 4. Pruebas y evidencia automatizada

### 4.1 Pruebas de auditoría

La suite cubre:

- Redacción recursiva de claves y valores sensibles.
- Objetos anidados, arrays y referencias circulares.
- Compatibilidad JSON de metadatos.
- Propagación de errores del escritor para comportamiento fail-closed.
- Rechazo de UPDATE, DELETE y TRUNCATE.
- Preservación del ID histórico del actor tras eliminar al usuario.
- Triggers ALWAYS y ausencia de privilegios de mutación para PUBLIC.
- Rol runtime NOLOGIN y grants append-only.
- Límites de privilegios, propiedad de objetos y frontera superuser/owner.

### 4.2 Pruebas de evidencia externa

La suite de `hbg-audit-evidence.test.mjs` cubre determinismo, compatibilidad HMAC v1, verificación Ed25519, clave pública incorrecta, modificación del historial anclado, anexado posterior, firma inválida, checkpoints malformados, generación segura de claves, permisos del archivo privado y rechazo de rutas/symlinks dentro del repositorio.

### 4.3 Corrección del gating de pruebas

Se corrigió una interacción sutil de entorno: la URL ficticia necesaria para importar el módulo sin conexión no debe convertirse en evidencia de que existe una base real. La variable `hasDatabaseUrl` se captura antes del fallback. Así las pruebas unitarias puras corren sin PostgreSQL y las pruebas que dependen de base siguen omitidas cuando no hay una conexión real.

### 4.4 CI

- PR #132, run `48664946231`: SUCCESS.
- Merge commit #132 `e86abeb9`, run `48696403229`: SUCCESS.
- PR #137, CI `48696474208`: SUCCESS.
- PR #137, Android `48696474230`: SUCCESS.
- Merge commit final de código `818af6f2`, CI post-merge `48696718218`: SUCCESS.
- Android post-merge `48696718132`: registrar resultado final al cerrar esta ejecución.

CI incluye PostgreSQL efímero, migraciones, login runtime restringido, pruebas API, pruebas de aplicación, typecheck, build de producción y build PWA. La workflow Android compila la app web y genera el APK debug; su aprobación no equivale a prueba física en teléfono.

## 5. Hallazgos residuales y tratamiento

| ID | Hallazgo / límite | Severidad | Tratamiento |
|---|---|---|---|
| AUD-01 | La API de lectura solo devuelve hasta 250 eventos y no pagina. | Media | Exportación completa de solo lectura ya documentada; paginación API puede añadirse como mejora. |
| AUD-02 | Owner de tabla/superusuario pueden alterar controles PostgreSQL. | Alta, por frontera privilegiada | Límite documentado; checkpoint externo firmado detecta alteraciones posteriores al anclaje. Mantener credenciales administrativas fuera del runtime. |
| AUD-03 | Primer checkpoint no prueba la historia anterior al anclaje. | Media | OWNER debe revisar el historial y custodiar checkpoint/clave en dominio independiente. |
| AUD-04 | Fallo de escritura de auditoría después de una mutación de archivo puede dejar resultado incierto. | Media | Se registra intención antes y la API devuelve `AUDIT_RESULT_UNAVAILABLE`; revisar recurso antes de reintentar. |
| AUD-05 | El login limiter es local al proceso, no compartido entre réplicas. | Media, adyacente | Mantenerlo como defensa local; evaluar limitador compartido antes de escalar API multi-instancia. |
| AUD-06 | No hay base productiva desplegada ni checkpoint real firmado. | Operativo | No crear infraestructura sin autorización. El código y procedimiento están listos; la línea base real requiere OWNER y entorno productivo autorizado. |
| AUD-07 | En logout, la revocación de sesión ocurre antes de insertar el evento de auditoría; si falla la escritura, la sesión puede quedar revocada aunque la respuesta sea 503. | Baja | La sesión queda invalidada (comportamiento seguro); si se requiere consistencia transaccional estricta, mover revocación y evento a una transacción compartida. |
| AUD-08 | No se encontró una prueba de integración dedicada al endpoint GET /api/audit; su middleware de permisos se apoya en la cobertura general de HBG Authority. | Baja | Añadir prueba de ruta para OWNER/anónimo/usuario ordinario y límite máximo 250 cuando se amplíe la suite de rutas API. |

Los puntos AUD-01 a AUD-06 son límites explícitos, no fallos ocultos ni evidencia de que la CI haya probado un entorno productivo.

## 6. Recomendaciones de continuidad

1. Mantener el login de runtime fuera de la propiedad de tablas y bases de datos.
2. No permitir que la clave privada OWNER llegue al repositorio o a la CI.
3. Cuando exista un entorno productivo autorizado, generar la clave offline, revisar la historia completa y crear el primer checkpoint fuera de PostgreSQL.
4. Considerar paginación/cursor para la vista de auditoría sin sustituir la exportación completa.
5. Mantener pruebas PostgreSQL activas en CI y unitarias independientes del servicio local.
6. Cualquier cambio que afecte autoridad, grants, Terminador o Code Tools debe conservar escritura de auditoría fail-closed.

## 7. Conclusión

HBG-04 queda técnicamente integrado y validado por la CI general del commit `818af6f2`. El diseño combina defensa de aplicación, controles PostgreSQL, separación de credenciales y evidencia criptográfica independiente. Los límites del modelo de confianza y las tareas de activación productiva están identificados expresamente.

Este informe no certifica despliegue, base productiva, checkpoint firmado real ni prueba física del ecosistema. La única prueba manual del usuario permanece reservada para la sesión final integral en un dispositivo real.
