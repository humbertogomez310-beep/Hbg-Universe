# HBG Authority — ejecución local y gratuita

## Alcance

Este procedimiento prepara el API de HBG Authority y PostgreSQL en una máquina local. No crea servicios en Render, no despliega, no usa APIs remotas ni necesita créditos. La API local no convierte por sí sola un entorno vacío en una identidad OWNER válida.

**Regla de identidad:** el login recupera la identidad OWNER existente; no crea ni sustituye una cuenta OWNER. Si la base local está vacía y no contiene la identidad existente, /api/auth/login debe permanecer sin acceso OWNER. No insertes una identidad OWNER manualmente para sortear ese control. Usa únicamente una restauración autorizada de la identidad/base existente.

## Requisitos gratuitos

- Node.js 24 y pnpm 10 (versiones usadas por CI).
- PostgreSQL 16 local o Docker Engine local.
- Repositorio clonado en la rama/commit que se desea probar.

## 1. Levantar PostgreSQL local

Ejemplo con Docker local; la contraseña es solo de desarrollo y no debe reutilizarse:

```sh
docker run --name hbg-authority-postgres \
  --detach \
  --publish 5432:5432 \
  --env POSTGRES_USER=hbg_dev \
  --env POSTGRES_PASSWORD=local-only-change-this \
  --env POSTGRES_DB=hbg_universe \
  postgres:16
```

Configura la conexión solo en la terminal local:

```sh
export DATABASE_URL='postgresql://hbg_dev:local-only-change-this@localhost:5432/hbg_universe'
export HBG_MIGRATION_DATABASE_URL="$DATABASE_URL"
```

No uses la URL de producción ni copies secretos de producción a este entorno. No expongas el puerto de PostgreSQL a redes públicas.

## Separación recomendada de credenciales

La capa DB ya admite credenciales separadas:
- `HBG_DATABASE_URL`: conexión usada por la API en runtime.
- `HBG_MIGRATION_DATABASE_URL`: conexión privilegiada usada por el migrador y Drizzle Kit.
- `DATABASE_URL`: fallback compatible con entornos existentes y CI; si se define una sola URL, runtime y migraciones siguen compartiéndola.

La migración 0004 crea el rol de grupo `hbg_runtime` como NOLOGIN, no-superuser y sin privilegios DDL. El OWNER/administrador debe provisionar un login separado que herede ese grupo; ese login no debe ser propietario de las tablas ni superusuario. El grupo necesita DML en las tablas operativas, SELECT/INSERT en `hbg_audit_events` y SELECT en `hbg_schema_migrations`, pero no UPDATE/DELETE/TRUNCATE/TRIGGER sobre auditoría.

El usuario migrator conserva privilegios DDL y se usa solo para migraciones; nunca debe exponerse al proceso API.

Si el administrador ya provisionó esos dos roles, la configuración queda así (sustituye los valores localmente; no los guardes en Git):

```sh
export HBG_DATABASE_URL='postgresql://hbg_runtime_login:...@localhost:5432/hbg_universe'
export HBG_MIGRATION_DATABASE_URL='postgresql://hbg_migrator:...@localhost:5432/hbg_universe'
```

La aplicación no crea logins ni contraseñas. El migrador crea solo el grupo NOLOGIN `hbg_runtime`; el login local o de despliegue se provisiona por separado. El contenedor de ejemplo crea un usuario inicial elevado, usado solo para migraciones.

**Regla adicional de producción:** la API no acepta el fallback a `DATABASE_URL`. Exige `HBG_DATABASE_URL` explícita y rechaza que coincida con `HBG_MIGRATION_DATABASE_URL` o con la URL compartida de migraciones. Antes de escuchar peticiones, consulta PostgreSQL y comprueba el login real, membresías, atributos privilegiados, propiedad de tablas, grants PUBLIC y permisos append-only. Si la conexión funciona pero el rol no cumple el mínimo privilegio, la API termina el arranque; si PostgreSQL está temporalmente inaccesible, el proceso puede iniciar sin capacidad de DB y health permanece 503.

## 2. Instalar y migrar

