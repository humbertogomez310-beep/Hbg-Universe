# T10 — Checklist de QA de Universo HBG

**Estado:** lista de ejecución para el HEAD que se someta a CI. Las casillas de runtime requieren prueba física y evidencia del OWNER; no se marcan por inspección estática.

## Navegación y layout

- [ ] Home abre cada módulo desde sus tarjetas o Sidebar; Volver y Android Back no dejan pantallas superpuestas.
- [ ] Solo el módulo activo permanece montado; VIBRA se desmonta visualmente y el audio global continúa.
- [ ] Home, módulos y navegación tienen scroll vertical útil en móvil y escritorio.
- [ ] Perfil abre como módulo; ADN Digital abre desde Home y Perfil.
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

## QR Restaurant (T7)

- [ ] Tabs Carta, Mesas, Pedidos y Cocina legibles y sin cortes en móvil.
- [ ] No aparece kicker duplicado “UNIVERSO HBG · T7”.
- [ ] Cambiar tabs y navegar fuera/volver; QR Restaurant no se conserva encimado ni queda montado.
- [ ] La interfaz mantiene visible que los pedidos se guardan en el dispositivo local.

## INSTINTO, HBG CORE y voz

- [ ] INSTINTO: Inicio, Notas, Creativo, Inteligencia, Ideas, Proyectos, Exportar y Universo HBG.
- [ ] HBG CORE: abrir/cerrar, enviar texto, escuchar, detener respuesta y conservar navegación.
- [ ] PTT de HBG CORE (>3 s), fallback STT y ducking TTS sin pausa de música.
- [ ] Perfil/ADN: identidad Lobo Nocturno, Nivel 12, XP inicial 1,250/2,000, logros y preferencia de avatar local.

## Evidencia por SHA

- CI: [x] verde · [run #52887440185](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52887440185)
- APK debug: [x] generado desde el mismo commit · [run #52887442204](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52887442204)
- Artefacto: `Universo-HBG-debug.apk` · SHA-256 `56401bf609482b2f9cbaccfcd804042db38cfc1ebac70d4ff7da006766ab6b4f`
- SHA de aplicación probado: `f712aee1a1c441c9f90f2b41d92c5e3ebad12749`
- Dispositivo/versión Android y fecha: **pendiente OWNER**
- Capturas reales Home, VIBRA, Auto DJ, QR, INSTINTO, Perfil, ADN y HBG CORE: **pendientes OWNER**
