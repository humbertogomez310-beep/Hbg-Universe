# HBG Authority T2 — auditoría de controles y evidencia

Fecha de auditoría: 2026-12-29. Base revisada: main después de integrar T1 (#231). Esta auditoría es de código y pruebas; no es una prueba de penetración ni certifica un despliegue productivo.

## Matriz de controles

| Área | Controles existentes en el código | Pruebas/evidencia |
| --- | --- | --- |
| Identidad y autenticación | Identidad cargada server-side desde hbg_users; credencial comparada con hash; validación de username; bootstrap OWNER solo usa la identidad OWNER existente; respuesta fail-closed ante indisponibilidad de Authority/DB. | hbgAuth.test.mjs; nueva prueba de rutas authRoutes.test.mjs. |
| Roles | owner, user, system; asignación server-side; roles desconocidos reciben conjunto vacío (default-deny); snapshots de permisos inmutables. | hbgAuth.test.mjs prueba matriz de roles y falsificación de permisos en contexto de guard. |
| Permisos | Guards requireAuth, requirePermission, requireDevelopment, requireDevelopmentPermission; el cliente no puede fijar rol/permisos; el texto de prompt no otorga privilegios. | Tests unitarios de guards y Mediator; prueba E2E de Mediator con OWNER/user. |
| Sesión autenticada | Token opaco aleatorio; en DB solo se almacena SHA-256 del token; cookie HttpOnly, SameSite=Lax, Secure en NODE_ENV=production; expiración server-side de 7 días; logout revoca sesión. | hbgAuth.test.mjs; nueva prueba de rutas auth. |
| Sesión de desarrollo | Exclusiva de OWNER; token separado; propósito requerido; expiración 1 hora; revocación por ended_at; se exige además sesión autenticada. | Tests de expiración/revocación; nueva prueba de rutas auth. |
| Permisos temporales de escritura | universe.code.modify no es permiso permanente del OWNER. Grant exacto por ruta, motivo y TTL máximo 15 min, ligado a OWNER y sesión de desarrollo; lease con bloqueo de fila durante filesystem write/delete, serializando revocación concurrente. | permissionGrants.test.mjs, codeTools.test.mjs; código ya cubierto en main frente a PR #223. |
| Autorización de Terminador | Propuestas ligadas a OWNER/sesiones, hash de propuesta, permisos solicitados limitados, aprobación y consumo atómico; las operaciones sensibles usan guards específicos. | terminadorAuthorization.test.mjs, terminadorGuards.test.mjs, tests de rutas. |
| Operaciones privilegiadas | Registry/Terminador y Code Tools exigen guards. Code Tools bloquea rutas protegidas y symlinks; escritura/borrado exige grant exacto. Ejecución de comandos continúa bloqueada. | codeTools.test.mjs, pruebas de autorización y CI. |
| Auditoría | recordAudit sanitiza metadata; los eventos de autoridad y operaciones privilegiadas se registran; las rutas sensibles fallan cerradas cuando no pueden auditar. La tabla usa triggers append-only ALWAYS y runtime sin UPDATE/DELETE/TRUNCATE/TRIGGER. | audit.test.mjs, pruebas de operaciones y guard PostgreSQL en runtimeRoleGuard. |
| PostgreSQL runtime | Roles de capability/login/migrator/owner y ACL mínimos; el startup/readiness guard verifica identidad, membresías, ACL, TEMP, search_path y append-only audit. | Migraciones 0004–0006 y pruebas SQL/health validadas en CI previo. |

## Corrección T2 aplicada en esta rama

El cierre de sesión de desarrollo antes revocaba la sesión de desarrollo, pero dejaba vigente el token de sesión autenticada anterior en la base. Además, logout y desarrollo/end realizaban revocación y auditoría en operaciones separadas.

T2 cambia ambas rutas para ejecutar revocaciones, evento de auditoría y, al terminar desarrollo, emisión del token de sesión rotado en una transacción única. La sesión autenticada previa queda revocada; si falla la auditoría, la transacción no deja una rotación parcial.

La nueva prueba artifacts/api-server/src/routes/authRoutes.test.mjs cubre:
- Rechazo de campos de autoridad falsificados en login y desarrollo.
- Cookies y rol/permisos derivados del servidor.
- Denegación de inicio de desarrollo para user.
- Inicio y finalización de desarrollo para OWNER.
- Revocación de la sesión autenticada anterior al rotar.
- Logout, invalidez posterior de la sesión y trazabilidad de eventos de auditoría.

La prueba de rutas requiere DATABASE_URL de un entorno de prueba desechable. No debe ejecutarse contra Neon compartido ni producción.

## Límites conocidos que permanecen explícitos

1. **Rate limiting de login por proceso:** 5 fallos/IP en una ventana de 15 minutos, con límite de capacidad; no comparte contador entre réplicas ni sobrevive reinicios. No se añade servicio externo ni se cambia la base compartida. Debe decidirse y validarse una política distribuida antes de un entorno multi-instancia expuesto.
2. **Administración de identidades/roles:** no existe endpoint de runtime para crear usuarios o cambiar roles/credenciales. La ACL actual deliberadamente impide a hbg_runtime insertar usuarios o modificar role/credential_hash. No se amplía ese privilegio en esta fase; la provisión sigue siendo procedimiento administrativo controlado.
3. **Validación operativa:** los tests/CI son automatizados; no se prueban sesiones reales contra Neon/Render ni se realizan cambios de producción. T2 no activa migraciones, sincronización ni despliegue.
4. **Alcance de aseguramiento:** la revisión estática y los tests no equivalen a una auditoría externa ni a una prueba de penetración. No se declara riesgo cero ni cierre de bypass por filesystem fuera del proceso Authority.

## Resultado

Los controles base de autenticación, rol, sesión, permisos, autorización de Terminador, auditoría y guards privilegiados ya existían en el código revisado. La brecha concreta de ciclo de vida de sesiones fue corregida y ahora tiene prueba de integración. Los límites anteriores quedan registrados como pendientes operativos/diseño, no como controles ya verificados.