```sh
pnpm install --frozen-lockfile
pnpm --filter @workspace/db migrate

# Login local separado; no es una identidad OWNER de HBG.
psql "$HBG_MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -c \
  "CREATE ROLE hbg_runtime_local LOGIN PASSWORD 'local-only-change-this'; GRANT hbg_runtime TO hbg_runtime_local"

# La API recibe solo la credencial runtime, no la credencial de migración.
export HBG_DATABASE_URL='postgresql://hbg_runtime_local:local-only-change-this@localhost:5432/hbg_universe'
unset HBG_MIGRATION_DATABASE_URL
unset DATABASE_URL
```

El migrador:
- Aplica archivos SQL versionados en orden.
- Usa una transacción y advisory transaction lock por migración.
- Registra SHA-256 del contenido y rechaza modificar una migración ya aplicada.
- No ejecuta `drizzle push` ni `push-force`.

Las migraciones actuales crean el esquema HBG y protegen auditoría con triggers append-only y modo ALWAYS. El endpoint de salud devuelve 503 si faltan las migraciones de Authority, columnas requeridas, triggers esperados o grants del rol runtime. Cuando HBG_DATABASE_URL está configurada, también exige que la conexión API pertenezca a hbg_runtime y no sea propietaria de la tabla de auditoría ni superusuario.

## 3. Iniciar el API local

```sh
export PORT=3001
export NODE_ENV=development
# Solo si esta base contiene la identidad OWNER existente y el OWNER autoriza
# usar su credencial bootstrap en este entorno:
# export HBG_OWNER_SECRET='valor-proporcionado-por-el-OWNER'
pnpm --filter @workspace/api-server dev
```

Verifica:

```sh
curl -i http://127.0.0.1:3001/api/healthz
curl -i http://127.0.0.1:3001/api/auth/me
```

- `/api/healthz` debe responder 200 cuando el esquema y el registry están listos.
- Si PostgreSQL no está disponible, health debe responder 503.
- `/api/auth/me` sin cookie puede indicar no autenticado. Si una sesión enviada no puede validarse por caída de PostgreSQL, debe responder 503 `AUTH_UNAVAILABLE` (no 401).
- Sin la fila OWNER existente no es posible iniciar sesión OWNER; no es un fallo que deba corregirse creando otra identidad.

## 4. Política de coste cero

- Mantén `HBG_AI_REMOTE_ENABLED=false` o sin configurar.
- No configures `OPENAI_API_KEY`, claves de proveedores ni endpoints externos para esta preparación.
- No crees recursos Render ni bases gestionadas.
- No uses APIs de pago, trials, créditos o planes con facturación posterior.
- El CI usa PostgreSQL efímero y runners estándar de GitHub para repositorio público. Las migraciones se ejecutan con la conexión admin y la batería API con un login efímero miembro de hbg_runtime; no se habilita infraestructura persistente.

## 5. Apagado y limpieza local

Al terminar, detén el contenedor:

```sh
docker stop hbg-authority-postgres
docker rm hbg-authority-postgres
```

Esto elimina únicamente el contenedor de ejemplo. No ejecutes comandos de limpieza contra una base compartida o de producción. Si necesitas conservar datos locales, utiliza un volumen local y respáldalo antes de eliminarlo.

## Límites que siguen abiertos

- La migración protege frente a UPDATE/DELETE/TRUNCATE normales y a bypasses ordinarios de replication-role; el propietario de la tabla y un superusuario aún pueden deshabilitar o reconstruir los triggers.
- La verificación criptográfica independiente requiere que el OWNER cree y conserve fuera de PostgreSQL el checkpoint y la clave descritos en [HBG-AUDIT-CHECKPOINTS.md](HBG-AUDIT-CHECKPOINTS.md).
- El API y PostgreSQL siguen sin estar desplegados en producción. Esta guía no autoriza ni ejecuta despliegue.
- El filesystem del host y procesos externos privilegiados quedan fuera de los guards de Code Tools; no habilitar ejecución de comandos hasta contar con aislamiento real del proceso y de filesystem.
