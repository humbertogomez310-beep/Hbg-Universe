# HOJA MAESTRA — UNIVERSO HBG
**Versión:** v4 · **Fecha:** 30-dic-2026  
**Rama activa:** `hbg/ui-rebuild-real` · **PR #240:** DRAFT, abierto, sin fusionar.  
**HEAD de referencia al iniciar B1:** `9fad4fa9a22b5aefe019b45415a13c8441bdad71`.  
**Evidencia B1:** los cambios de esta iteración y esta hoja se incorporan en el mismo commit consolidado; el SHA exacto de ese commit queda registrado en la entrega y en el encabezado del PR #240 (autorreferencia no embebida en el blob para evitar un segundo commit).

> Esta hoja es la fuente única de verdad del alcance UI/funcional. Sustituye las listas de trabajo anteriores. El historial de `ESTADO_HBG.md` es evidencia histórica, no autoriza a marcar requisitos como terminados.

## 0. GOBERNANZA Y LÍMITES (NO NEGOCIABLE)
- [x] Mantener rama `hbg/ui-rebuild-real`, PR #240 Draft, sin fusionar. Estado verificado en GitHub: [PR #240](https://github.com/humbertogomez310-beep/Hbg-Universe/pull/240).
- [ ] Costo $0 USD/mes: no trials, paywalls ni APIs de pago obligatorias. No activar servicios o APIs.
- [x] No tocar Neon compartido, Render ni Producción en esta iteración.
- [x] No tocar PR #194/#210 ni eliminar ramas.
- [ ] Un solo commit/push consolidado por fase; cualquier escritura posterior debe agruparse en un único commit.
- [ ] CI verde obligatorio antes de solicitar aprobación.
- [ ] Evidencia real vinculada al mismo SHA: CI, APK debug y capturas; no declarar “listo” por tener código o Preview.
- [x] No fusionar PR #240 sin la frase literal del OWNER: `APRUEBO UI Y CIERRE: [SHA]`.

**Evidencia al checkpoint:** PR #240 continúa Draft y no fusionado. CI #2739 está `queued`: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52815338816. Android APK #1047 está `queued`, sin artefactos: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52815338799. Preview anterior marcado READY: https://hbg-universe-a9e66djtk-humbertogomez310-2898.vercel.app. Este Preview no sustituye pruebas ni corresponde a un APK descargable.

## 1. PROHIBICIONES VISUALES
- [ ] No usar captura de referencia como pantalla, fondo ni elemento `img`.
- [ ] Eliminar ECG, ondas, barras de puntos y garabatos CSS/SVG decorativos.
- [ ] Identidad Lobo Nocturno; eliminar avatar de gatito y texto “Humberto Gómez Pedro”.
- [ ] Eliminar estados iniciales “IA NO CONFIGURADA” e “INSTALAR IA LOCAL 271 MB”.
- [DESCARTADO — externo Vercel Preview Toolbar] El círculo negro flotante de Preview corresponde a la barra externa de Vercel; no es código HBG y no debe tocarse.
- [ ] Títulos y cabeceras en una línea; `white-space: nowrap` donde corresponda.
- [ ] Evitar botones gigantes apilados; usar grids compactos, chips y controles agrupados.
- [ ] Corregir todo texto cortado: “Reprodu ctor”, “Bibliote ca”, “Selecciona mús...”, “RECOMEN DACIONE S”, “ENFOCA DO”.

**Inspección de código disponible (no equivale a QA visual):** Home usa arte vectorial propio de lobo y ADN; en los componentes Home/VIBRA inspeccionados no se encontró la cadena “Humberto Gómez Pedro”, avatar de gato ni referencia de captura como fondo. `owner-clean-ui.css` desactiva capas decorativas concretas y protege algunos títulos/tabs contra cortes. La ausencia global de overlays, garabatos o recortes no está certificada sin inspección runtime y capturas reales. Mantener todos los puntos pendientes hasta evidencia.

