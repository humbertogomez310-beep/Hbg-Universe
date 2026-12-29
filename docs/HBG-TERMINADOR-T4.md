# T4 — Terminador IA y Code Tools: auditoría de administración y desarrollo

Fecha: 2026-12-29. Base de inspección: main tras integrar T3 (#233).

## Matriz de estado (código y pruebas revisados)

| Capacidad | Estado | Evidencia de código/tests |
| --- | --- | --- |
| Terminador permission guard | Implementado, fail-closed: autentica, verifica permiso y requiere auditoría registrada antes de permitir el request. | artifacts/api-server/src/routes/terminador.ts; terminadorGuards.test.mjs |
| Propuestas privilegiadas | Ligadas al usuario OWNER y a hashes de sesión autenticada/de desarrollo; operación/recurso/params/permisos incluidos en proposal digest. TTL limitado (5 min); estados pending/approved/denied/revoked/expired/consumed. | artifacts/api-server/src/lib/terminadorAuthorization.ts; terminadorAuthorization.test.mjs |
| Aprobación y consumo | La aprobación/consumición está atómica; pruebas concurrentes comprueban que solo una de dos consumiciones puede completarse. Se comprueban binding mismatch, reuse, expired, revoked y denied. | terminadorAuthorization.test.mjs |
| Code Tools filesystem | Lectura/listado limitados; traversal, symlinks, protected paths/files, límites de bytes y archivos no-regulares bloqueados. | artifacts/api-server/src/lib/codeTools.ts; codeTools.test.mjs |
| Escritura/borrado | OWNER con sesión de desarrollo y grant universe.code.modify exacto por path; grant con lease y revocación concurrente serializada; auditoría de intent y resultado. | permissionGrants.ts, codeTools.ts, routes/tools.ts, permissionGrants.test.mjs, codeTools.test.mjs |
| Command Engine | BLOQUEADO intencionalmente. runSafeWorkspaceScript siempre rechaza porque no se verificó aislamiento seguro de procesos; no ejecutar shell libre ni scripts mutables. | codeTools.ts; ampliación de test T4 con payloads benignos, shell e intentos destructivos. |
| Auditoría | Falla cerrada si el audit sink no está disponible; operación FS incluye registro previo y post-operación. | audit.ts, routes/tools.ts, audit.test.mjs |

## Trabajo T4

- Revisión transversal de endpoints, guards, autorización de propuestas y filesystem tools.
- Ampliación de regresión para demostrar que comandos de workspace, shell, node -e, rm -rf y pipes hacia shell siguen bloqueados, sin crear/ejecutar procesos.
- Esta entrega no habilita el Command Engine. La capacidad de ejecutar procesos requiere aislamiento verificable y una tarea específica con pruebas de escape; por ahora la seguridad exige default-deny.

## Validación y límites

- CI push de la rama debe pasar 29/29 checks antes de PR. CI pull_request y Preview también deben estar verdes antes del merge condicional.
- No se crea servicio ni cuenta; coste $0 USD/mes.
- No Neon compartido, Render, Production, secrets, ni PR #194/#210. Ramas preservadas.
