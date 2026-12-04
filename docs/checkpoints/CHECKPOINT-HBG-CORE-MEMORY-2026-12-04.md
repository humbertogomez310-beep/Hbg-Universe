# Checkpoint — HBG Core Memory Store — 2026-12-04

## Alcance
Cierre técnico de `HBGMemoryStore` en la rama `core/replit-agent-subscriber-isolation-2026-12-02`. Este checkpoint documenta sincronización entre pestañas del mismo navegador; no implica sincronización entre dispositivos ni publicación.

## Implementado
- Formato versionado de persistencia (`version: 2`) y migración desde el objeto plano anterior sin descartar valores válidos.
- Claves no vacías de hasta 100 caracteres.
- Máximo de 500 claves conocidas (incluye tombstones para que una pestaña antigua no resucite claves eliminadas).
- Límite de 256 KiB para cada valor serializado y para el sobre persistido completo.
- Copia JSON al guardar: valores no serializables, `undefined`, referencias cíclicas o payloads excesivos se rechazan antes de mutar el estado.
- Si localStorage está bloqueado, corrupto o lleno, el almacén conserva el uso en memoria de sesión y reporta `isPersistenceAvailable() === false`; no afirma que los cambios estén persistidos.
- Sincronización same-origin mediante `storage` events y `BroadcastChannel` cuando está disponible.
- Resolución determinista por clave: mayor revisión, después marca temporal, después identificador de escritor. Las eliminaciones usan tombstones.
- Las réplicas que reciben una versión ganadora combinan registros y reescriben el estado combinado para converger después de escrituras superpuestas.
- `dispose()` retira listeners, cierra el canal y limpia suscriptores.
- Notificación de suscriptores aislada: un callback defectuoso no interrumpe a los demás y la desuscripción tiene efecto inmediato.

## Límites explícitos
- La sincronización es entre pestañas del mismo navegador/origen, no entre dispositivos.
- `localStorage` no ofrece compare-and-swap ni transacciones multi-tab. La combinación determinista y la propagación por eventos/canal proporcionan convergencia eventual cuando el navegador entrega los eventos; no constituyen una garantía de durabilidad distribuida ante cierres abruptos, almacenamiento deshabilitado o pestañas suspendidas.
- Si no hay `localStorage`, el almacén opera solo en memoria de sesión. Si no hay `BroadcastChannel`, se usa el evento `storage` como alternativa.
- El límite de 500 claves cuenta también registros de eliminación para proteger contra resurrección desde réplicas antiguas; el límite puede alcanzarse tras muchos nombres de clave distintos.
- No hay sincronización remota ni servicio externo.

## Pruebas y CI
- Pruebas de migración, persistencia, JSON corrupto/sobredimensionado, claves, serialización, límite de entradas, cuota agotada, aislamiento de suscriptores, desuscripción, eventos storage, conflictos y tombstones.
- Prueba adicional de replicación con BroadcastChannel simulado y limpieza de recursos.
- La validación completa debe considerarse aprobada únicamente para el SHA final con sus ejecuciones Push y Pull Request terminadas en success.

## Rama y protección
- Rama de trabajo: `core/replit-agent-subscriber-isolation-2026-12-02`.
- PR #103 permanece abierto y sin fusionar.
- PR #105 permanece intacto y sin fusionar.
- No se desplegó ni publicó nada.


## Continuación HBG Core — cola de acciones
- La cola de acciones pendientes ahora tiene un máximo de 100 solicitudes.
- Las solicitudes que exceden la capacidad reciben `PENDING_QUEUE_FULL` sin entrar en la cola.
- Los timeout inválidos (negativos, fraccionarios, NaN o infinitos) se rechazan sin crear solicitudes pendientes.
- Los suscriptores de acciones se notifican mediante snapshots; las excepciones quedan aisladas y la desuscripción tiene efecto inmediato.
- Cada suscriptor recibe una copia del listado para impedir que mutaciones del callback alteren el registro interno.
- Se añadieron pruebas para capacidad, validación de timeout, aislamiento de callbacks y mutación defensiva.

## Verificación ampliada
- SHA de código validado: `4a5baa945fc1510dc9b866445f6cb3f58bacbe2b`.
- Push run #1172: `47343227747` — success (tests de API, tests de Universo HBG, typecheck y build).
- El commit posterior de documentación debe volver a validarse antes de considerarlo el HEAD final de esta rama.