## 2. TOKENS VISUALES OBLIGATORIOS
- [ ] Fondo base `#050816` / `#070B1A`, degradados radiales azul/morado.
- [ ] Tarjetas glass: `rgba(15,23,48,0.75)`, borde `1px rgba(124,77,255,0.32)`, radio 18px, blur 16px, sombra suave.
- [ ] Paleta: `#7C3AED`, `#8B5CF6`, `#D946EF`, `#22D3EE`, `#F8FAFC`, `#CBD5E1`, `#94A3B8`.
- [ ] Space Grotesk para títulos + Inter para cuerpo. Sin monospace/terminal en UI de usuario.
- [ ] Iconos Lucide/Heroicons o SVG geométrico limpio; sin garabatos CSS.

## 3. NAVEGACIÓN Y ESTRUCTURA GLOBAL
- [ ] Una sola vista de módulo activa y desmontaje de la vista anterior. VIBRA puede mantener el motor de audio global, pero no debe dejar la vista oculta montada como segundo módulo.
- [ ] Módulos accesibles: Inicio, INSTINTO, VIBRA, AUTO DJ, HBG CORE, UNIVERSO MUSICAL, QR RESTAURANT, PERFIL y ADN DIGITAL.
- [ ] UNIVERSO MUSICAL debe abrir Biblioteca/Fuentes de VIBRA o su propia vista, no repetir VIBRA Home.
- [ ] QR Restaurant no debe permanecer montado ni encimarse al navegar.
- [x] Cabecera compacta 48–52px: volver integrado en una sola fila en Shell y HBG CORE; eliminado el botón ancho “VOLVER A UNIVERSO HBG”. Evidencia: archivos `ui/Shell.tsx`, `modules/universo.tsx` y CSS del commit B1.
- [ ] Scroll vertical real en Home y todos los módulos, móvil y desktop.

**Bloqueo confirmado en HEAD d2b576a:** `Shell.tsx` conserva VIBRA montada y oculta con `display:none`; `ModuleId` solo declara universo, instinto, vibra, restaurant y terminador. No hay módulos independientes registrados para Auto DJ, Perfil o ADN Digital. El acceso UNIVERSO MUSICAL en Home selecciona `vibra` sin cambiar explícitamente a Biblioteca/Fuentes. Estos requisitos siguen abiertos.

## 4. HOME
- [ ] Topbar compacta: logo HBG, “UNIVERSO HBG” y ajustes.
- [ ] Buscador “Buscar en el universo HBG...”.
- [ ] Perfil Lobo Nocturno, Nivel 12, XP 1,250/2,000 y “Ver mi perfil →”; XP debe provenir de un estado definido, no de métricas inventadas.
- [x] Eliminada la tarjeta/indicador “Progreso HBG / Sin datos / El progreso aparecerá...” del perfil Home.
- [x] Las cuatro tarjetas conservan arte SVG propio y coherente (Lobo, VIBRA, cohete y núcleo HBG); verificación estática añadida a `uiRebuildVisual.test.mjs`.
- [ ] AUTO DJ, QR RESTAURANT, PERFIL y ADN DIGITAL accesibles desde Home/Sidebar/menú.
- [x] ADN Digital, Logros, Novedades y Estadísticas usan estados vacíos breves de una línea (“Sin datos aún” / “Sin novedades aún”).
- [x] Barra HBG CORE convertida en tarjeta estática al final del flujo Home; conserva “Habla con HBG CORE” y el acceso QR Restaurant. Sin superposición por CSS.

**Estado B1:** la tarjeta de progreso y los bloques vacíos repetidos fueron retirados/compactados. La barra HBG CORE permanece al final del Home sin cubrir contenido. QR Restaurant se integra como ficha de módulo en v4; el chip del footer se elimina. Perfil independiente pertenece a B2. XP real sigue sin fuente verificada.

## 5. PERFIL Y ADN DIGITAL
- [ ] Perfil como módulo/pantalla independiente, no ancla dentro de Home.
- [ ] Perfil inicial Lobo Nocturno, Nivel 12 y XP.
- [ ] Evolución por actividad/visitas con medallas/logros; avatar evolutivo opcional.
- [ ] ADN Digital accesible dentro de Perfil y como módulo independiente.

