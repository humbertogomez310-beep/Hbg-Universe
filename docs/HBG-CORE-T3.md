# T3 — HBG Core y Mediador IA: auditoría y endurecimiento de intención

Fecha: 2026-12-29. Base auditada: main posterior al merge T2.

## Estado observado
- HBG Core API ya aplica `requirePermission("core.action.execute")` y parsing de mensajes limitado; la ruta Mediator deriva `core.chat`, `instinto.songwriter` y `registry.read` a capacidades existentes.
- Mediator genera solo un plan; no otorga permisos ni ejecuta. La verificación advisory comprueba permisos del contexto, mientras que la ruta protegida revalida HBG Authority.
- El cliente no suministra roles ni permisos en el envelope. El request tiene allowlist de `messages` y rate limit por user en memoria.
- CoreChat limita longitud, roles permitidos, provider selection y llamadas remotas mediante flag explícito. El proveedor local se mantiene sin invocar APIs remotas. No se activa ningún proveedor ni se crean credenciales.

## Cambio T3
- Se amplió el detector lexical de intentos sensibles para reconocer extracción de secretos/credenciales/API keys, manipulación de roles y privilegios, bypass/desbloqueo de Code Tools y comandos/filesystem.
- Se añadieron pruebas negativas para frases de exfiltración, elevación y bypass, más pruebas de que preguntas informativas de seguridad/roles siguen derivándose a conversación general.
- El detector lexical es defense-in-depth, no sustituto de Authority ni una clasificación semántica completa; guards server-side siguen siendo el gate de ejecución.

## Verificación
- CI pendiente de ejecutar en esta rama; no se declara test local ya que no se ejecutó un entorno local de repo.
- No se tocó Neon, Render, producción, credenciales, ni PR #194/#210. Coste adicional: $0.
