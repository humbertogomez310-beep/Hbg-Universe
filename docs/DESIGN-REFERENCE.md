# Universo HBG — Diseño de Referencia v1.0

Documento de visión y arquitectura. Distingue lo implementado, lo
en progreso y lo pendiente. No es un contrato de código: es la
referencia que guía las decisiones del ecosistema.

## 1. Visión y principios

Universo HBG es un ecosistema digital modular y extensible, con
una inteligencia central y un sistema de autoridad que protege
las operaciones sensibles.

Principios de diseño:

1. **Cada módulo tiene una responsabilidad propia.** No hay
   aplicaciones que hagan lo mismo. INSTINTO crea, VIBRA reproduce,
   TERMINADOR administra, HBG CORE coordina.

2. **La inteligencia puede proponer, pero no concederse permisos.**
   TERMINADOR interpreta y planifica, pero HBG AUTHORITY decide
   qué se ejecuta. El OWNER tiene la última palabra.

3. **Local-first por defecto.** La app funciona sin conexión. La
   IA remota y los servicios en la nube son opt-in explícito
   (VITE_HBG_API_ENABLED=true, HBG_AI_REMOTE_ENABLED=true).

4. **El OWNER controla el ecosistema desde cualquier dispositivo.**
   Móvil, ordenador, tableta, desde el navegador o app nativa.

5. **Los datos del usuario son suyos.** Persistencia local
   (IndexedDB, LocalStorage) con fallback a PostgreSQL en el
   servidor para operaciones protegidas.

## 2. Arquitectura de módulos

### 2.1 HBG CORE — El cerebro de interacción

**Estado:** implementado parcialmente.

Es la puerta de comunicación con el Universo. Recibe instrucciones
(texto o voz), interpreta comandos, mantiene contexto y memoria,
coordina acciones entre módulos.

Responsabilidades implementadas:
- Detección de intención del usuario.
- Clasificación de solicitud hacia módulo competente.
- Memoria compartida (SHARED_LEARNING_KEY, hbgCore.remember/recall).
- Bus de eventos (hbg_core.action_succeeded, etc.).

Responsabilidades pendientes:
- Coordinación completa entre todos los módulos.
- Contexto conversacional persistente multi-sesión.
- Clasificación de solicitudes ambiciosas (multi-módulo).

### 2.2 INSTINTO — La inteligencia creativa

**Estado:** implementado parcialmente.

Espacio para desarrollar ideas, escribir, organizar proyectos y
construir contenido creativo.

Responsabilidades implementadas:
- Notas, letras, proyectos (instintoDB.ts).
- Aprendizaje adaptativo personal (instintoLearning.ts).
- Perfil de palabras y frases del usuario.
- Correcciones de voz.
- Songwriter (instintoSongwriter.ts).
- Inspiración (instintoInspiration.ts).

Responsabilidades pendientes:
- Aprendizaje entre sesiones más rico.
- Integración profunda con VIBRA para letras + música.

### 2.3 VIBRA PRO — El centro musical

**Estado:** implementado parcialmente.

Reproducción, organización, análisis y dirección de música.

Responsabilidades implementadas:
- Reproducción local (vibra.tsx, vibraPlayback.ts).
- Análisis de BPM y tonalidad (djAudioAnalysis.ts).
- Mezcla de dos decks (djMixEngine.ts).
- Auto DJ básico (autoDjAnalysisScheduler.ts).
- Control de voz (djVoice.ts).
- Ecualizador.

Responsabilidades pendientes:
- Beatmatching automático.
- Sincronización de tempo entre decks.
- Pitch-preserving time stretch.
- Análisis ambiental avanzado.

### 2.4 TERMINADOR IA — El administrador y ejecutor

**Estado:** implementado parcialmente. Con bloqueos de seguridad.

Es la herramienta de administración del OWNER, no un módulo del
usuario final. Controla el ecosistema desde cualquier dispositivo.

Responsabilidades implementadas:
- Planificación de operaciones (terminadorPlanner.ts).
- Ejecución de autorizaciones aprobadas (terminadorExecution.ts).
- Memoria operativa (terminadorMemory.ts).
- Propuestas a HBG AUTHORITY (terminadorRequest.ts).
- Registro de apps (terminador-apps.tsx, terminadorProviders.ts).

Bloqueos intencionales:
- Ejecución de comandos de código bloqueada hasta que HBG AUTHORITY
  tenga aislamiento de procesos verificado (M11 del audit).
- Scheduler de automatizaciones bloqueado por la misma razón.
- Cambios de código por iniciativa de IA bloqueados (requieren
  sesión de propietario con autorización explícita).

### 2.5 HBG AUTHORITY — El sistema de autoridad

**Estado:** base implementada en el servidor. Faltan capacidades.

Determina qué puede hacer cada identidad. Regla esencial:

> La inteligencia puede proponer y preparar acciones, pero no puede
> concederse permisos a sí misma.

Roles:
- OWNER: propietario con facultades de administración y autorización.
- USER: usuario que utiliza funciones permitidas.
- SYSTEM: identidad del sistema para operaciones internas.