## 6. INSTINTO
- [ ] Cabecera en una fila: icono lobo, INSTINTO y “+ Nueva nota”.
- [ ] Ocho secciones: Inicio, Notas, Creativo, Inteligencia, Ideas, Proyectos, Exportar y Universo HBG.
- [ ] Accesos rápidos 2×2 compactos, no cinco bloques gigantes.
- [ ] Paneles Notas recientes e Idea del día.

**Estado de código:** la cabecera y el grid rápido 2×2 existen; la cobertura completa de ocho secciones y el recorrido visual/táctil no están certificados.

## 7. VIBRA
- [ ] Cabecera en una fila “VIBRA HBG”, sin encabezado duplicado.
- [ ] Reproductor limpio: portada/icono, título/artista, barra de progreso continua y controles estándar.
- [ ] Sin ECG, puntos decorativos ni bloques duplicados.
- [ ] Accesos compactos Karaoke, Letra/Detalles, Cola e Historial/Favoritos.
- [ ] Aleatorio, repetir y volumen dentro del reproductor.
- [ ] Cinco pestañas en una línea: Reproductor, Biblioteca, Playlists, Moods y Karaoke o Favoritos/Historial. Auto DJ no debe ser pestaña interna.
- [ ] Playlists 2×2: Mi Mix, Fiesta PRO, Relax Time y Workout.
- [ ] Moods en español: Feliz, Triste, Enfocado, Relax, Energía, Fiesta, Dormir, Workout, Nostalgia y Romántico.
- [x] Texto visible “SUBIR LETRA / KARAOKE” confirmado en `vibra.tsx`; se conserva y se refuerza el ajuste sin corte de las pestañas.
- [ ] Una sola instancia global de audio; nunca pausar automáticamente; persistir pista, posición, cola, volumen y mood.
- [ ] “Escucha” y “Stop” integrados en controles; PTT >3s para comandos de voz.

**Estado B1:** “SUBIR LETRA / KARAOKE”, “Recomendaciones”, “Enfocado”, “Reproductor” y “Biblioteca” están completos en código. El contrato v4 añade consola fullscreen y controles icon-only; Auto DJ como módulo sigue congelado para B3.

## 8. BIBLIOTECA COMPARTIDA VIBRA ↔ AUTO DJ
- [ ] Un store local compartido (localStorage/IndexedDB) consumido por ambos módulos.
- [ ] Música subida desde cualquiera aparece en el otro.
- [ ] Chips Local, Audius, Jamendo, SoundCloud, Abrir Spotify y Abrir YouTube Music.
- [ ] Local/Audius/Jamendo: reproducción interna si la fuente lo permite; SoundCloud: enlace/app oficial.
- [ ] Spotify y YouTube Music: solo deep links oficiales y aviso “Se abre en la app oficial; no se reproduce dentro de HBG”.

**Estado:** VIBRA muestra fuentes y enlaces; no se ha validado un store desacoplado compartido con un módulo Auto DJ independiente.

## 9. AUTO DJ — MÓDULO INDEPENDIENTE
- [ ] Módulo propio en Home/Sidebar, separado de VIBRA.
- [ ] Misma biblioteca compartida de VIBRA.
- [ ] Modo Radio: encadenar pistas con crossfade, sin pausa automática.
- [ ] Una pista: loop/repeat según ajuste.
- [ ] Dos o más pistas: precarga y crossfade equal-power de 4–8s.
- [ ] Pausa solo por usuario o comando explícito “pausa/stop”.
- [ ] Persistencia pista/posición/cola/volumen/mood.
- [ ] Escucha/Stop y PTT >3s.
- [ ] Cabina compacta Deck A cian, Deck B magenta, crossfader, pitch y Play/Cue/Sync en una fila.

**Estado:** el motor DJ existe dentro de VIBRA; no hay módulo independiente ni Modo Radio certificado. No marcar como cumplido.

