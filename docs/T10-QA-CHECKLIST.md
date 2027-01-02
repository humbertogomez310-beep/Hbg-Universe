# T10 — Checklist de QA de Universo HBG

**Estado:** lista de ejecución para el HEAD que se someta a CI. Las casillas de runtime requieren prueba física y evidencia del OWNER; no se marcan por inspección estática.

## Navegación y layout

- [ ] Home abre cada módulo desde sus tarjetas o Sidebar; Volver y Android Back no dejan pantallas superpuestas.
- [ ] Solo el módulo activo permanece montado; VIBRA se desmonta visualmente y el audio global continúa.
- [ ] Home, módulos y navegación tienen scroll vertical útil en móvil y escritorio.
- [ ] Home: probar menú por teclado ArrowUp/ArrowDown y botón directo de ADN Digital (tests estáticos incluidos; recorrido runtime pendiente).
- [ ] Perfil abre como módulo; ADN Digital abre desde Home y Perfil mediante el acceso directo y Sidebar (implementado y cubierto estáticamente; validación runtime/física pendiente).
- [ ] UNIVERSO MUSICAL abre VIBRA con Biblioteca/Fuentes activa.
- [ ] Auto DJ abre como módulo independiente y comparte la biblioteca local de VIBRA.

## VIBRA y biblioteca

- [ ] Player, progreso, controles, favorito, cola y volumen responden a acciones directas del usuario.
- [ ] La tab bar muestra exactamente Reproductor, Biblioteca, Playlists, Moods y Karaoke; no tiene scroll horizontal.
- [ ] Cola, Karaoke y Favoritos no muestran bloques de contenido duplicados.
- [ ] Fuentes visibles: Local, Audius, Jamendo, SoundCloud, Abrir Spotify y Abrir YouTube Music.
- [ ] Spotify/YouTube Music muestran “Se abre en la app oficial; no se reproduce dentro de HBG”.
- [ ] Los archivos añadidos desde VIBRA aparecen en Auto DJ; comprobar biblioteca vacía en una instalación limpia.
- [ ] EQ Pro: diez bandas 31 Hz–16 kHz, presets y persistencia de ajustes.

## Auto DJ y manos libres

- [ ] Deck A cian, Deck B magenta, crossfader equal-power, BPM, Play, Cue y Sync.
- [ ] Modo Radio encadena pistas con crossfade y no pausa por navegar o cambiar de módulo.
- [ ] Una sola pista y cola vacía: validar el comportamiento de repetición de Radio.
- [ ] Fiesta PRO mantiene la mezcla y no altera los archivos originales.
- [ ] Controles 🎙️ Escucha y ⏹️ Stop están visibles; probar permiso denegado y revocación del micrófono.
- [ ] Push-to-talk: mantener más de 3 segundos, hablar, soltar y verificar transcripción/acción.
- [ ] Navegar fuera de Auto DJ mientras suena una pista; confirmar continuidad y que solo una sesión controla el audio.

## T7 — QR Restaurant

- T7 permanece congelada como especificación y fuera del alcance de esta reconstrucción.
- No se ejecutan pruebas de UI, navegación, escaneo ni persistencia QR hasta autorización expresa del OWNER.

## INSTINTO, HBG CORE y voz

- [ ] INSTINTO: Inicio, Notas, Creativo, Inteligencia, Ideas, Proyectos, Exportar y Universo HBG; código expone Creativo (validación runtime/física pendiente).
- [ ] HBG CORE: abrir/cerrar, enviar texto, escuchar, detener respuesta y conservar navegación.
- [ ] PTT de HBG CORE (>3 s), fallback STT y ducking TTS sin pausa de música.
- [ ] Perfil/ADN: identidad Lobo Nocturno, Nivel 12, XP inicial 0/2,000; barra por nivel, progreso incremental, logros y preferencia de avatar local.

## Evidencia por SHA — 2027-01-02

- **SHA de código probado:** `4c56c1e70f315bbac3675db132b1631768e60cd3`
- **CI:** [x] verde · [run #53244472580](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/53244472580) — 662 pruebas aprobadas, 0 fallidas; typecheck, build producción y PWA aprobados.
- **Android APK debug:** [ ] diferido deliberadamente. El workflow ya no se dispara automáticamente por push a `hbg/ui-rebuild-real`; no empaquetar hasta aceptación visual OWNER. El artefacto de `f13c6932` es histórico y no valida este SHA.
- **Vercel Preview:** [x] READY para el código SHA `4c56c1e7` · [abrir Preview](https://hbg-universe-g7yk0j7cg-humbertogomez310-2898.vercel.app). Acceso protegido por Vercel; no se creó enlace público temporal. No se declaran capturas automatizadas ni QA visual runtime.
- **Prueba física:** **pendiente OWNER** en Samsung Galaxy A05s.
- **Capturas reales Home, VIBRA, AUTO DJ, INSTINTO, Perfil, ADN y HBG CORE:** **pendientes OWNER**.
- **Advertencia no bloqueante de build:** chunk opcional `aiLocalEngine` 6.143,18 kB (2.173,56 kB gzip), importación dinámica y fuera del precache inicial PWA; revisar optimización en fase posterior.

## Auditoría estática de usabilidad incorporada

- Controles primarios y campos de texto móviles con altura mínima de 44px; áreas de texto con mínimo 88px.
- Android: iconos claros en las barras de estado y navegación sobre fondo oscuro; WebView conserva gestión de insets.
- HBG CORE y OwnerGate: foco de teclado contenido, Escape, y cierre del overlay por pointer/tap externo.
- Menús Home/Shell y popover PWA: cierre por toque externo/Escape; menú Home con navegación por flechas.
- Estos checks automatizados no sustituyen capturas visuales, prueba táctil ni validación física.

## Aprobaciones visuales pendientes

- INSTINTO y HBG CORE: referencias visuales aprobadas por OWNER.
- VIBRA y AUTO DJ: las imágenes actuales del Home (ecualizador y audífonos) corresponden a referencias rechazadas; no se consideran dirección visual aprobada. No sustituirlas por otra propuesta definitiva sin decisión del OWNER.
