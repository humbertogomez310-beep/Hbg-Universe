# Universo HBG — Arquitectura del asistente transversal HBG CORE
Fecha: 2026-12-23
Estado: propuesta técnica de continuidad; no habilita cambios de producto ni permisos por sí sola.

## Objetivo
Convertir HBG CORE en el asistente transversal de Universo HBG. Debe ser el punto único de interacción por texto o voz, comprender el contexto permitido del usuario y del módulo activo, descubrir capacidades disponibles y coordinar módulos especializados. No debe duplicar sus motores ni convertirse en un segundo TERMINADOR.

## Principios no negociables
1. Local-first: comandos, interpretación y acciones compatibles deben responder desde el motor local. Un proveedor remoto (Gemini u otro) es opt-in o fallback explícito, nunca requisito para navegar, reproducir música o ejecutar capacidades locales.
2. Una sola identidad conversacional transversal: HBG CORE. El usuario no debe tener que aprender asistentes separados por módulo.
3. Especialización por dominio: cada módulo conserva su lógica, interfaz, datos y motor; CORE interpreta y enruta, el módulo ejecuta.
4. Capacidades declaradas: CORE solo puede ofrecer acciones registradas y habilitadas. No inventa herramientas ni confirma acciones no verificadas.
5. Seguridad por diseño: separar USE, DEVELOPMENT y SENSITIVE; toda acción debe validar autorización en el punto de ejecución. El lenguaje natural nunca concede permisos.
6. Confirmación proporcional: consultas y acciones reversibles de bajo riesgo pueden ejecutarse directamente si están autorizadas; operaciones destructivas, financieras, de publicación, permisos o cambios de código requieren confirmación/flujo específico.
7. Memoria transparente y acotada: distinguir contexto efímero, preferencias y decisiones explícitamente guardadas. Permitir consultar, exportar y restaurar; no convertir cualquier conversación en memoria permanente.
8. Resiliencia: timeouts, cancelación, errores accionables, trazas sin secretos y degradación clara cuando un módulo o proveedor no esté disponible.

## Roles dentro del ecosistema
### HBG CORE — asistente transversal
- Recibe texto/voz y mantiene el hilo conversacional.
- Detecta intención, entidades, módulo objetivo, contexto y nivel de confianza.
- Consulta el registro de capacidades y enruta solicitudes al módulo correcto.
- Coordina tareas entre módulos mediante acciones/eventos tipados.
- Explica qué hizo, qué no pudo hacer y qué necesita del usuario.
- No administra permisos soberanos ni modifica código por su cuenta.

### VIBRA PRO — dominio musical
- Conserva biblioteca, importación, reproducción, listas, estado musical, audio y preferencias.
- DJ VIBRA PRO es una sola experiencia integrada: Auto DJ es el motor que conduce la sesión; DJ VIBRA es la personalidad/operador inteligente que anima, presenta y controla la sesión.
- Fiesta PRO es un perfil de esa misma experiencia, no un segundo DJ ni un segundo módulo.
- La cabina acordada contempla dos decks A/B, mezcla real, crossfade, sincronización/transiciones, visualizador de audio real, canción actual y siguiente candidata, ducking, voz/efectos y Karaoke con control independiente.
- CORE puede solicitar acciones musicales por contrato; no debe duplicar la lógica de selección ni reproducir audio por su cuenta.

### INSTINTO — dominio creativo
- Conserva sus flujos y datos de creatividad, ideas, escritura, letras y proyectos.
- CORE puede abrir el módulo, consultar capacidades declaradas y solicitar borradores/acciones permitidas.
- INSTINTO mantiene su motor creativo especializado; no se sustituye por una respuesta genérica del chat.

### TERMINADOR IA — dominio de administración y control
- Administra aplicaciones, operaciones del ecosistema, supervisión y flujos autorizados.
- Aplica políticas, identidad, sesiones, auditoría y límites de autoridad.
- No es el asistente conversacional transversal ni un bypass de HBG Authority.
- Toda operación DEVELOPMENT/SENSITIVE sigue sus guards y autorización independientes.

### Módulos presentes y futuros
- Se registran mediante contratos versionados de módulo y capacidades.
- Cada capacidad declara: identificador, módulo propietario, descripción, esquema de entrada/salida, permisos, riesgo, disponibilidad, timeout y si requiere confirmación.
- Un módulo no obtiene acceso a memoria o datos de otro módulo por el mero hecho de estar conectado.

