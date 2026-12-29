# HBG — sincronización entre dispositivos

## Alcance implementado

La sincronización remota cubre únicamente la memoria versionada de HBG CORE (\`core-memory\`). No se sincronizan:
- proyectos y notas de INSTINTO (siguen en IndexedDB local y con respaldo/restore manual);
- archivos de audio, biblioteca musical ni rutas del dispositivo de VIBRA;
- modelos IA, cachés PWA ni archivos locales.

No se añadió sincronización genérica de snapshots para esos módulos porque todavía no tienen un esquema de conflictos por registro equivalente al de HBG CORE.

## Activación y consentimiento

La función requiere ambos flags de build:

- \`VITE_HBG_API_ENABLED=true\`
- \`VITE_HBG_DEVICE_SYNC_ENABLED=true\`

Además, cada usuario debe activar expresamente **ACTIVAR SINCRONIZACIÓN ENTRE DISPOSITIVOS** en Universo HBG → Sincronización y tener una sesión autenticada en HBG. Por defecto la función permanece deshabilitada y no transmite datos.

Al activarla, HBG CORE envía su envelope versionado (máximo 256 KB y 500 claves) al endpoint autenticado \`PUT /api/sync/core-memory\`. El servidor deriva el usuario de la sesión; nunca acepta un \`user_id\` del cliente. El endpoint limita peticiones por usuario y valida cada registro antes de guardarlo.

## Resolución de conflictos

Cada clave conserva \`revision\`, \`updatedAt\` y \`writerId\`. El servidor une las claves y elige la versión mayor por revisión, fecha y escritor, igual que el almacén local. Las tombstones se conservan para evitar que una clave borrada reaparezca al sincronizar otro dispositivo.

La escritura por usuario/namespace se serializa con un advisory transaction lock. El runtime puede leer, insertar y actualizar solo columnas de payload/revisión/fecha; no puede cambiar el propietario ni borrar filas.

## Privacidad y desconexión

- El consentimiento se guarda localmente por navegador/dispositivo.
- Las solicitudes usan la sesión autenticada (\`credentials: include\`).
- Las claves cuyo nombre parece contener password, secret, token, credential, authorization, cookie, api-key o private-key bloquean la sincronización como protección adicional.
- Desactivar detiene nuevas cargas y aborta una solicitud en curso cuando es posible. No elimina la copia remota existente.
- El endpoint no ofrece DELETE; la eliminación remota requeriría un flujo separado de borrado autenticado y auditado.
- Se conserva el comportamiento local-first; sin flags, consentimiento, red o sesión, los datos permanecen locales.

## Estado de despliegue

La migración \`0006_hbg_device_sync.sql\`, API, cliente y CI se implementan en la rama de trabajo. No se aplicó la migración en Neon/Render, no se modificaron variables de entorno de producción y no se activaron los flags en ningún despliegue. La sincronización remota solo quedará operativa cuando el OWNER apruebe el despliegue del backend/migración y la configuración explícita de los dos flags.