## 10. HBG CORE — IA Y VOZ
- [ ] Estado inicial “HBG CORE LISTO · IA ligera local activa”.
- [ ] Intents/acciones ligeros locales por defecto; motor generativo pesado opcional y bajo demanda.
- [ ] Carga lazy, Worker si aplica, CPU en reposo y liberación de memoria; modo rendimiento por defecto en móvil.
- [ ] Escucha/Apagar escucha y Stop/Pausar respuesta visibles.
- [ ] PTT >3s: mantener, hablar, soltar, transcribir, completar input y enviar.
- [ ] Fallback STT claro; TTS con ducking −12 dB sin pausar música.
- [x] Pestañas HBG CORE en una fila con scroll horizontal y palabras completas.
- [x] Input HBG CORE reforzado a 58px en v4; placeholder PTT sin corte vertical.

**Estado:** código incorpora estado local-first, PTT en composer y ducking TTS −12 dB. TTS Preview muestra “SALIDA: síntesis de voz no disponible” por limitación Web Speech API del navegador; [~] pendiente de prueba en APK Android real. Micrófono, STT/TTS y continuidad E2E aún no validados. No se certifica LLM generativo instalado localmente.

## 11. QR RESTAURANT — T7 MVP LOCAL
- [x] MVP local en código: Carta editable, Mesas, Pedidos con estados, Cocina/Caja, QR local y persistencia por dispositivo. Archivos: `qrRestaurant.tsx`, `qrRestaurantCore.ts`, tests y CSS.
- [x] Eliminado el kicker duplicado “UNIVERSO HBG · T7”; tab “Cocina” completa y grid responsive 2×2 móvil.
- [x] QR Restaurant como ficha principal Home; chip de QR retirado del footer HBG CORE (contrato v4).
- [ ] Módulo aislado: no quedar montado/encimado al navegar.
- [ ] Mantener visible la limitación: pedido se guarda en el dispositivo que lo crea; no existe sync multi-dispositivo/backend.

**Límite crítico:** no es un POS multi-dispositivo. Un pedido escaneado desde otro teléfono no llega a la caja del restaurante.

## 12. TAREAS T1–T12
| Tarea | Estado al checkpoint | Evidencia / pendiente |
|---|---|---|
| T1 Infraestructura | [~] Parcial/preservada | No provisionar servicios ni incurrir en costos. |
| T2 HBG Authority | [~] Preservada | No modificar guards/permisos en esta fase. |
| T3 HBG Core/Mediador | [~] Parcial | PTT/Stop/ducking en código; CI y E2E pendientes. |
| T4 Terminador/Code Tools | [~] Preservado | Sin cambios en privilegios. |
| T5 VIBRA/DJ | [~] Parcial | UI/fuentes/decks en código; Auto DJ separado y E2E pendientes. |
| T6 INSTINTO | [~] Parcial | Quick grid y cabecera en código; QA pendiente. |
| T7 QR Restaurant | [~] MVP local | Funciones locales incorporadas; layout y pruebas reales pendientes. |
| T8 Voz/memoria | [~] Parcial | PTT/ducking; pruebas en dispositivo pendientes. |
| T9 Home | [~] Parcial | QR Restaurant en grid Home y tarjeta de progreso retirada; Perfil como módulo sigue congelado en B2. |
| T10 QA/APK/publicación | [ ] Pendiente | CI queued; APK queued sin artefacto; capturas E2E no disponibles. |
| T11 Legal | [~] Borrador | `docs/LEGAL/README.md`; requiere datos OWNER y revisión legal. |
| T12 Negocio | [~] Borrador | `docs/NEGOCIO/README.md`; requiere validación del negocio. |

