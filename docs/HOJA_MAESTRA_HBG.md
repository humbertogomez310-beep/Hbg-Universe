# HOJA MAESTRA — UNIVERSO HBG
**Versión:** v10 · **Fecha de revisión:** 2027-01-02 — reconciliación de alcance T7 y auditoría de PR #240.
**Rama activa:** `hbg/ui-rebuild-real` · **PR #240:** DRAFT, abierto, sin fusionar.  
**Código validado:** `4c56c1e70f315bbac3675db132b1631768e60cd3`.
**Evidencia exacta:** CI [#53244472580](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/53244472580) — 662 pruebas aprobadas, 0 fallidas; typecheck, build de producción y PWA aprobados sobre `4c56c1e7`. No se generó APK para este SHA: el disparador automático Android está retenido hasta aceptación visual OWNER. El APK de `f13c6932` es histórico y no valida el código actual. Vercel Preview READY para el código SHA `4c56c1e7`: https://hbg-universe-g7yk0j7cg-humbertogomez310-2898.vercel.app. Está protegido por Vercel; no se generó enlace público temporal ni se afirma inspección visual automatizada. Pruebas físicas y capturas OWNER pendientes.

> Esta hoja es la fuente única de verdad del alcance UI/funcional. Sustituye las listas de trabajo anteriores. El historial de `ESTADO_HBG.md` es evidencia histórica, no autoriza a marcar requisitos como terminados.

## 0. GOBERNANZA Y LÍMITES (NO NEGOCIABLE)
- [x] Mantener rama `hbg/ui-rebuild-real`, PR #240 Draft, sin fusionar. Estado verificado en GitHub: [PR #240](https://github.com/humbertogomez310-beep/Hbg-Universe/pull/240).
- [~] Alcance de código sin pagos/trials/APIs de pago: no se activaron servicios en esta ejecución; el costo mensual efectivo requiere confirmación OWNER.
- [x] No tocar Neon compartido, Render ni Producción en esta iteración.
- [x] No tocar PR #194/#210 ni eliminar ramas.
- [x] Historial de B1–B3/T7–T12 preservado; código validado en `4c56c1e7` y evidencia actualizada en este checkpoint.
- [x] Suite 662/662, typecheck, build de producción y PWA verdes en `4c56c1e7`.
- [x] El workflow Android no se dispara automáticamente en esta rama; APK nuevo diferido hasta aceptación visual OWNER. Capturas y pruebas físicas siguen pendientes.
- [x] No fusionar PR #240 sin la frase literal del OWNER: `APRUEBO UI Y CIERRE: [SHA]`.

**Evidencia al checkpoint:** PR #240 sigue Draft y no fusionado. El CI, typecheck, build y PWA corresponden al HEAD `4c56c1e7`. No hay despliegue Production. El Preview del SHA actual está READY pero protegido; la inspección visual runtime y la prueba física OWNER siguen pendientes.

## 1. PROHIBICIONES VISUALES
- [ ] No usar captura de referencia como pantalla, fondo ni elemento `img`.
- [ ] Eliminar ECG, ondas, barras de puntos y garabatos CSS/SVG decorativos.
- [ ] Identidad Lobo Nocturno; eliminar avatar de gatito y texto “Humberto Gómez Pedro”.
- [ ] Eliminar estados iniciales “IA NO CONFIGURADA” e “INSTALAR IA LOCAL 271 MB”.
- [DESCARTADO — externo Vercel Preview Toolbar] El círculo negro flotante de Preview corresponde a la barra externa de Vercel; no es código HBG y no debe tocarse.
- [ ] Títulos y cabeceras en una línea; `white-space: nowrap` donde corresponda.
- [ ] Evitar botones gigantes apilados; usar grids compactos, chips y controles agrupados.
- [ ] Corregir todo texto cortado: “Reprodu ctor”, “Bibliote ca”, “Selecciona mús...”, “RECOMEN DACIONE S”, “ENFOCA DO”.

**Inspección de código disponible (no equivale a QA visual):** Home usa arte dedicado por módulo y las tarjetas renderizan mediante `.hbg-home-app-image-wrap` / `.hbg-home-app-image`. Las referencias de INSTINTO y HBG CORE están aprobadas; las imágenes actuales de VIBRA (ecualizador) y AUTO DJ (audífonos) están rechazadas y no son dirección visual aprobada. `owner-clean-ui.css` desactiva capas decorativas concretas y protege algunos títulos/tabs contra cortes. La ausencia global de overlays, garabatos o recortes no está certificada sin inspección runtime y capturas reales. Mantener todos los puntos pendientes hasta evidencia.

## 2. TOKENS VISUALES OBLIGATORIOS
- [ ] Fondo base `#050816` / `#070B1A`, degradados radiales azul/morado.
- [ ] Tarjetas glass: `rgba(15,23,48,0.75)`, borde `1px rgba(124,77,255,0.32)`, radio 18px, blur 16px, sombra suave.
- [ ] Paleta: `#7C3AED`, `#8B5CF6`, `#D946EF`, `#22D3EE`, `#F8FAFC`, `#CBD5E1`, `#94A3B8`.
- [ ] Space Grotesk para títulos + Inter para cuerpo. Sin monospace/terminal en UI de usuario.
- [ ] Iconos Lucide/Heroicons o SVG geométrico limpio; sin garabatos CSS.

## 3. NAVEGACIÓN Y ESTRUCTURA GLOBAL
- [x] Una sola vista de módulo activa y desmontaje de la vista anterior; el runtime de audio compartido queda fuera de las vistas.
- [x] Módulos registrados y enroutables: Inicio, INSTINTO, VIBRA, AUTO DJ, HBG CORE, UNIVERSO MUSICAL, PERFIL y ADN DIGITAL.
- [x] UNIVERSO MUSICAL guarda contexto y abre Biblioteca/Fuentes de VIBRA, no el reproductor sin contexto.
- [x] T7 QR Restaurant permanece congelada como especificación; no se registra ni enruta como módulo activo.
- [x] La suite oficial incluye `homeCardArtDirection.test.mjs`, accesibilidad ArrowUp/ArrowDown del menú Home y contrato de acceso ADN Digital.
- [x] Cabecera compacta 48–52px: volver integrado en una sola fila en Shell y HBG CORE; eliminado el botón ancho “VOLVER A UNIVERSO HBG”. Evidencia: archivos `ui/Shell.tsx`, `modules/universo.tsx` y CSS del commit B1.
- [ ] Scroll vertical real en Home y todos los módulos, móvil y desktop.

**Evidencia B2:** `Shell.tsx` representa solo `activeModule`; VIBRA/Auto DJ conservan el runtime de audio compartido sin conservar montado el componente visual. `UniversoLanding.tsx` enruta Perfil/ADN y selecciona Biblioteca al abrir UNIVERSO MUSICAL. Typecheck y tests estáticos pasan; queda la verificación táctil/visual en dispositivo.

## 4. HOME
- [ ] Topbar compacta: logo HBG, “UNIVERSO HBG” y ajustes.
- [ ] Buscador “Buscar en el universo HBG...”.
- [x] Perfil Lobo Nocturno, Nivel 12, XP inicial 0/2,000 y “Ver mi perfil →”; primera entrada registra la visita sin XP y cada sesión posterior suma 100 XP.
- [x] Eliminada la tarjeta/indicador “Progreso HBG / Sin datos / El progreso aparecerá...” del perfil Home.
- [~] Home usa arte dedicado por módulo. Las referencias de INSTINTO y HBG CORE están aprobadas; las imágenes actuales de VIBRA (ecualizador) y AUTO DJ (audífonos) están rechazadas y no son dirección visual aprobada. Su replanteamiento requiere decisión del OWNER.
- [ ] AUTO DJ, PERFIL y ADN DIGITAL accesibles desde Home/Sidebar/menú.
- [x] ADN Digital, Logros, Novedades y Estadísticas usan estados vacíos breves de una línea (“Sin datos aún” / “Sin novedades aún”).
- [x] Barra HBG CORE convertida en tarjeta estática al final del flujo Home; conserva “Habla con HBG CORE”. Sin superposición por CSS.
- [x] Tarjeta ADN HBG incluye acceso directo “Ver ADN Digital” desde Home.

**Estado v6:** Perfil y ADN Digital son destinos independientes; el acceso Home/Perfil y sus estados locales existen. La evidencia de runtime/dispositivo sigue pendiente.

## 4-A. T13 — HOME COMO PANTALLA INICIAL
- [~] Cada apertura en frío inicia en Home en móvil, tablet y escritorio; la navegación a módulos sigue disponible tras entrar.
- [~] Shell deja de reservar una columna lateral vacía cuando Home está activa; el dashboard ocupa el ancho completo.
- [~] Navegación lateral visible en escritorio y navegación horizontal compacta en móvil/tablet (hasta 800px).
- [~] Tarjeta de perfil Home lee XP desde `readProfileProgress()` y muestra valor/porcentaje accesible; sin porcentaje CSS fijo.
- [~] Añadir `profileState.test.mjs` al comando oficial `pnpm test` y cubrir el contrato Home/Shell/responsive.
- [ ] Validación visual real en escritorio, tablet y teléfono; prueba física OWNER pendiente.

**Estado T13-A:** Home/Shell/responsive y sus pruebas estáticas están incorporados; CI/typecheck/build del SHA `4c56c1e7` aprobados. La inspección visual runtime y la validación OWNER en dispositivo siguen pendientes.

## 5. PERFIL Y ADN DIGITAL
- [x] Perfil como módulo independiente y accesible desde Home.
- [x] Estado inicial Lobo Nocturno, Nivel 12 · Explorador, XP 0/2,000; la barra refleja solo el progreso del nivel actual.
- [x] Progreso local evolutivo por visitas, medallas/logros y preferencia configurable de avatar; la primera sesión conserva el XP inicial y las sesiones posteriores suman 100 XP; umbral existente de 2.000 XP por nivel.
- [x] ADN Digital como módulo y accesible desde Perfil; contiene Instinto dominante, Vibra principal, Creador de ideas, nivel y visualización de hélice.
- [~] Verificar en dispositivo que las acciones, el progreso y el diseño responsive se presentan correctamente.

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
- [x] Cinco pestañas fijas: Reproductor, Biblioteca, Playlists, Moods y Karaoke. Auto DJ no es pestaña de VIBRA.
- [ ] Playlists 2×2: Mi Mix, Fiesta PRO, Relax Time y Workout.
- [ ] Moods en español: Feliz, Triste, Enfocado, Relax, Energía, Fiesta, Dormir, Workout, Nostalgia y Romántico.
- [x] Texto visible “SUBIR LETRA / KARAOKE” confirmado en `vibra.tsx`; se conserva y se refuerza el ajuste sin corte de las pestañas.
- [x] Runtime de audio compartido VIBRA/Auto DJ con checkpoint local de pista, posición, cola, volumen y mood; navegación no pausa por sí sola.
- [x] “Escucha” y “Stop” en el panel de voz; Push-to-talk de navegador activa captura después de mantener más de 3 segundos.

**Estado B1:** wrapper raíz `.hbg-vibra-pro` sin border/outline/box-shadow; pruebas estáticas verifican la regla y las cinco pestañas. El layout visual final en teléfono requiere evidencia OWNER.

## 7-A. HBG SMART MUSIC DISCOVERY
- [~] HBG CORE entiende «busca música gratuita», «búscame [canción]», consultas canción/artista y respuestas breves de estilo/género/época (por ejemplo «para bailar», «rock», «noventas»).
- [~] Una búsqueda unificada consulta la biblioteca local y en paralelo los catálogos Audius y Jamendo cuando está configurado; no muestra selectores de proveedor al usuario. Las consultas de género/actividad se normalizan a tags amplios, incluidos corridos, corridos tumbados y regional mexicano.
- [x] Resultados unificados con título, artista, duración y artwork disponible; deduplicación por título+artista y orden de coincidencia.
- [x] Jamendo utiliza búsqueda de texto/tags e incluye metadatos de licencia; solo incorpora pistas CC BY o CC0 con URL de licencia y atribución. Excluye NC, ND y SA.
- [~] La búsqueda manual presenta opciones; una orden explícita de reproducción por estilo («pon corridos», «corridos tumbados», «pon música para bailar») busca primero en la biblioteca y, si no hay coincidencias, consulta automáticamente los catálogos configurados. Si encuentra pistas reproducibles, crea una cola continua con repetición hasta que el usuario pause.
- [x] Reutiliza el motor y la biblioteca compartidos de VIBRA; no crea un reproductor paralelo.
- [~] Si no hay resultados, HBG ofrece continuar con Spotify o YouTube Music mediante sus enlaces oficiales externos; no simula reproducción dentro de VIBRA ni afirma que una cuenta esté conectada.
- [x] Typecheck, suite y CI del SHA `4c56c1e7` aprobados; [ ] validación OWNER en Preview/dispositivo y revisión de disponibilidad/licencias de catálogos antes de Production.

**Límites actuales:** Audius se consulta mediante su API oficial; el uso de la API y las pistas está sujeto a sus API Terms y Open Music License, que el OWNER debe revisar/aceptar antes de Production. Jamendo requiere un client_id de lectura gratuito configurado como VITE_JAMENDO_CLIENT_ID o en la preferencia local ya existente. Se admiten únicamente licencias CC BY/CC0 en Jamendo. La disponibilidad depende de la API, red y derechos de reproducción; los fallos parciales no descartan resultados de las demás fuentes.

## 8. BIBLIOTECA COMPARTIDA VIBRA ↔ AUTO DJ
- [x] VIBRA y Auto DJ consumen la misma biblioteca IndexedDB (`vibraDB`); no requieren archivos cargados para renderizar vacíos.
- [x] Chips Local, Audius, Jamendo, SoundCloud, Abrir Spotify y Abrir YouTube Music.
- [x] Fuentes reproducibles dentro se mantienen limitadas a Local/Audius/Jamendo; SoundCloud es enlace y Spotify/YouTube Music son deep links.
- [x] Aviso visible: “Se abre en la app oficial; no se reproduce dentro de HBG”.
- [~] La importación y disponibilidad cruzada requieren prueba física con un archivo local.

## 9. AUTO DJ — MÓDULO INDEPENDIENTE
- [x] Módulo propio en Home/Sidebar; el motor compartido no duplica el catálogo.
- [x] Modo Radio activa continuidad Auto DJ, shuffle/repetición y crossfade del motor.
- [x] Cabina con Deck A cian, Deck B magenta, crossfader equal-power, BPM, Play/Cue/Sync.
- [x] Escucha/Stop en panel y PTT >3s en navegador cuando se selecciona ese modo de voz.
- [~] Continuidad de radio, mezcla y PTT Android sin interrupción deben verificarse físicamente.

## 10. HBG CORE — IA Y VOZ
- [ ] Estado inicial “HBG CORE LISTO · IA ligera local activa”.
- [ ] Intents/acciones ligeros locales por defecto; motor generativo pesado opcional y bajo demanda.
- [ ] Carga lazy, Worker si aplica, CPU en reposo y liberación de memoria; modo rendimiento por defecto en móvil.
- [~] Consola Manos Libres global montada una sola vez por Shell, no dentro de VIBRA ni dentro del diálogo HBG CORE; debe recibir eventos de voz aunque el usuario navegue por Inicio, INSTINTO, VIBRA, AUTO DJ, Perfil u otros módulos. Los controles aparecen en el panel global HBG CORE; el receptor permanece montado en Shell aunque el panel esté cerrado.
- [ ] PTT >3s: mantener, hablar, soltar, transcribir, completar input y enviar.
- [ ] Fallback STT claro; TTS con ducking −12 dB sin pausar música.
- [x] Pestañas HBG CORE en una fila con scroll horizontal y palabras completas.
- [x] Input HBG CORE reforzado a 58px en v4; placeholder PTT sin corte vertical.

**Checkpoint global de voz — 2027-01-01:** `VoiceCommandBar` se trasladó de `UniversoModule` a `Shell`, se eliminó la instancia duplicada y la preferencia de respuesta hablada usa una clave global con lectura de compatibilidad de la clave anterior. El componente permanece montado como hijo directo del diálogo global de Shell, incluso cuando el panel se oculta; no depende del montaje de UniversoModule. La consola nativa sigue dependiendo del servicio Android y del modelo local disponible. El montaje global está implementado; el reconocimiento real, la recepción de comandos al navegar y la prueba física en Galaxy A05s siguen pendientes. PWA/Web Speech no se equipara a escucha nativa permanente. TTS Preview y la continuidad E2E tampoco están validados. No se certifica LLM generativo instalado localmente.

## 11. QR RESTAURANT — T7 CONGELADA

- [x] Se conserva únicamente la especificación funcional en `docs/T7-QR-RESTAURANT-MOBILE.md`.
- [x] No existe módulo operativo, ruta pública, tarjeta Home, comandos de voz ni generación QR activa en esta rama.
- [ ] Reabrir T7 requiere decisión expresa del OWNER después de estabilizar y aceptar la base de Universo HBG.

**Estado:** fuera del alcance de esta reconstrucción. No implementar, activar ni validar QR Restaurant durante esta fase.

## 12. TAREAS T1–T12
| Tarea | Estado al checkpoint | Evidencia / pendiente |
|---|---|---|
| T1 Infraestructura | [~] Parcial/preservada | No provisionar servicios ni incurrir en costos. |
| T2 HBG Authority | [~] Preservada | No modificar guards/permisos en esta fase. |
| T3 HBG Core/Mediador | [~] Parcial | PTT/Stop/ducking en código; CI y E2E pendientes. |
| T4 Terminador/Code Tools | [~] Preservado | Sin cambios en privilegios. |
| T5 VIBRA/DJ | [~] Parcial | UI/fuentes/decks en código; Auto DJ separado y E2E pendientes. |
| T6 INSTINTO | [~] Parcial | Quick grid y cabecera en código; QA pendiente. |
| T7 QR Restaurant | CONGELADA | Solo especificación; implementación operativa reservada para una fase posterior autorizada por OWNER. |
| T8 Voz/memoria | [~] Parcial | PTT/ducking; pruebas en dispositivo pendientes. |
| T9 Home | [~] Validación local | Perfil/ADN se enrutan desde Home; inspección física pendiente. |
| T10 QA/APK/publicación | [~] CI/PWA/Preview READY; APK y prueba física pendientes | Suite automatizada 662/662, typecheck, build producción/PWA; CI #53244472580, código SHA `4c56c1e7`; Preview READY protegido; APK diferido hasta aceptación visual y capturas/prueba Samsung Galaxy A05s OWNER pendientes. |
| T11 Legal | [~] Borrador ampliado | Privacidad, términos, almacenamiento, micrófono, licencias, credenciales e incidentes documentados; faltan responsable/contacto, inventario final y revisión jurídica. |
| T12 Negocio | [~] Propuesta no activada | Modelo, escenarios de precios no aprobados, límite de gasto $0, distribución, soporte, beta, alianzas y crecimiento documentados; validación OWNER pendiente. |

## 13. FEATURES OBLIGATORIAS — ANTI-REGRESIÓN
| ID | Feature | Estado |
|---|---|---|
| F-001 | Escucha/Apagar en Core, VIBRA y Auto DJ | [~] Controles presentes; prueba física pendiente |
| F-002 | Deep link Spotify | [~] Fuente enlazada oficialmente; E2E pendiente |
| F-003 | Deep link YouTube Music | [~] Fuente enlazada oficialmente; E2E pendiente |
| F-004 | Fuente Audius | [~] Selector/reproducción en código; E2E pendiente |
| F-005 | Fuente Jamendo | [~] Selector/reproducción en código; client_id/operación por validar |
| F-006 | SoundCloud enlace/app | [~] Enlace externo; E2E pendiente |
| F-007 | Karaoke + importar .lrc/.txt/.srt | [~] Código y tests; validar flujo en dispositivo |
| F-008 | PTT HBG Core >3s | [~] Captura de navegador requiere sostener 3,001 ms; E2E pendiente |
| F-009 | Reproducción continua sin pausa automática | [~] Runtime/checkpoint en código; prueba navegación pendiente |
| F-010 | Auto DJ crossfade real + Modo Radio | [~] Módulo/motor implementados; prueba con archivos reales pendiente |
| F-011 | Efectos 3D Núcleo de Energía o arte limpio | [~] Arte limpio; inspección visual pendiente |
| F-012 | IA ligera local por defecto, baja CPU | [~] Intents locales; medición CPU pendiente |
| F-013 | Overlay cierra con X/tap-outside | [ ] E2E pendiente |
| F-014 | Stop/Pausa en Core, VIBRA y Auto DJ | [~] Controles presentes; navegación/audio E2E pendiente |
| F-015 | Perfil propio, logros/avatar evolutivo | [~] Estado local implementado y cubierto por tests; prueba visual pendiente |
| F-016 | ADN Digital como módulo | [~] Módulo/rutas implementados; prueba visual pendiente |
| F-017 | Auto DJ como módulo independiente | [~] Registro/entry point implementados; prueba física pendiente |
| F-018 | Biblioteca compartida VIBRA ↔ Auto DJ | [~] Una base IndexedDB compartida; comprobar importación cruzada |
| F-019 | Modo Radio Auto DJ | [~] Código activa continuidad y crossfade; probar con pista real |
| F-020 | Player VIBRA estándar fullscreen sin marco/líneas laterales, portada circular limpia | [~] Tests locales; confirmación visual OWNER pendiente |
| F-021 | Acciones icon-only accesibles del player VIBRA | [~] Labels y tests estáticos; E2E accesible pendiente |
| F-022 | Motion suave, controlado por reproducción y prefers-reduced-motion | [~] CSS; FPS runtime no medido |
| F-023 | HBG Smart Music Discovery: búsqueda local + catálogos gratuitos, resultados desambiguados y reproducción por orden explícita | [~] Código, pruebas y CI aprobados; proveedor externo/runtime y validación OWNER pendientes |

## 14. EVIDENCIA Y CIERRE

- [x] Código funcional validado: `4c56c1e70f315bbac3675db132b1631768e60cd3`.
- [x] CI #53244472580 sobre ese SHA: 662/662 pruebas aprobadas, 0 fallidas; typecheck, build de producción y PWA aprobados.
- [x] CI de documentación #53244982778 sobre HEAD documental `0f45e0dc391846aa4c5459a2277122f8c62770e3`: completado con éxito; no modificó código de aplicación.
- [x] Vercel Preview READY para el código SHA `4c56c1e7`: https://hbg-universe-g7yk0j7cg-humbertogomez310-2898.vercel.app. Acceso protegido; no se creó enlace público temporal ni se afirma inspección visual automatizada.
- [ ] APK debug del código actual: diferido hasta aceptación visual expresa del OWNER. El APK de `f13c6932` es histórico y no valida el código actual.
- [ ] Capturas reales: Home arriba/abajo, Perfil, ADN Digital, INSTINTO, VIBRA reproductor, Biblioteca/fuentes, Auto DJ/Modo Radio/manos libres y HBG CORE/voz/Stop/input.
- [ ] Confirmación visual en runtime: sin overlays bloqueantes, módulos encimados, textos cortados ni duplicados; prueba física en Samsung Galaxy A05s.
- [x] Actualizar esta hoja v10 y `docs/T10-QA-CHECKLIST.md` con evidencia actual.
- [x] PR #240 permanece Draft y sin fusionar; no Production.
- [x] Esperar la frase literal: `APRUEBO UI Y CIERRE: [SHA]`.

**No se solicita aprobación ni se fusiona mientras falte cualquier evidencia obligatoria.**

## 15. REGLA DE ACTUALIZACIÓN
- Cambiar [ ] a [x] solo con evidencia real y referenciada (SHA/CI/captura).
- Usar [~] para código parcial o validación pendiente; no confundirlo con terminado.
- Añadir mejoras nuevas como F-0xx.
- Marcar [DESCARTADO] solo con motivo explícito.
- Versión actual v10; SHA/CI y Preview actuales registrados en sección 19. APK del código actual pendiente de aceptación visual OWNER.
- Ejecutar en orden las secciones pendientes; un commit/push consolidado por fase.

## 16. HISTORIAL DE CONTRATOS ANTERIORES
Los contratos v4/v5 se conservan en el historial Git. Sus nombres de pestaña (incluido Auto DJ como tab), decisiones de módulos congelados y estados de cierre fueron supersedidos por esta fuente v9 y no son instrucciones vigentes.
- [x] BASS uses a low-shelf filter in Web Audio. [~] Virtualizer value is local persistence only; no dedicated spatial processor currently.
- [x] Manos libres shows existing VoiceCommandBar in the player with Escucha/Stop controls; mic activation remains an explicit action.
- [x] Modo Radio on player toggles shuffle and repeat-all over existing playback queue. Does not create independent Auto DJ or shared library.
- [x] Home topbar: gear placed first; avatar and “Lobo Nocturno / Explorador HBG” kept as a grouped block. QR Restaurant module card retained from v4 (historical note; superseded by the T7 freeze recorded in v10).
- [~] HBG CORE v4 input/cabecera code remains 58px and [←] HBG CORE; visual capture unavailable in this execution.
- [DESCARTADO — externo Vercel Preview Toolbar] Circle black floating item is external Preview toolbar, not HBG.
- [ ] CI green and APK debug artifact for final v5 SHA. Runtime captures for Home, player, EQ, Core and touch E2E remain pending.
- B2/B3/B4/B5 remain frozen [ ]; do not execute them in this contract.
- PR #240 stays Draft and unmerged. Await literal OWNER approval: `APRUEBO UI Y CIERRE: [SHA]`.

**Versión actual: v10.**


## 17. FASE 3 — T8/T9 · CHECKPOINT 2027-01-01

**Estado histórico:** Este checkpoint queda supersedido por la reconciliación y evidencia actual de la sección 19. No utilizar su estado de “fase iniciada” como estado actual.

### T8 — Voz, memoria y experiencia unificada
- [x] Consola global de voz permanece montada desde Shell, no depende del módulo activo.
- [x] Manos Libres conserva activación explícita; no se inicia escucha automática al arrancar.
- [x] Android conserva el servicio nativo de reconocimiento offline y controles de pausa/reanudación; el reconocimiento depende de compatibilidad y modelo local instalado.
- [x] La memoria HBG CORE mantiene persistencia local y sincronización remota detrás de flags y consentimiento explícito; no se fusionan los almacenes privados de INSTINTO ni TERMINADOR.
- [x] Se verificó el límite de autoridad: el contexto de memoria no otorga roles ni permisos.
- [~] La prueba real de micrófono, pantalla bloqueada, permisos, continuidad al navegar y sincronización entre dispositivos sigue pendiente en hardware real.

### T9 — Aplicación principal, diseño y navegación
- [x] Shell escribe entradas de historial SPA al cambiar de módulo.
- [x] El evento `popstate` devuelve la navegación a la vista anterior; una entrada inválida vuelve a Home.
- [x] El historial vuelve a aplicar el gate OWNER: una entrada histórica de TERMINADOR no monta el módulo si la sesión no está confirmada.
- [x] Android mantiene su manejo nativo de Back mediante `WebView.canGoBack()`; el historial SPA permite que el botón físico recorra los módulos antes de cerrar la actividad.
- [x] Android asigna las teclas físicas de volumen a `AudioManager.STREAM_MUSIC`, para controlar reproducción multimedia y no el volumen de llamada.
- [x] Se agregaron pruebas de regresión estáticas para historial, gate OWNER y stream multimedia.

### Evidencia de CI y APK
- **SHA de código validado:** `3d5a5fa04999e14770d0845aedf07acc2bbdae1d`.
- **HBG Universe CI:** run [53216187248](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/53216187248), completado con éxito.
- **Pruebas de aplicación:** 647 aprobadas, 0 fallidas.
- **Typecheck, build de producción y build PWA:** aprobados.
- **Android APK:** run [53216187041](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/53216187041), completado con éxito; pruebas Android y empaquetado APK aprobados.
- **Artefacto APK:** ID `18431359251`, disponible en el run de Android. Es un APK debug para pruebas, no una publicación de producción.
- **Vercel:** el check externo reportó límite de cuota `build-rate-limit`; no es un fallo de CI ni se intentó eludirlo.
- **Prueba física:** pendiente. La compilación y los tests automatizados no certifican el comportamiento en Samsung Galaxy A05s ni en otros dispositivos.

### Límites y continuidad
- La Fase 2 de orquestación cliente queda cerrada en el checkpoint v9 conforme a `docs/HBG-ORCHESTRATION-PHASE-2.md`; las pruebas físicas T8/T9 y la auditoría visual runtime permanecen como aceptación OWNER separada.
- Fase 3 continúa con pruebas E2E de voz/memoria, validación física de Back/volumen, navegación táctil y auditoría responsive de Home y módulos.
- PR #240 permanece Draft y sin fusionar. No se ha desplegado ni publicado producción.
- No se modificaron HBG Authority, roles/guards, credenciales, Neon compartido ni Render.


## 18. CHECKPOINT TÉCNICO ANTERIOR — HISTÓRICO (SUPERSEDIDO POR SECCIÓN 19) — 2027-01-02

**Nota:** toda la evidencia de este bloque corresponde al SHA antiguo `aad03c5`; no usarla para certificar el código actual.

**SHA de código:** `aad03c5dd0009ee751af3a85609af7e93d158c42`.

- CI HBG Universe #53223026929: 664 pruebas de aplicación aprobadas, 0 fallidas; typecheck, build de producción y PWA aprobados.
- Android APK #53223026864: build y empaquetado debug aprobados; artefacto ID `18433949572`; SHA-256 `e710f96a668cee1ed7ca7d715628adc9387dc9496d618d6d80c4469437f2357b`.
- Vercel Preview del mismo SHA: READY, `https://hbg-universe-qbrbs9t8p-humbertogomez310-2898.vercel.app`. No es Production. La protección del Preview impide inspección automatizada por el navegador disponible; no se afirma captura ni QA visual runtime.
- Ajustes incorporados: objetivos táctiles mínimos de 44px para controles y campos de texto móviles; barra de estado y navegación Android con iconos claros sobre fondo oscuro; diálogos HBG CORE y OwnerGate con gestión de foco/teclado; menús Home/Shell y popover PWA con cierre por toque externo/Escape; pruebas para los contratos reales de arte de Home.
- Home conserva imágenes dedicadas por módulo. INSTINTO y HBG CORE tienen referencia visual aprobada. Los artes actuales de VIBRA (ecualizador) y AUTO DJ (audífonos) son referencias rechazadas; no deben declararse finales ni reutilizarse como dirección visual. Su sustitución queda pendiente de decisión expresa del OWNER.
- La inspección de código y pruebas estáticas no certifica renderizado real en todos los tamaños. Las capturas visuales, la comprobación de safe areas/barras del sistema y la prueba física en Samsung Galaxy A05s siguen reservadas al OWNER al final.
- PR #240 permanece Draft, abierta y sin fusionar. No se desplegó Production ni se modificó Neon, Render o HBG Authority.


## 19. RECONCILIACIÓN DE ALCANCE — 2027-01-02

- T7 permanece congelada como especificación; la implementación operativa QR detectada en PR #240 fue retirada del alcance activo.
- Home, Sidebar, Shell, registro de módulos y comandos de voz ya no exponen QR Restaurant.
- Home ofrece acceso directo a ADN Digital; el menú de Home soporta ArrowUp/ArrowDown y las pruebas visuales están incluidas en la suite oficial.
- Perfil inicia con Lobo Nocturno, Nivel 12 y 0/2.000 XP. La primera sesión registra la visita sin sumar XP; cada sesión posterior suma 100 XP. La barra usa el XP del nivel actual y vuelve a cero al subir de nivel. La migración borra el XP anterior y conserva visitas y avatar.
- INSTINTO expone la sección Creativo; conserva las ocho secciones requeridas.
- CI #53244472580: 662/662, typecheck, build producción y PWA aprobados en SHA `4c56c1e7`.
- Android APK no generado para el SHA actual; push trigger retirado y empaquetado diferido hasta aceptación visual OWNER.
- Aviso no bloqueante: el chunk opcional de motor IA local es de 6.143,18 kB (2.173,56 kB gzip). Se mantiene como importación dinámica y fuera del precache inicial PWA; candidato de optimización posterior, no bloquea la ruta inicial.
- Preview READY y accesible con autenticación Vercel: https://hbg-universe-g7yk0j7cg-humbertogomez310-2898.vercel.app. Capturas visuales y prueba física OWNER en Samsung Galaxy A05s siguen pendientes.
- PR #240 permanece Draft, abierta y sin merge; la rama sigue 2 commits detrás de main y GitHub reporta mergeabilidad dirty. No rebasear ni fusionar sin decisión soberana del OWNER.