## Flujo de una solicitud
1. Entrada: texto o voz normalizados; preservar texto original y metadatos de origen.
2. Contexto: módulo activo, sesión, conversación y datos compartidos expresamente.
3. Interpretación local: reglas deterministas y modelo local disponible; devolver intención estructurada, confianza y aclaración cuando proceda.
4. Resolución: buscar una capacidad registrada que coincida con intención, módulo, esquema y permisos.
5. Política: comprobar autorización, riesgo, disponibilidad y necesidad de confirmación.
6. Ejecución: enviar acción tipada al módulo propietario mediante el router/event bus.
7. Verificación: esperar resultado real del handler; no declarar éxito antes de confirmación.
8. Respuesta: lenguaje natural claro, indicando resultado, módulo responsable y cualquier limitación.
9. Aprendizaje/memoria: guardar solo preferencias o decisiones con consentimiento explícito.

## Proveedores de IA
- La interpretación de comandos y el enrutamiento local son el camino predeterminado.
- El proveedor remoto se usa solo si está habilitado/configurado y la solicitud necesita generación o comprensión que los motores locales no puedan resolver.
- Debe existir timeout acotado, cancelación y fallback local útil; el fallo remoto no bloquea navegación ni capacidades locales.
- El proveedor remoto interpreta o redacta; nunca autoriza una acción ni ejecuta directamente operaciones protegidas.
- No enviar secretos, datos privados de módulos ni memoria completa al proveedor remoto. Minimizar contexto y aplicar controles de servidor.

## Contratos técnicos propuestos
- ModuleManifest: id, version, capabilities, lifecycle y health.
- CapabilityManifest: id, ownerModule, inputSchema, outputSchema, permissionScope, riskLevel, timeoutMs, confirmationPolicy.
- AssistantRequest: requestId, conversationId, input, modality, activeModule, contextAllowlist.
- AssistantPlan: intent, targetModule, capabilityId, validatedArguments, confidence, clarification, policyDecision.
- ActionResult: requestId, status, data/error, startedAt, completedAt.
- Event envelope: eventId, type, sourceModule, timestamp, schemaVersion, payload.
Los esquemas deben validarse en runtime. No aceptar nombres de acciones o argumentos arbitrarios procedentes del modelo.

## Estado observado en el código al 2026-12-23
- Existe HBGCore en src/core/hbgCore.ts con navegación de módulos, contexto, memoria y un HBGRequestProcessor.
- El router admite acciones registradas, espera limitada y cancelación.
- src/core/types.ts ya enumera acciones de música, navegación y creación de borradores de INSTINTO.
- src/modules/universo.tsx tiene el chat HBG CORE, pero su flujo visible se basa en parseIntent y, para UNKNOWN, intenta /api/core/chat si el estado remoto indica disponibilidad; si no, devuelve una respuesta limitada.
- TERMINADOR ya tiene LocalRulesProvider, proveedor de modelo local opcional y proveedor remoto configurable; su selección mantiene local como base y el remoto debe estar habilitado.
- VIBRA ya contiene un motor de mezcla de dos decks (djMixEngine.ts) y un director musical (musicDirector.ts).
- Esta inspección no demuestra que todas las capacidades estén registradas en runtime ni que las rutas de voz, módulos y acciones estén integradas de extremo a extremo.
- No se verificó en esta tarea la compilación, pruebas, comportamiento físico en Android ni publicación.

## Plan de implementación
### Fase A — inventario y contratos
- Mapear capacidades reales de VIBRA, INSTINTO, TERMINADOR y módulos existentes.
- Detectar acciones duplicadas, sin handler o sin pruebas.
- Definir manifest tipado y registro único; adaptar sin romper HBGActionRouter.
- Añadir pruebas de registro, validación de esquemas, permisos y timeout.

### Fase B — orquestador transversal
- Extraer el flujo conversacional de UniversoModule a un servicio HBG Assistant independiente de la UI.
- Unificar entrada de texto y voz en AssistantRequest.
- Usar interpretación local primero y construir AssistantPlan verificable.
- Enrutar solo por capacidades registradas; pedir aclaración ante ambigüedad.
- Añadir timeout, cancelación, fallback y telemetría sin datos sensibles.