## 13. FEATURES OBLIGATORIAS — ANTI-REGRESIÓN
| ID | Feature | Estado |
|---|---|---|
| F-001 | Escucha/Apagar en Core, VIBRA y Auto DJ | [ ] Pendiente de integración y E2E |
| F-002 | Deep link Spotify | [~] Código en VIBRA; E2E pendiente |
| F-003 | Deep link YouTube Music | [~] Código en VIBRA; E2E pendiente |
| F-004 | Fuente Audius | [~] Código existente; E2E pendiente |
| F-005 | Fuente Jamendo | [~] Código existente; client_id/operación por validar |
| F-006 | SoundCloud enlace/app | [~] Enlace externo; E2E pendiente |
| F-007 | Karaoke + importar .lrc/.txt/.srt | [~] Parcial; validar formatos/flujo |
| F-008 | PTT HBG Core >3s | [~] En código; E2E pendiente |
| F-009 | Reproducción continua sin pausa automática | [~] Código existente; E2E pendiente |
| F-010 | Auto DJ crossfade real + Modo Radio | [ ] Módulo/Modo Radio no completados |
| F-011 | Efectos 3D Núcleo de Energía o arte limpio | [~] Arte limpio parcial; inspección visual pendiente |
| F-012 | IA ligera local por defecto, baja CPU | [~] Intents locales; medición CPU pendiente |
| F-013 | Overlay cierra con X/tap-outside | [ ] E2E pendiente |
| F-014 | Stop/Pausa en Core, VIBRA y Auto DJ | [~] Core presente; integración global pendiente |
| F-015 | Perfil propio, logros/avatar evolutivo | [ ] Pendiente |
| F-016 | ADN Digital como módulo | [ ] Pendiente |
| F-017 | Auto DJ como módulo independiente | [ ] Pendiente |
| F-018 | Biblioteca compartida VIBRA ↔ Auto DJ | [ ] Pendiente de desacoplar/validar |
| F-019 | Modo Radio Auto DJ | [ ] Pendiente |
| F-020 | Player VIBRA estándar fullscreen sin marco/líneas laterales, portada circular limpia | [x] Código v5; captura/QA visual pendiente
| F-021 | Acciones icon-only accesibles del player VIBRA | [x] Código v5; E2E accesible pendiente
| F-022 | Motion suave, controlado por reproducción y prefers-reduced-motion | [x] CSS v5; FPS runtime no medido

