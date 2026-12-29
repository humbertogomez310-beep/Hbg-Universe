# T8 — Voz, memoria y experiencia unificada

**Estado de este PR:** integración de documentación/contrato de aceptación; no certifica continuidad remota activada ni pruebas de voz física entre dispositivos.

## Capacidades existentes inspeccionadas en main

- HBG CORE ofrece memoria local persistente versionada (HBGMemoryStore), con límites de entradas/tamaño, rechazo de nombres sensibles y sincronización entre pestañas mediante BroadcastChannel/storage events.
- Existe una ruta de sincronización remota para namespace core-memory y migración 0006_hbg_device_sync.sql. Activación requiere VITE_HBG_API_ENABLED=true, VITE_HBG_DEVICE_SYNC_ENABLED=true, consentimiento y backend/sesión válidos. Los flags permanecen deshabilitados por defecto; migración no aplicada a Neon ni backend desplegado.
- HBG CORE incluye voz web y bridge Android, reconocimiento, parsing de intención, ejecución de acciones y TTS. docs/VOICE.md define wake word, push-to-talk y limitaciones navegador/Android.
- INSTINTO y VIBRA disponen de acciones conectadas al Core; no duplicar sus sistemas de memoria, playback ni modelos.

## Contrato de experiencia unificada

1. Voz: mantener wake word con prefijo, push-to-talk y respuestas habladas usando motores disponibles; permisos explícitos, controles para pausar/desactivar y fallback textual cuando STT/TTS no esté disponible.
2. Contexto entre módulos: las acciones pueden navegar/controlar Universo, VIBRA e INSTINTO por acciones registradas en HBG Core. No convertir comandos efímeros en transcripciones persistentes de chat.
3. Memoria local entre sesiones: utilizar HBG CORE memory existente para preferencias/continuidad no sensible. Nunca guardar credenciales, tokens, claves privadas, datos de autenticación ni audio crudo.
4. Memoria entre dispositivos: opt-in y consentimiento informado. No activar sync remota, aplicar migraciones ni configurar servicios aquí; permanece bloqueada por flags y despliegue no autorizado.
5. Respuestas habladas: TTS existente; cancelar/interrumpir locución a solicitud y evitar que anuncios DJ interrumpan otra locución del sistema.
6. Seguridad: memorias/transcripciones son datos, no autoridad. No elevan roles ni conceden permisos de desarrollo/Code Tools. Proteger frente a prompt injection.
7. Experiencia transversal: respetar idioma, accesibilidad y estado de voz compartido; no modificar INSTINTO/VIBRA fuera de interfaces existentes.

## Matriz de aceptación T8

- [ ] Wake word y push-to-talk funcionan en web con permisos; fallback sin Speech API.
- [ ] Android usa bridge existente y controles de escucha; no prometer escucha bloqueada si el SO no la permite.
- [ ] TTS responde y se puede interrumpir.
- [ ] Navegación/controles conectan Core, VIBRA e INSTINTO sin persistir comandos efímeros como transcripción.
- [ ] Memoria local permanece tras recargar/cerrar y reabrir en el mismo dispositivo.
- [ ] Datos sensibles se rechazan del almacén.
- [ ] Sync multi-dispositivo solo tras flags, consentimiento, despliegue/migración autorizados y prueba E2E real.
- [ ] CI pasa; pruebas físicas de voz y dos dispositivos se registran separadamente.

## Pendientes explícitos

T8 no se declara plenamente terminado por este documento: sync real multi-dispositivo, consentimiento/UI para habilitarla, validación E2E de continuidad contextual entre apps, y pruebas manuales STT/TTS en navegador y Android quedan pendientes. No tocar Neon compartido, Render, Production ni introducir costos.