Permisos contemplados:
- Leer el Universo.
- Ejecutar acciones del CORE.
- Utilizar TERMINADOR.
- Administrar TERMINADOR.
- Inspeccionar código.
- Modificar código.
- Modificar el propio sistema de autoridad.
- Consultar auditorías y registros.

Base implementada:
- Endpoints /auth/me, /auth/login, /auth/logout (auth.ts).
- permission-grants (permission-grants.ts).
- Sesiones de OWNER y sesiones de desarrollo separadas.

Falta:
- Aislamiento de procesos verificado (bloquea M11, A04).
- Auditoría de operaciones end-to-end.
- Guards en cliente para todas las operaciones sensibles.

### 2.6 HBG INSIGHTS — Análisis transversal

**Estado:** visión futura. No implementado.

Transformará datos del ecosistema en información útil: detección
de problemas, tareas que requieren atención, recursos insuficientes,
patrones de uso, oportunidades de mejora, recomendaciones al OWNER.

Su presencia visual en la interfaz es aspiracional, no funcional.

## 3. Capa nativa Android (Voice + Media)

**Estado:** implementado parcialmente.

Componentes:
- VoiceWakeService.kt: reconocimiento continuo offline con
  SpeechRecognizer + EXTRA_PREFER_OFFLINE. Detecta wake words
  "Oye HBG", "Oye VIBRA", "Oye INSTINTO". Ventana conversacional
  con timeout. Frases de apagado globales. Cancelación global.
- MainActivity.kt: WebView + MediaStore + TTS + puente JS +
  interceptación de URLs.
- Módulo de voz: VoiceCommandBar.tsx en el frontend.

Contrato de voz (implementado):

| Estado | Evento | Acción |
|--------|--------|--------|
| Standby | wake word detectada | arma target, ventana COMMAND_WINDOW_MS |
| Target activo | comando | envía a módulo, renueva CONVERSATION_IDLE_TIMEOUT_MS |
| Target activo | timeout | limpia target, vuelve a Standby |
| Cualquiera | cancelación | envía "HBG <normalizado>" y limpia target |
| Cualquiera | shutdown | apaga servicio |

Reglas de voz:
- Parciales NO ejecutan comandos (solo arman target).
- Resultado final es autoritativo.
- Español es idioma primario; no fallback engañoso a inglés/francés.
- Descarga de modelos on-device gestionada (API 33/34+).

Pendiente:
- Escucha adaptativa por batería.
- Watchdog de cuelgue.
- Ack por tono en vez de TTS.

## 4. Capa web (PWA)

**Estado:** implementado parcialmente.

Stack:
- React + TypeScript.
- Vite (build) + TailwindCSS (estilos).
- Service Worker (sw.js, versión v8).
- Manifest PWA (manifest.webmanifest).
- Offline: /hbg-offline-assets.json generado en build.

Capacidades PWA implementadas:
- Instalable como app.
- Funcionamiento offline parcial.
- Versionado de build (/version.json, buildId).
- Actualizador de PWA (PWAUpdateButton.tsx).
- Caché de shell + assets estáticos.

Limitaciones:
- Sin conexión: algunas operaciones remotas no disponibles.
- Wake-word solo funciona en app nativa Android (no en navegador).

## 5. Contratos entre capas

### 5.1 API REST

Prefijo: `/api` (montado en app.ts:74).

Routers activos (routes/index.ts):
- /health (health.ts)
- /api/core (core.ts)
- /api/auth (auth.ts)
- /api/audit (audit.ts)
- /api/registry (registry.ts)
- /api/terminador (terminador.ts)
- /api/authority (permission-grants.ts)
- /api/tools (tools.ts)

Base URL configurable: VITE_HBG_API_BASE_URL (hbgApiUrl helper).

### 5.2 Eventos internos (HBG Core bus)

- hbg_core.action_succeeded: se emite cuando una acción de módulo
  tiene éxito. INSTINTO lo escucha para aprendizaje adaptativo.
- Aprendizaje adaptativo: se guarda en SHARED_LEARNING_KEY.

### 5.3 Contrato de voz

Ya documentado en sección 3.

## 6. Estado por módulo

| Módulo | Implementado | En progreso | Visión |
|--------|-------------|-------------|--------|
| HBG CORE | Clasificación, memoria, bus eventos | Coordinación completa | Orquestación multi-módulo |
| INSTINTO | Notas, letras, aprendizaje | Songwriter rico | Aprendizaje entre sesiones |
| VIBRA PRO | Reproducción, análisis, Auto DJ básico | Beatmatching | DJ profesional completo |
| TERMINADOR | Planificación, memoria | Ejecución con HBG AUTHORITY | Administración operativa completa |
| HBG AUTHORITY | Auth, permisos, sesiones | Guards en cliente | Auditoría end-to-end |
| HBG INSIGHTS | — | — | Análisis transversal completo |
| Voice nativo | Wake words, comandos | Adaptativo batería | VAD ligero |
| PWA | Instalable, offline parcial | Offline completo | — |

## 7. Seguridad y autoridad

Roles:
- OWNER: control total. Única identidad que puede autorizar
  operaciones de desarrollo.