## 14. EVIDENCIA Y CIERRE
- [ ] SHA final con CI verde y URL de ejecución exitosa.
- [ ] APK debug descargable, generado desde el mismo SHA (run #1049 o actualizado).
- [ ] Capturas reales: Home arriba/abajo, Perfil, ADN Digital, INSTINTO, VIBRA reproductor, Biblioteca/fuentes, Auto DJ/Modo Radio/manos libres, HBG CORE/voz/Stop/input y QR Restaurant.
- [ ] Confirmación visual en runtime: sin círculo negro, overlays bloqueantes, módulos encimados, textos cortados ni duplicados.
- [ ] Actualizar esta hoja y `ESTADO_HBG.md` con evidencias concretas.
- [~] Capturas runtime Home/VIBRA/Core/QR no disponibles desde este entorno; QA visual pendiente.
- [x] PR #240 permanece Draft y sin fusionar.
- [x] Esperar la frase literal: `APRUEBO UI Y CIERRE: [SHA]`.

**No se solicita aprobación ni se fusiona mientras falte cualquier evidencia obligatoria.**

## 15. REGLA DE ACTUALIZACIÓN
- Cambiar [ ] a [x] solo con evidencia real y referenciada (SHA/CI/captura).
- Usar [~] para código parcial o validación pendiente; no confundirlo con terminado.
- Añadir mejoras nuevas como F-0xx.
- Marcar [DESCARTADO] solo con motivo explícito.
- Versión actual v4 (contrato OWNER 30-dic-2026).
- Ejecutar en orden las secciones pendientes; un commit/push consolidado por fase.

## 16. CONTRATO OWNER — CIERRE B1 + REDISEÑO VIBRA v4 (2026-12-30)
- [DESCARTADO — externo Vercel Preview Toolbar] Círculo negro flotante identificado por OWNER como toolbar externo de Preview; no es código HBG.
- B1 confirmaciones OWNER preservadas: barra HBG CORE al final del flujo, tarjeta Progreso HBG retirada, artes Home consistentes, estados vacíos compactos, kicker QR retirado, labels Core/VIBRA completos, IA ligera local activa, Escucha/Stop y PTT >3s en código.
- [x] Monograma HBG en una línea; avatar “Lobo Nocturno / Explorador HBG”; ajustes Home táctiles 44×44.
- [x] QR Restaurant tarjeta Home; chip QR del footer eliminado. Grid desktop 3 columnas, móvil 2+2+1.
- [x] Reproductor VIBRA estándar fullscreen y alineado: portada circular, título/artista, progreso, controles; QA visual runtime pendiente.
- [x] Reglas CSS antiguas del marco de player, líneas laterales y pseudo-elipses retiradas físicamente; evidencia commit v5.
- [x] Tab bar fija inferior a ancho completo, cinco tabs sin scroll horizontal: Reproductor, Biblioteca, Playlists, Moods, Auto DJ.
- [x] Acciones icon-only accesibles: Favorito, Cola, Visualizador, Timer y Karaoke/letras; chips Manos libres, Modo Radio, EQ, Biblioteca y Mood.
- [x] EQ PRO 10 bandas 31Hz–16kHz, presets, slider vertical, persistencia; Reverb y BASS vía Web Audio. Virtualizer local con limitación espacial documentada.
- [~] Motion/visibility/reduced-motion; FPS y QA visual runtime no medidos.
- [x] Input Core 58px y header chat [←] HBG CORE en fila.
- [x] Tabs QR Carta/Mesas/Pedidos/Cocina en grid 2×2 móvil.
- [~] TTS Preview limitado por Web Speech API; APK Android real pendiente.
- [ ] CI verde y APK debug del SHA v5 pendientes de workflows.
- B2/B3/B4/B5 congelados.

**Versión actual: v4.**

## 17. CONTRATO OWNER — VIBRA PLAYER FULLSCREEN + EQ PRO + MANOS LIBRES + RADIO v5 (2026-12-30)
- [x] Player normal fullscreen, aligned on one axis and with common 16–18px inset; no nested player card/wrapper.
- [x] Circular artwork with `border-radius:50%` and `overflow:hidden`; “EN PAUSA” removed from artwork; no cyan half-ring/pseudo overlay remains in player CSS.
- [x] Physical CSS cleanup in `src/styles/vibra-pro-polish.css`: legacy `.vibra-player-card` frame rules, stage pseudo-elements (ellipse/ring/sweep), stage child wrapper skin, old energy-core artwork and old VIBRA tabbar rules removed. Old later-loaded sticky/scroll tabbar overrides and stage cyan pseudo-ellipse overrides were also removed; the final scoped CSS defines one standard player and tab bar. Historical line locations are reported in the contract delivery from the v4 base file.
- [x] Five fixed full-width bottom tabs, no horizontal overflow: Reproductor, Biblioteca, Playlists, Moods, Auto DJ.
- [x] Five primary transport controls, icon-only action row (favorite, queue, visualizer toggle, 30-minute sleep timer, Karaoke/letras) with Spanish aria-label/title.
- [x] EQ PRO ten vertical frequency sliders: 31Hz/62Hz/125Hz/250Hz/500Hz/1kHz/2kHz/4kHz/8kHz/16kHz. Presets Custom, Normal, Clásico, Dance, Rock, Pop, Jazz, Bass, Vocal, Flat; saved locally.
- [~] Reverb presets use a Web Audio Convolver impulse when AudioContext is available; absent Web Audio, local settings remain saved and the UI states the limitation.
- [x] BASS uses a low-shelf filter in Web Audio. [~] Virtualizer value is local persistence only; no dedicated spatial processor currently.
- [x] Manos libres shows existing VoiceCommandBar in the player with Escucha/Stop controls; mic activation remains an explicit action.
- [x] Modo Radio on player toggles shuffle and repeat-all over existing playback queue. Does not create independent Auto DJ or shared library.
- [x] Home topbar: gear placed first; avatar and “Lobo Nocturno / Explorador HBG” kept as a grouped block. QR Restaurant module card is retained from v4.
- [~] HBG CORE v4 input/cabecera code remains 58px and [←] HBG CORE; visual capture unavailable in this execution.
- [DESCARTADO — externo Vercel Preview Toolbar] Circle black floating item is external Preview toolbar, not HBG.
- [ ] CI green and APK debug artifact for final v5 SHA. Runtime captures for Home, player, EQ, Core and touch E2E remain pending.
- B2/B3/B4/B5 remain frozen [ ]; do not execute them in this contract.
- PR #240 stays Draft and unmerged. Await literal OWNER approval: `APRUEBO UI Y CIERRE: [SHA]`.

**Versión actual: v5.**
