# HBG API — monitoreo y alertas básicas

## Health/readiness

\`GET /api/healthz\` es un chequeo de readiness, no una prueba superficial de que el proceso Node está vivo. Responde:

- \`200 {"status":"ok"}\` cuando el runtime supera el control de identidad/privilegios, PostgreSQL responde, las migraciones 0001–0005 están presentes, existen las tablas y triggers esperados y el registry está sembrado.
- \`503\` con código estable cuando PostgreSQL no está disponible o el esquema todavía no está listo.

La respuesta no expone hostname, usuario SQL, URL de conexión, nombres de roles efectivos ni mensajes internos de PostgreSQL.

## Logs estructurados

El API reutiliza Pino y pino-http ya instalados. Los eventos incluyen \`service=hbg-api\` y \`environment\`; pino-http registra ID de petición, método, ruta sin query string, status y duración. En producción los logs son JSON; en desarrollo se conserva pino-pretty.

Se redactan headers de autorización, cookies, \`x-api-key\`, \`x-hbg-owner-secret\`, \`x-hbg-token\` y \`set-cookie\`. No se registran cuerpos de petición ni credenciales.

Eventos de readiness:
- \`hbg.health.check\`: chequeo exitoso (nivel debug).
- \`hbg.health.check_failed\`: fallo individual (nivel warn).
- \`hbg.health.alert\`: umbral de fallos consecutivos alcanzado (nivel error, severidad critical).
- \`hbg.health.recovered\`: recuperación después de una alerta (nivel info).

## Alertas locales en código

El monitor mantiene contadores acotados en memoria por proceso. No escribe en PostgreSQL, no hace llamadas de red, no necesita un webhook y no añade coste.

- \`HBG_HEALTH_ALERT_THRESHOLD\`: fallos consecutivos antes de emitir alerta; default \`3\`.
- \`HBG_HEALTH_ALERT_COOLDOWN_MS\`: intervalo mínimo entre alertas mientras persiste la falla; default \`60000\`.

Las alertas se emiten como logs estructurados a stdout/stderr para que el colector de logs de la plataforma pueda filtrarlas. La memoria es por instancia; no pretende ser un sistema de métricas distribuido ni reemplaza un servicio externo de alertas.

## Límites

- La ruta health comprueba readiness de DB/esquema, no disponibilidad de proveedores de IA ni de cada módulo.
- Una caída breve produce 503; el proceso no reinicia ni cambia permisos automáticamente.
- El monitor se reinicia con el proceso y no persiste historial.
- No se habilitaron servicios externos, webhooks, planes de pago ni recursos adicionales.
