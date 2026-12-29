# HBG PostgreSQL — backup y restore

## Alcance y formato

Los scripts usan las utilidades oficiales de PostgreSQL \`pg_dump\`, \`pg_restore\` y \`psql\`. No instalan servicios, no llaman APIs de pago y no requieren infraestructura adicional.

- Formato de archivo: custom de PostgreSQL, comprimido.
- Cada backup genera un archivo \`.dump\` y un sidecar \`.sha256\`.
- El archivo y el sidecar se crean con permisos restrictivos (\`0600\`) y nunca se escriben dentro del repositorio.
- Las credenciales se leen de variables de entorno explícitas y se pasan a libpq mediante el entorno del proceso hijo; no se incluyen en los argumentos de línea de comandos ni se imprimen.
- Se excluyen owners y ACL (\`--no-owner --no-acl\`) para que la restauración no dependa de IDs/roles de otra instalación.
- Los roles globales, contraseñas, claves y secretos **no** forman parte del backup. Deben provisionarse por el procedimiento administrativo aprobado del entorno de destino.

Usa una versión de las herramientas PostgreSQL compatible con la versión del servidor. Verifica \`pg_dump --version\` y \`pg_restore --version\` antes de operar.

## 1. Crear un backup

Configura la URL de origen explícitamente en la terminal. No uses un fallback implícito a \`DATABASE_URL\`.

\`\`\`sh
export HBG_BACKUP_DATABASE_URL='postgresql://backup_user:REEMPLAZAR@localhost:5432/hbg'
node scripts/hbg-db-backup.mjs "/ruta/segura/fuera-del-repositorio/hbg-$(date -u +%Y%m%dT%H%M%SZ).dump"
\`\`\`

El script:
1. Rechaza rutas dentro del repositorio y evita sobrescribir archivos existentes.
2. Ejecuta \`pg_dump --format=custom --no-owner --no-acl --compress=6\`.
3. Escribe primero a un archivo temporal, comprueba que no esté vacío y lo publica mediante rename atómico.
4. Calcula SHA-256 y crea el sidecar de integridad.
5. No muestra la URL, el usuario ni la contraseña.

Conserva juntos el archivo \`.dump\` y su \`.sha256\`. Guarda las copias fuera del repositorio, con acceso limitado y cifrado del volumen/medio si contiene datos personales o secretos de aplicación.

## 2. Restaurar en una base nueva y vacía

La restauración es deliberadamente conservadora. No ejecuta \`DROP\`, \`--clean\`, \`--create\` ni elimina objetos existentes.

Primero crea una base local desechable y vacía mediante el procedimiento administrativo de tu instalación PostgreSQL. Luego configura:

\`\`\`sh
export HBG_RESTORE_DATABASE_URL='postgresql://restore_admin:REEMPLAZAR@localhost:5432/hbg_restore_test'
export HBG_RESTORE_CONFIRM_DATABASE='hbg_restore_test'
export HBG_RESTORE_CONFIRM_EMPTY='true'
node scripts/hbg-db-restore.mjs "/ruta/segura/hbg-20261229T000000Z.dump" hbg_restore_test
\`\`\`

Antes de restaurar, el script exige:
- \`NODE_ENV\` distinto de \`production\`.
- Que el nombre de base de la URL, el argumento y \`HBG_RESTORE_CONFIRM_DATABASE\` coincidan exactamente.
- Confirmación explícita \`HBG_RESTORE_CONFIRM_EMPTY=true\`.
- Un login administrativo, nunca \`hbg_app_login\` ni \`hbg_runtime\`.
- Un host local (\`localhost\`, loopback IPv4 o \`::1\`) por defecto.
- Sidecar SHA-256 válido y un archivo de formato reconocible por \`pg_restore\`.
- Cero objetos de usuario en el destino antes de empezar.

Si el destino no está vacío, se rechaza sin borrar ni sobrescribir objetos. La restauración usa \`--single-transaction\`; un error revierte la transacción.

### Destinos remotos

La restauración remota está bloqueada por defecto. Solo para un destino remoto **no productivo**, desechable y expresamente autorizado por el OWNER, puede añadirse:

\`\`\`sh
export HBG_RESTORE_ALLOW_REMOTE='true'
\`\`\`

Esta opción no habilita restauraciones con \`NODE_ENV=production\`, no sustituye la confirmación del nombre de base y no autoriza usar Neon, Render o producción. No ejecutes una restauración remota sin una autorización separada del OWNER para ese destino concreto.

## 3. Validar después de restaurar

Conéctate al destino con una cuenta administrativa de lectura y valida, como mínimo:

\`\`\`sh
psql "$HBG_RESTORE_DATABASE_URL" -v ON_ERROR_STOP=1 -c \
  "SELECT version, checksum, applied_at FROM public.hbg_schema_migrations ORDER BY version;"
psql "$HBG_RESTORE_DATABASE_URL" -v ON_ERROR_STOP=1 -c \
  "SELECT schemaname, tablename FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') ORDER BY 1,2;"
\`\`\`

Después provisiona y verifica los roles, membresías, owners, ACL, triggers y secretos del entorno de destino mediante el procedimiento administrativo aprobado. El backup no transporta credenciales ni roles globales.

## 4. Pruebas y límites

Las pruebas automáticas cubren parsing de URL, aislamiento de credenciales, parámetros TLS, confirmaciones del destino, rechazo de producción, rechazo por defecto de hosts remotos y rechazo de identidades runtime. El CI no necesita conectarse a Neon ni a una base persistente.

Estos scripts no se han ejecutado contra Neon, Render ni producción. La implementación y las pruebas automatizadas no sustituyen una restauración de ensayo supervisada en una base local desechable.
