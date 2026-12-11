# HBG-04 — Checkpoint lógico de continuidad
**Fecha:** 2026-12-11  
**Proyecto:** UNIVERSO HBG  
**Control ID:** HBG-04  
**Repositorio oficial:** `humbertogomez310-beep/Hbg-Universe`  
**Rama de integración:** `integration/universe-hbg-mainline-2026-12-10`

## 1. Estado de cierre

HBG-04 (Auditoría y hardening) está integrado en la rama oficial. Los cambios de código quedaron consolidados en:

- PR #132 — [Audit: run pure unit tests without a database](https://github.com/humbertogomez310-beep/Hbg-Universe/pull/132)
- Merge commit: `e86abeb9b22fb0fee4cd471b28e47e39bb340b94`
- PR #137 — [Audit: preserve database-backed test gating](https://github.com/humbertogomez310-beep/Hbg-Universe/pull/137)
- Merge commit vigente para este checkpoint: `818af6f2c1ecad132be8e499f517ea9592e020aa`

La CI general del commit `818af6f2` terminó correctamente en el run `48696718218`. La compilación Android posterior a la fusión corresponde al run `48696718132`; su resultado debe consultarse antes de declarar validada la APK de ese commit.

**Distinción de estado:** código integrado y CI general aprobada; la validación Android posterior a la fusión se registra por separado. No se declara despliegue, publicación ni verificación en un dispositivo físico.

## 2. Propósito funcional de HBG-04

HBG-04 protege la integridad, confidencialidad y trazabilidad de los eventos de seguridad y operaciones relevantes del ecosistema. Su responsabilidad es registrar y preservar evidencia; no concede permisos ni sustituye a HBG Authority.

## 3. Componentes consolidados

1. **Registro y sanitización:** `artifacts/api-server/src/lib/audit.ts` normaliza metadatos, elimina claves sensibles de forma recursiva, redacta valores sensibles, representa referencias circulares y convierte valores no serializables de forma segura.
2. **Persistencia append-only:** migraciones `0002` y `0003` bloquean UPDATE, DELETE y TRUNCATE sobre `hbg_audit_events`; los triggers están habilitados como ALWAYS y se revocan privilegios de mutación a PUBLIC.
3. **Identidad histórica:** `actor_user_id` conserva el identificador del actor aunque el registro del usuario sea eliminado; no existe una FK que borre o reescriba esa referencia histórica.
4. **Rol de runtime restringido:** migración `0004` crea `hbg_runtime` como NOLOGIN, sin privilegios elevados y con acceso de lectura/inserción al registro de auditoría.
5. **Separación de credenciales:** el runtime de producción requiere `HBG_DATABASE_URL` explícita y distinta de la credencial de migraciones.
6. **Guard de arranque:** `lib/db/src/runtimeRoleGuard.ts` comprueba membresía, privilegios, propiedad de objetos/base de datos, permisos de auditoría y permisos de migraciones. Un rol conectado pero excesivamente privilegiado bloquea el arranque de producción.
7. **Lectura protegida:** `GET /api/audit` exige `universe.audit.read` y limita cada respuesta a 250 eventos.
8. **Evidencia externa:** `scripts/hbg-audit-evidence.mjs` crea y verifica checkpoints de historial con cadena SHA-256 y firma Ed25519. Mantiene compatibilidad de verificación con checkpoints HMAC v1.
9. **Cobertura de eventos:** se encontraron registros en autenticación, permisos temporales, Code Tools, Terminador IA y operaciones del registro de aplicaciones.
10. **Comportamiento ante fallo:** las operaciones protegidas de Terminador y Code Tools bloquean cuando no pueden registrar la evidencia previa; las escrituras/eliminaciones de archivos registran intención y después resultado.

## 4. Corrección de pruebas incluida en el cierre

La primera corrección quitó la dependencia artificial de `DATABASE_URL` para dos pruebas unitarias que inyectan un escritor simulado. La auditoría encontró que asignar una URL ficticia antes de evaluar las condiciones de omisión podía activar accidentalmente pruebas que sí necesitan PostgreSQL.

La corrección final captura `hasDatabaseUrl` **antes** de asignar el fallback de importación. Resultado esperado y validado por CI:

- Las dos pruebas puras corren sin PostgreSQL.
- Las pruebas de triggers, roles y privilegios siguen condicionadas a una conexión real.
- CI conserva su PostgreSQL efímero y ejecuta las pruebas de integración.

Archivo: `artifacts/api-server/src/lib/audit.test.mjs`.

## 5. Invariantes que deben mantenerse

- HBG Authority es la autoridad soberana; el módulo de auditoría no otorga permisos.
- No exponer credenciales, tokens, cookies ni claves privadas en metadatos.
- No permitir UPDATE, DELETE ni TRUNCATE ordinarios en el historial.
- El login de runtime nunca debe ser propietario de tablas/base de datos ni superusuario.
- La credencial de runtime debe estar separada de la credencial de migraciones.
- Si el registro de auditoría es requisito previo de una acción protegida y falla, la acción debe bloquearse.
- La clave privada Ed25519 pertenece al OWNER y debe permanecer fuera del repositorio, CI, PostgreSQL y servidores de aplicación.
- No crear infraestructura de pago ni desplegar/publicar sin autorización expresa.

## 6. Límites conocidos y próximos controles

- La ruta de lectura entrega hasta 250 eventos y no implementa cursor de paginación. La exportación de historial completo está documentada mediante consulta de solo lectura; no debe confundirse la respuesta HTTP con una exportación completa.
- Un propietario de tabla o superusuario PostgreSQL puede alterar controles dentro de su frontera de privilegios. El checkpoint firmado permite detectar cambios posteriores al anclaje; no impide por sí mismo la manipulación.
- El primer checkpoint solo será una línea base confiable después de que el OWNER revise y acepte el historial previo.
- No se ha generado una clave privada OWNER ni un checkpoint de producción en CI o en este entorno. Es intencional: la clave debe generarse y custodiarse fuera del entorno automatizado.
- No hay despliegue ni base de datos productiva verificada. La validación actual es de código, CI y base PostgreSQL efímera de pruebas.
- La ruta `/api/audit` no es el mecanismo de exportación histórica completa.

## 7. Continuidad del proyecto

HBG-04 queda integrado como componente de seguridad y evidencia. No altera la soberanía de HBG Authority ni habilita ejecución de comandos en Code Tools. El trabajo puede continuar con los siguientes IDs sin esperar una prueba manual de este módulo.

La única prueba física del usuario permanece reservada para el cierre integral de UNIVERSO HBG, en un dispositivo real. No se dejan pruebas manuales por módulo.

## 8. Evidencia de integración

- PR #132: `https://github.com/humbertogomez310-beep/Hbg-Universe/pull/132`
- PR #137: `https://github.com/humbertogomez310-beep/Hbg-Universe/pull/137`
- CI general post-merge del commit `818af6f2`: run `48696718218` — SUCCESS.
- Android post-merge del commit `818af6f2`: run `48696718132` — consultar estado final en GitHub Actions.