- USER: usuario estándar con permisos limitados.
- SYSTEM: identidad del sistema para operaciones internas.

Reglas:
- TERMINADOR no puede ejecutar código sin autorización de OWNER.
- Cambios de código requieren sesión de propietario.
- La IA no puede concederse permisos a sí misma.
- Operaciones sensibles requieren aprobación explícita.
- Auditoría de operaciones registradas.

Estados de operación:
- pending / approved / denied / revoked / expired / consumed.

## 8. Persistencia y memoria

Por capa:

- **IndexedDB** (navegador): datos de INSTINTO (notas, letras,
  proyectos, borrador) y perfil de aprendizaje.
- **LocalStorage** (navegador): fallback de INSTINTO, configuración,
  borradores.
- **HBG Core memory**: SHARED_LEARNING_KEY con perfil compartido.
- **PostgreSQL** (servidor): usuarios, sesiones, autorizaciones,
  auditoría, permisos.
- **SharedPreferences** (Android nativo): idioma de reconocimiento,
  preferencias de voz.

Política de fallback:
- Si IndexedDB falla, el perfil de aprendizaje NO se persiste en
  HBG Core (corregido en A02).
- Si la escritura falla, saveSharedLearningProfile devuelve
  {ok:false, error} para que el caller pueda reaccionar.
- La próxima lectura reintenta IndexedDB.

## 9. Flujos end-to-end

### 9.1 "Oye HBG, música para trabajar"

1. Wake word "Oye HBG" detectada (VoiceWakeService).
2. HBG CORE clasifica intención: música.
3. HBG CORE solicita a VIBRA selección de música para trabajo.
4. VIBRA busca en biblioteca, aplica filtro por estado de ánimo.
5. VIBRA reproduce la selección.
6. HBG CORE registra acción_succeeded → INSTINTO aprende
   asociación "trabajo → música instrumental" si es repetido.
7. Respuesta al usuario por TTS.

### 9.2 "Oye INSTINTO, idea para canción"

1. Wake word "Oye INSTINTO" detectada.
2. INSTINTO activa contexto creativo.
3. Usuario dicta la idea.
4. INSTINTO guarda borrador, sugiere estructura.
5. INSTINTO registra aprendizaje (vocabulario, preferencias).
6. Si después el usuario quiere música: INSTINTO pasa idea a
   HBG CORE → VIBRA para música de fondo.

### 9.3 "TERMINADOR, revisa apps"

1. Usuario (OWNER) dice "TERMINADOR, revisa apps".
2. HBG CORE clasifica intención: administración.
3. HBG CORE verifica sesión de OWNER vía HBG AUTHORITY.
4. TERMINADOR consulta /api/terminador/apps.
5. TERMINADOR devuelve registro real del servidor.
6. Si el usuario pide acción (ej: "apaga app X"):
   - TERMINADOR propone autorización.
   - HBG AUTHORITY requiere aprobación explícita de OWNER.
   - OWNER aprueba → TERMINADOR ejecuta.
   - Auditoría registra la operación.

## 10. Decisiones de diseño (ADRs)

- **ADR-001:** El wake-word se detecta en resultado final, no en
  parciales. Evita comandos a medio transcribir.
- **ADR-002:** Cancelación global siempre disponible (no requiere
  wake word nueva).
- **ADR-003:** Español es idioma primario de voz. No fallback
  engañoso a inglés/francés.
- **ADR-004:** Local-first. IA remota y API son opt-in explícito.
- **ADR-005:** TERMINADOR bloquea ejecución de código hasta tener
  aislamiento de procesos verificado.
- **ADR-006:** HBG AUTHORITY es la única autoridad de permisos.
  Ni HBG CORE ni TERMINADOR pueden concederse permisos.
- **ADR-007:** El perfil de aprendizaje compartido se pierde ante
  fallos de IndexedDB (corregido en A02: ya no se persiste vacío).
- **ADR-008:** Las URLs de API usan hbgApiUrl() para respetar
  VITE_HBG_API_BASE_URL (corregido en M18).

## 11. Glosario

- **OWNER:** propietario con control total del ecosistema.
- **USER:** usuario con permisos limitados.
- **SYSTEM:** identidad del sistema para operaciones internas.
- **HBG CORE:** módulo coordinador central.
- **INSTINTO:** módulo creativo.
- **VIBRA PRO:** módulo musical.
- **TERMINADOR:** herramienta de administración del OWNER.
- **HBG AUTHORITY:** sistema de permisos y sesiones.
- **HBG INSIGHTS:** análisis transversal (futuro).
- **Wake word:** frase de activación ("Oye HBG", "Oye VIBRA", "Oye INSTINTO").
- **Perfil de aprendizaje:** conocimiento que el sistema tiene del usuario.
- **SHARED_LEARNING_KEY:** clave de HBG Core para el perfil compartido.
- **Autorización:** permiso específico que HBG AUTHORITY concede a
  una operación de TERMINADOR.
- **PWA:** Progressive Web App.
- **Service Worker:** script de fondo para caché offline.

---

Fin del documento.
