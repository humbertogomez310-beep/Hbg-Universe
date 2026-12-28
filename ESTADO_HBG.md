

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
