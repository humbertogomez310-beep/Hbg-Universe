# T1-A7 — pruebas de fallo y degradación segura

## Backend no disponible

La prueba de HBG Core simula una conexión fallida al endpoint de sincronización. Verifica que el estado remoto cambia a error, pero la memoria local y su persistencia siguen intactas. El comportamiento local-first no depende de la API remota.

## PostgreSQL no disponible

La prueba de readiness sustituye la consulta PostgreSQL por un fallo de conexión y verifica:
- \`GET /api/healthz\` responde HTTP 503;
- el código estable es \`DATABASE_UNAVAILABLE\`;
- el mensaje interno del error no aparece en la respuesta pública;
- la ruta no intenta reiniciar el proceso ni alterar credenciales.

## Alcance y límites

Son pruebas deterministas de fallos de conectividad en el cliente y de disponibilidad de DB en la ruta de health. No apagan servicios reales, no cambian Neon/Render, no tocan producción y no generan costo. El flujo de inicio ya conserva el proceso API cuando la DB falla temporalmente; un rol conectado pero sobreprivilegiado sigue siendo un bloqueo de seguridad.