### Fase C — conectores de dominio
- VIBRA: conectar DJ VIBRA/Auto DJ como una sola capacidad compuesta, conservar motor y biblioteca.
- INSTINTO: conectar acciones creativas reales y estados de ejecución.
- TERMINADOR: delegar administración al motor existente y respetar guards/Authority.
- Módulos futuros: integración por manifest sin acoplar el chat a cada módulo.

### Fase D — experiencia y aceptación
- Un único asistente accesible desde el universo y los módulos, con contexto del módulo activo.
- Mostrar qué módulo realizará cada acción y su estado.
- Probar conversación local sin internet, voz, navegación, solicitudes compuestas, ambigüedad, permisos, fallo de proveedor remoto, timeout y cancelación.
- Verificar que una acción no se ejecuta dos veces y que CORE nunca informa éxito sin resultado confirmado.

## Criterios de cierre
- Las acciones locales prioritarias siguen funcionando sin conexión ni Gemini.
- La misma solicitud tiene comportamiento coherente por texto y voz.
- Solo se ejecutan capacidades registradas, validadas y autorizadas.
- Las operaciones protegidas siguen bajo TERMINADOR/HBG Authority.
- DJ VIBRA y Auto DJ aparecen como una sola experiencia.
- INSTINTO mantiene su especialización y datos.
- Pruebas unitarias, integración, tipos y build pasan en el commit exacto candidato.
- Ninguna publicación se considera lista hasta superar aceptación PWA y Android; no instalar sobre la versión existente antes de entregar instrucciones de actualización y rollback.

## Regla de continuidad
Mantener el orden INSPECCIONAR → IMPLEMENTAR → PROBAR → CORREGIR → CERRAR → AVANZAR. No modificar HBG Authority ni desplegar a producción como parte de esta especificación. Registrar los incidentes y aprendizajes en una retrospectiva independiente al cierre del trabajo.

## Avance de implementación — 2026-12-23

### Implementado en la rama de trabajo
- `Shell` registra `universe.navigate` en HBG CORE. Valida el módulo solicitado y mantiene la barrera de sesión OWNER para TERMINADOR.
- El chat de HBG CORE enruta `NAVIGATE` mediante la capacidad registrada, en lugar de cambiar el módulo directamente.
- `INSTINTO` registra `instinto.createLyricDraft` mientras el módulo está montado. La acción valida el título, crea un borrador local con un primer verso y lo guarda con el almacenamiento existente.
- `CREATE_SONG` en HBG CORE despacha esa acción y comunica el resultado; la petición tiene timeout.
- `djMixEngine` recibió endurecimiento preliminar: duración de crossfade normalizada y listeners instalados antes de iniciar la carga del deck. Se limpian recursos cuando falla la preparación.

### Estado real de VIBRA
- `vibra.tsx` todavía usa un único elemento `HTMLAudioElement` para reproducción, EQ y visualizador.
- `VibraDjMixEngine` no está importado ni integrado en `vibra.tsx`; por tanto, la mezcla A/B y el crossfade no están activos en la experiencia de VIBRA.
- La integración debe diseñarse por separado para preservar biblioteca, reproducción, EQ, visualizador, Auto DJ, ducking y restauración de estado.

### Validación observada
- GitHub Actions CI pasó en el commit `80d4313413f7e059375b6ea3620cf8213d932525`: pruebas API, pruebas de Universo HBG, typecheck y build de producción del workspace.
- El preview de Vercel no finaliza: la compilación de Vite genera `artifacts/universo-hbg/dist/public`, pero el proyecto Vercel espera un directorio `public` en la raíz. No se alteró la configuración de Vercel.
- PR #205 permanece abierto como borrador contra `replit-agent`; no está fusionado ni publicado.
- No se modificó HBG Authority, autenticación ni permisos.

### Próxima secuencia
1. Diseñar la integración de dos decks con el grafo de audio actual de VIBRA, sin reemplazar la reproducción antes de tener pruebas.
2. Añadir pruebas de ciclo de vida, preparación, error, crossfade, cambio de deck y limpieza de URLs.
3. Integrar Auto DJ para preparar y transicionar al siguiente track sin interrumpir la canción actual.
4. Probar en navegador y Android antes de considerar la experiencia cerrada.