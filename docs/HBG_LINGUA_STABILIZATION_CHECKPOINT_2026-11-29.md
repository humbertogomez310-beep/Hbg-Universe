# HBG LINGUA — Checkpoint de estabilización Fases 1 y 2
Fecha: 2026-11-29
Base inspeccionada: `deploy/pwa-render` en `1b93d6ecf77ece2b77bee6df55ced217dfa1f094`
Rama de trabajo: `fix/voice-phase-1-2-stabilization`

## Objetivo
Resolver los problemas concretos de voz y HBG Core identificados en la auditoría. Este checkpoint evita repetir la auditoría completa; se reabre solo si una prueba revela una regresión o un hallazgo nuevo.

## Hallazgos confirmados por inspección de código
1. Web Speech API reduce errores distintos a mensajes genéricos y no identifica motor/privacidad/locale en la interfaz.
2. En Android, la disponibilidad general de reconocimiento local no demuestra que el modelo `es-MX` esté instalado o disponible.
3. Cuando el bridge Android existe pero el motor nativo local no está disponible, la UI puede caer al reconocimiento Web Speech del WebView; eso no garantiza procesamiento local.
4. El servicio Android ya usa `createOnDeviceSpeechRecognizer` y `EXTRA_PREFER_OFFLINE`, y se detiene ante errores de idioma. La política debe permanecer fail-closed: nunca enviar audio fuera del dispositivo sin consentimiento explícito.
5. HBG Core solo registra handlers cuando cada app se monta. VIBRA puede estar desmontada desde Inicio; varias acciones musicales no activan/montan VIBRA antes del dispatch.
6. `HBGRequestProcessor` tiene timeout para espera de registro, pero lo limpia antes de ejecutar el handler: un handler bloqueado puede quedar sin deadline.
7. `flushPending` procesa acciones secuencialmente y espera cada handler; una ejecución lenta puede bloquear otras acciones pendientes.
8. `VoiceCommandBar` descarta órdenes nuevas mientras una orden anterior se procesa; no existe cola conversacional ordenada.

## Fase 1 — Diagnóstico y privacidad de voz
- Exponer motor, plataforma, locale, estado y código original del error.
- Separar reconocimiento nativo local Android de Web Speech del navegador.
- Si el bridge Android existe pero el reconocimiento local no está disponible, no caer silenciosamente a Web Speech.
- Reportar disponibilidad/errores de modelo de idioma de forma específica y recuperable.
- Mantener audio local por defecto; ningún fallback remoto sin consentimiento explícito.
- Incorporar diagnóstico visible de micrófono, permisos, motor, idioma/modelo y estado.

## Fase 2 — HBG Core
- Incorporar un registro de capacidades de aplicaciones con módulo propietario, estado y activación bajo demanda.
- Resolver acciones de VIBRA/INSTINTO activando el módulo correspondiente y esperando el registro real del handler.
- Separar timeout de descubrimiento/registro y timeout de ejecución.
- Evitar que una acción lenta bloquee el procesamiento de otras acciones independientes.
- Añadir cancelación y límites claros a solicitudes pendientes/en ejecución.
- Encolar órdenes de voz consecutivas en orden, sin descartarlas por estar procesando otra.
- Mantener HBG Authority independiente: el registro local de capacidades no concede permisos ni autoridad.

## Límites de verificación
- La auditoría previa fue estática; no se ejecutaron tests durante ella.
- La CI/compilación Android previas pertenecen a PR #63 y no verifican estos cambios.
- Una compilación Android no equivale a prueba física. Se requiere matriz de dispositivo para permisos, modelo español offline, pantalla apagada, audio/TTS y recuperación.
- No fusionar a `deploy/pwa-render` con verificaciones pendientes o fallidas.
- No declarar estabilidad física hasta completar pruebas en dispositivo real.

## Secuencia de trabajo
INSPECCIONAR → IMPLEMENTAR → PROBAR → CORREGIR → CERRAR → AVANZAR.
No repetir auditoría completa si no hay evidencia nueva que lo justifique.
