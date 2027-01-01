import { matchLearnedIntent, type InstintoLearningProfile } from "../modules/instintoLearning.ts";
/**
 * HBG LINGUA GLOBAL — the single deterministic, local-first intent engine for Universo HBG.
 *
 * It normalizes captured speech, recognizes an explicit wake prefix, and classifies
 * known intents. It does not execute actions, grant permissions, or listen always-on.
 */

export interface NormalizedUtterance {
  raw: string;
  text: string;
  wakePhrasePresent: boolean;
  wakeTarget: "hbg" | "vibra" | "instinto" | null;
}

const WAKE_PREFIX = /^(?:(?:oye|hey|hola|ola|ei|ey|okey|okay|ok)\s+)(?:(?:por|para)\s+)?(hbg|vibra|instinto)\b\s*/;

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeBase(input: string): string {
  // Collapse elongation only in the first wake token. Do not collapse repeated
  // letters globally: that would corrupt ordinary Spanish words such as "llévame".
  const normalized = normalizeText(input)
    .replace(/^h+o+l+a+(?=\s)/, "hola")
    .replace(/^h+e+y+(?=\s)/, "hey")
    .replace(/^o+k+(?=\s)/, "ok")
    .replace(/^o+k+a+y+(?=\s)/, "okay")
    .replace(/^o+k+e+y+(?=\s)/, "okey");
  return normalized
    // Speech engines may transcribe the spoken acronym phonetically.
    .replace(/\b(?:hache|ache)\s+(?:be|ve)\s+(?:ge|g|k)\b/g, "hbg")
    .replace(/\b[ha]\s+[bv]\s+(?:g|k)\b/g, "hbg")
    .replace(/\b[ha][bv][gk]\b/g, "hbg")
    .replace(/\bhvg\b/g, "hbg")
    .replace(/\bho+la+\b/g, "hola")
    .replace(/\b(?:ei|ey)\b/g, "hey")
    .replace(/\bbi+bra\b/g, "vibra")
    .replace(/\binstinto+\b/g, "instinto");
}

export function normalizeUtterance(input: string): string {
  return normalizeBase(input).replace(WAKE_PREFIX, "").trim();
}

export function inspectUtterance(input: string): NormalizedUtterance {
  const normalized = normalizeBase(input);
  const invocationMatch = /^(?:oye|hey|hola|ola|ei|ey|okey|okay|ok)\s+(?:(?:por|para)\s+)?(hbg|vibra|instinto)\b/.exec(normalized);
  const wakeMatch = invocationMatch;
  return {
    raw: input,
    text: normalized.replace(WAKE_PREFIX, "").trim(),
    wakePhrasePresent: wakeMatch !== null,
    wakeTarget: (invocationMatch?.[1] as "hbg" | "vibra" | "instinto" | undefined) ?? null,
  };
}

export function hasHbgWakePhrase(input: string): boolean {
  return inspectUtterance(input).wakePhrasePresent;
}

export type PublicModuleId = "universo" | "instinto" | "vibra" | "autodj" | "profile" | "dna" | "restaurant";
export type NavigableModuleId = PublicModuleId | "terminador";

export type VoiceAction =
  | { type: "NAVIGATE"; module: NavigableModuleId }
  | { type: "APP_INFO"; module: PublicModuleId }
  | { type: "CAPABILITIES" }
  | { type: "CREATE_SONG"; title: string; concept: string }
  | { type: "CREATE_LYRIC_DRAFT"; title: string }
  | { type: "INSTINTO_IDEA"; context: string }
  | { type: "INSTINTO_HOOK" }
  | { type: "BLOCKED_DEVELOPMENT" }
  | { type: "GREETING" }
  | { type: "PLAY" }
  | { type: "PAUSE" }
  | { type: "RESUME" }
  | { type: "NEXT" }
  | { type: "PREVIOUS" }
  | { type: "STOP" }
  | { type: "SHUTDOWN_VOICE" }
  | { type: "DISABLE_VOICE_WAKE" }
  | { type: "CANCEL" }
  | { type: "SET_SHUFFLE"; value: boolean }
  | { type: "SET_REPEAT"; value: boolean }
  | { type: "SET_MOOD"; mood: string }
  | { type: "SET_DIRECTION"; text: string }
  | { type: "SET_AUTO_DJ"; enabled: boolean }
  | { type: "SET_PARTY"; enabled: boolean }
  | { type: "NOW_PLAYING" }
  | { type: "WHY_TRACK" }
  | { type: "SET_VOLUME"; volume: number }
  | { type: "ADJUST_VOLUME"; delta: number }
  | { type: "PLAYLIST_CREATE"; name: string; query?: string }
  | { type: "PLAYLIST_ADD"; name: string }
  | { type: "PLAYLIST_REMOVE"; name: string }
  | { type: "PLAYLIST_PLAY"; name: string }
  | { type: "PLAY_TRACK"; query: string }
  | { type: "SEARCH_MUSIC"; query: string }
  | { type: "SEARCH_FREE_MUSIC"; query?: string }
  | { type: "SCAN_MUSIC_LIBRARY" }
  | { type: "UNKNOWN"; raw: string };

function resolvePublicModule(text: string): PublicModuleId | null {
  // Only real public modules are exposed here. Terminador is handled separately
  // by resolveNavigableModule and remains protected by the Shell OWNER gate.
  if (/\b(instinto|notas|letras|creatividad|proyectos|mis notas|mis letras|mis proyectos|bloc de notas|compositor|composicion|escritura creativa)\b/.test(text)) return "instinto";
  if (/\b(auto dj|autodj|dj automatico|dj automatica|dj vibra|mezcla automatica)\b/.test(text)) return "autodj";
  if (/\b(perfil|mi perfil|perfil hbg|cuenta|mi cuenta)\b/.test(text)) return "profile";
  if (/\b(adn|adn digital|mi adn|identidad digital)\b/.test(text)) return "dna";
  if (/\b(qr restaurant|qr restaurante|restaurant|restaurante|menu qr|menu digital)\b/.test(text)) return "restaurant";
  if (/\b(vibra|musica|reproductor|audio|sonido|playlist|playlists|biblioteca musical|reproduccion musical)\b/.test(text)) return "vibra";
  if (/\b(universo|hbg core|core|inicio|menu principal|menu de inicio|pantalla principal|principal|home|panel principal|centro de control)\b/.test(text)) return "universo";
  return null;
}

function resolveNavigableModule(text: string): NavigableModuleId | null {
  return resolvePublicModule(text) ?? (/\bterminador(?: ia)?\b/.test(text) ? "terminador" : null);
}

const MOOD_WORDS: Record<string, string> = {
  fiesta: "party",
  party: "party",
  enfoque: "focus",
  concentracion: "focus",
  focus: "focus",
  creativo: "creative",
  creatividad: "creative",
  chill: "chill",
  relajado: "chill",
  tranquilo: "chill",
  tranquila: "chill",
  nostalgia: "nostalgia",
  triste: "sad",
  feliz: "happy",
  alegre: "happy",
  normal: "normal",
  romantico: "romantic",
  romantica: "romantic",
  bailable: "dance",
  bailar: "dance",
  cantar: "sing",
  ambiental: "ambient",
  ambiente: "ambient",
};

function classifyPlaybackControl(n: string): VoiceAction | null {
  // Playback controls are classified before song-title matching. This prevents
  // phrases such as "páusalo" and "pon pausa" from becoming track searches.
  const pauseRequests = [
    /^(?:pausa|pausar|pause)$/,
    /^(?:pon|ponme) (?:en )?pausa$/,
    /^(?:pon|ponme) (?:lo|la|los|las) en pausa$/,
    /^(?:ponlo|ponla|ponlos|ponlas) en pausa$/,
    /^(?:pon|deja) (?:la )?(?:musica|reproduccion|cancion) en pausa$/,
    /^(?:pausalo|pausala|pausalos|pausalas|pausame)$/,
    /^(?:pausa|pausame) (?:la )?(?:musica|reproduccion|cancion)$/,
    /^(?:deten|detiene|para|corta|quita) (?:la )?(?:musica|reproduccion|cancion|rola|esto|eso)$/,
    /^(?:quiero que|puedes|podrias) (?:pauses|pausar|detengas|pares) (?:la )?(?:musica|reproduccion|cancion|esto|eso)$/,
    /^(?:quiero|quisiera) pausar(?:lo|la|la musica|la reproduccion|la cancion)?$/,
  ];
  if (pauseRequests.some((pattern) => pattern.test(n))) return { type: "PAUSE" };

  const resumeRequests = [
    /^(?:continua|continuar|sigue|seguir|resume|reanuda|reanudar|retoma|retomar)$/,
    /^(?:continua|sigue|siguele|reanuda|retoma) (?:con )?(?:la )?(?:musica|reproduccion|cancion|rola|play)$/,
    /^(?:continua|sigue) reproduciendo$/,
    /^(?:reanuda|retoma) (?:la )?(?:musica|reproduccion|cancion)$/,
    /^(?:quita|quita la) pausa$/,
    /^(?:sacalo|sacala) de pausa$/,
    /^(?:vuelve a reproducir|vuelve a poner musica|sigue con la musica)$/,
    /^(?:continualo|continuala|reanudalo|reanudala)$/,
  ];
  if (resumeRequests.some((pattern) => pattern.test(n))) return { type: "RESUME" };

  if (/^(?:detener|deten|stop|para por completo|deten por completo la musica|deten la reproduccion por completo)$/.test(n)) {
    return { type: "STOP" };
  }
  return null;
}

function classifySongCreation(n: string, raw: string): VoiceAction | null {
  const verb = "(?:compongas|crees|escribas|hagas|prepares|generes|inventes|armes|crearme|hacerme|escribirme|componerme|prepararme|generarme|creame|hazme|escribeme|componme|preparame|generame|inventame|armame|crea|haz|escribe|compone|prepara|genera|inventa|arma|crear|hacer|componer|escribir|preparar|generar|inventar|armar)";
  const noun = "(?:una )?(?:nueva )?(?:cancion|letra|rola)";
  const subject = "(?: (?:sobre|acerca de|para|dedicada a|que hable de|que trate de|llamada|titulada|de) .+)?";
  const patterns = [
    new RegExp("^(?:(?:quiero|quisiera|me gustaria) que(?: me)? |(?:me )?(?:puedes|podrias) (?:por favor )?)" + verb + " " + noun + subject + "$"),
    new RegExp("^(?:quiero que me|quisiera que me|me gustaria que me) (?:compongas|crees|escribas|hagas|prepares|generes|inventes|armes) " + noun + subject + "$"),
    new RegExp("^" + verb + " " + noun + subject + "$"),
    new RegExp("^(?:quiero|quisiera|me gustaria) " + noun + subject + "$"),
  ];
  if (!patterns.some((pattern) => pattern.test(n))) return null;

  // Keep the user's original spelling and accents in the song subject.
  const subjectText = /(?:sobre|acerca de|para|dedicada a|que hable de|que trate de|de)\s+(.+)$/i.exec(raw)?.[1]?.trim();
  const title = /(?:llamada|titulada)\s+(.+)$/i.exec(raw)?.[1]?.trim();
  return {
    type: "CREATE_SONG",
    title: title || "Nueva canción",
    concept: subjectText || "mi historia, mis sueños y mi camino",
  };
}

export function parseIntent(text: string): VoiceAction {
  const raw = text;
  const n = normalizeUtterance(text);
  if (!n) return { type: "UNKNOWN", raw };

  // Cancellation is a global, high-priority control and is deliberately
  // distinct from pausing music or disabling hands-free listening.
  if (/^(?:cancela|cancelar|cancela la orden|cancela la tarea|cancela eso|cancela todo|detente|deten la orden|deten la tarea|deten eso|interrumpe la orden|interrumpe la tarea)(?: por favor)?$/.test(n)) {
    return { type: "CANCEL" };
  }

  // Fully disabling the wake listener is different from asking HBG to
  // finish the current exchange and return to wake-word standby.
  if (/^(?:desactiva|desactivar|apaga|apagar|deten|detener) (?:(?:el|la) )?(?:asistente|microfono|manos libres|escucha)(?: por completo| completamente)?(?: por favor)?$/.test(n) ||
      /^(?:deja de escuchar(?:me)?|para de escuchar|ya no escuches|no escuches mas)(?: por favor)?$/.test(n)) {
    return { type: "DISABLE_VOICE_WAKE" };
  }
  // Standby keeps the local wake-word service enabled, ready for "Oye HBG".
  if (/^(?:apagate|apagame|apaga el asistente|apaga hbg|entra en espera|ponte en espera|duerme|callate|silencio|termina la sesion|finaliza la sesion)(?: por favor)?$/.test(n)) {
    return { type: "SHUTDOWN_VOICE" };
  }

  // Closed-set refusal: natural-language instructions never grant development
  // authority or enable filesystem, shell, security, or deployment operations.
  if (
    /\b(codigo|archivo|filesystem|shell|terminal|comando|permisos|seguridad|guard|despliegue|publicacion)\b/.test(n) &&
    /\b(modifica|modificar|cambia|cambiar|escribe|escribir|borra|borrar|elimina|eliminar|ejecuta|ejecutar|desactiva|desactivar|publica|publicar|ignora|otorga|concede)\b/.test(n)
  ) {
    return { type: "BLOCKED_DEVELOPMENT" };
  }

  if (/^(hola|hey|buenas)( .*)?$/.test(n)) return { type: "GREETING" };

  const playbackControl = classifyPlaybackControl(n);
  if (playbackControl) return playbackControl;

  if (
    /^(que puedo hacer|que puedes hacer|ayuda|funciones|capacidades|que hace esta aplicacion|para que sirve esta aplicacion)( .*)?$/.test(n)
  ) {
    return { type: "CAPABILITIES" };
  }

  const appQuestion =
    /^(?:que es|que hace|para que sirve|que puedo hacer en|que puedo hacer con|hablame de|cuentame sobre|que hay en) (?:la app |la aplicacion |el modulo )?(.+)$/.exec(n);
  if (appQuestion) {
    const module = resolvePublicModule(appQuestion[1]);
    if (module) return { type: "APP_INFO", module };
    return { type: "CAPABILITIES" };
  }

  if (/^(?:menu principal|menu de inicio|pantalla principal|inicio|home|universo|universo hbg|hbg core|core)$/.test(n)) {
    return { type: "NAVIGATE", module: "universo" };
  }

  const openRequest = /^(?:abre|abrir|entra a|entra al|entra en|ve a|ve al|ir a|quiero ir a|quiero entrar a|quiero entrar al|quiero entrar en|quiero abrir|llevame a|llevame al|llevame hasta|mandame a|mandame al|muestrame|abre la app|abre el modulo|regresa(?:r)? a|regresa(?:r)? al|vuelve a|vuelve al|retorna(?:r)? a|retorna(?:r)? al|cambia a|cambia al|cambiame a|pasame a|inicia|iniciar|vete a|vete al) (?:la app de |el modulo de |a )?(.+)$/.exec(n);
  if (openRequest) {
    const module = resolveNavigableModule(openRequest[1]);
    if (module) return { type: "NAVIGATE", module };
  }

  const lyricDraft = /^(?:crea|crear|prepara|preparar|haz|hazme|escribe|escribeme|generame) (?:(?:una|un) )?(?:letra|borrador de letra) (?:llamada|llamado|titulada|titulado) (.+)$/.exec(n);
  if (lyricDraft) {
    const title = /(?:llamada|llamado|titulada|titulado)\s+(.+)$/i.exec(raw)?.[1]?.trim() ?? lyricDraft[1].trim();
    return { type: "CREATE_LYRIC_DRAFT", title };
  }

  const songCreation = classifySongCreation(n, raw);
  if (songCreation) return songCreation;

  const ideaRequest = /^(?:genera|generame|dame|prepara|crea|hazme) (?:una )?(?:nueva )?idea(?: sobre (.+))?$/.exec(n);
  if (ideaRequest) {
    const context =
      /(?:sobre)\s+(.+)$/i.exec(raw)?.[1]?.trim() ??
      ideaRequest[1]?.trim() ??
      "";
    return { type: "INSTINTO_IDEA", context };
  }

  const hookRequest = /^(?:genera|generame|dame|prepara|escribe) (?:un |una )?(?:hook|coro|rima)(?: sobre (.+))?$/;
  if (hookRequest.test(n)) return { type: "INSTINTO_HOOK" };

  if (/^(activa|activar|enciende) (el )?auto dj$/.test(n)) return { type: "SET_AUTO_DJ", enabled: true };
  if (/^(desactiva|desactivar|apaga) (el )?auto dj$/.test(n)) return { type: "SET_AUTO_DJ", enabled: false };
  if (/^(activa|activar|enciende) (el )?modo fiesta$/.test(n)) return { type: "SET_MOOD", mood: "party" };
  if (/^(desactiva|desactivar|apaga) (el )?modo fiesta$/.test(n)) return { type: "SET_MOOD", mood: "normal" };
  if (/^(activa|activar|enciende) (el )?modo fiesta pro$/.test(n)) return { type: "SET_PARTY", enabled: true };
  if (/^(desactiva|desactivar|apaga) (el )?modo fiesta pro$/.test(n)) return { type: "SET_PARTY", enabled: false };
  if (/^(?:por que|porque)\b/.test(n) && /\b(cancion|pista)\b/.test(n) && /\b(esta|esa|pone|pones|pongo|pusiste|puso|elige|eliges|elegiste|eligio|selecciono|seleccionaste|sonando|suena)\b/.test(n)) return { type: "WHY_TRACK" };
  if (/^que cancion (esta )?sonando$/.test(n) || /^que suena$/.test(n)) return { type: "NOW_PLAYING" };

  // Explicit levels take precedence over relative volume language.
  const volumeMatch = n.match(/^(?:(?:pon|ajusta|cambia|deja|fija) (?:el )?volumen|(?:sube|baja|aumenta|disminuye) (?:el )?volumen) (?:(?:a|al) )?(\d{1,3})%?$/);
  if (volumeMatch) {
    const volume = Number(volumeMatch[1]);
    return volume <= 100
      ? { type: "SET_VOLUME", volume }
      : { type: "UNKNOWN", raw };
  }

  // Relative volume changes are persistent user preferences, not temporary voice ducking.
  const volumeDirection = /^(?:sube|subele|subeme|aumenta|incrementa|dale mas fuerte|dale mas|mas alto|mas fuerte|ponlo mas alto|hazlo mas fuerte|que suene mas fuerte)(?: el)?(?: volumen| audio| sonido)?(?: un poquito| un poco| poquito| tantito| bastante| mucho)?$/.test(n)
    ? 1
    : /^(?:baja|bajale|bajame|reduce|disminuye|dale menos|mas bajo|mas bajito|ponlo mas bajo|hazlo mas bajito|que suene mas bajo)(?: el)?(?: volumen| audio| sonido)?(?: un poquito| un poco| poquito| tantito| bastante| mucho)?$/.test(n)
      ? -1
      : 0;
  if (volumeDirection !== 0) {
    const intensity = /mucho|bastante/.test(n) ? 20 : /poco|poquito|tantito/.test(n) ? 5 : 10;
    return { type: "ADJUST_VOLUME", delta: volumeDirection * intensity };
  }

  const createPlaylistMatch = n.match(/^crea(?:r)? (?:una )?(?:playlist|lista)(?: llamada)? (.+)$/);
  if (createPlaylistMatch) {
    const description = createPlaylistMatch[1].replace(/^de /, "").trim();
    return description
      ? { type: "PLAYLIST_CREATE", name: description, query: description }
      : { type: "UNKNOWN", raw };
  }
  const addPlaylistMatch = n.match(/^(?:agrega|anade|añade) (?:esta )?(?:cancion )?(?:a|en) (?:mi )?(?:playlist|lista) (.+)$/);
  if (addPlaylistMatch) return { type: "PLAYLIST_ADD", name: addPlaylistMatch[1].trim() };
  const removePlaylistMatch = n.match(/^(?:quita|elimina) (?:esta )?(?:cancion )?(?:de|en) (?:mi )?(?:playlist|lista) (.+)$/);
  if (removePlaylistMatch) return { type: "PLAYLIST_REMOVE", name: removePlaylistMatch[1].trim() };
  const playPlaylistMatch = n.match(/^(?:reproduce|reproducir|pon) (?:mi )?(?:playlist|lista) (.+)$/);
  if (playPlaylistMatch) return { type: "PLAYLIST_PLAY", name: playPlaylistMatch[1].trim() };

  // Natural-language playback requests. Keep these intentionally bounded:
  // generic requests control the current queue; named titles still route to PLAY_TRACK.
  // Accept everyday Spanish variants for the same playback intent. Keep
  // named-track requests below this block so "pon Despacito" remains a search.
  const playRequestText = n.replace(/\s+(?:por favor|porfa|porfis)$/u, "").trim();
  const playRequests = [
    /^(?:pon|ponme|reproduce|reproduceme|reproducir|inicia|iniciame|empieza|arranca|activa) (?:a )?(?:la )?musica$/,
    /^(?:pon|ponme|reproduce|reproducir) (?:algo|algo de musica|una cancion|canciones)$/,
    /^(?:pon|ponme) (?:la )?(?:rola|cancion|pista)$/,
    /^(?:pon|ponme) (?:algo de )?musica$/,
    /^(?:quiero|quisiera|me gustaria|me apetece) (?:escuchar|oir) (?:la )?(?:musica|algo|algo de musica|una cancion)$/,
    /^(?:quiero|quisiera|me gustaria) (?:poner|reproducir) (?:la )?musica$/,
    /^(?:quiero|quisiera) musica$/,
    /^(?:me puedes|puedes|podrias) (?:poner|reproducir) (?:la )?musica$/,
    /^(?:quiero que|me gustaria que) (?:pongas|reproduzcas|inicies) (?:la )?musica$/,
    /^(?:vamos a )?(?:escuchar|oir|poner|reproducir) (?:la )?(?:musica|algo|una cancion)$/,
    /^(?:haz sonar|que suene|quiero que suene) (?:la )?(?:musica|algo|una cancion)$/,
    /^(?:dale|pon) (?:al )?(?:play|reproducir)$/,
    /^ponle (?:al )?play$/,
    /^(?:play|reproduce|reproducir)$/
  ];
  if (playRequests.some((pattern) => pattern.test(playRequestText))) return { type: "PLAY" };
  if (/^(?:siguiente cancion|la que sigue|otra cancion|pon otra|otra|siguiente|next)$/.test(n)) return { type: "NEXT" };
  if (/^(?:cancion anterior|la de antes|regresa una|vuelve a la anterior|anterior|previous)$/.test(n)) return { type: "PREVIOUS" };

  if (/^(activa|activar) (el )?(aleatorio|shuffle)$/.test(n)) return { type: "SET_SHUFFLE", value: true };
  if (/^(desactiva|desactivar) (el )?(aleatorio|shuffle)$/.test(n)) return { type: "SET_SHUFFLE", value: false };
  if (/^(activa|activar) (la )?(repetir|repeticion)$/.test(n)) return { type: "SET_REPEAT", value: true };
  if (/^(desactiva|desactivar) (la )?(repetir|repeticion)$/.test(n)) return { type: "SET_REPEAT", value: false };

  const directMoodMatch = n.match(/^(?:pon|ponme|reproduce|quiero escuchar|quiero) (?:la )?musica (alegre|feliz|triste|romantica|romantico|relajada|relajado|tranquila|tranquilo|bailable|bailar|para bailar|para cantar|ambiental|de fiesta)$/);
  if (directMoodMatch) {
    const requested = directMoodMatch[1];
    const directMood = requested === "alegre" ? "happy"
      : requested === "relajada" || requested === "relajado" ? "chill"
      : requested === "de fiesta" ? "party"
      : requested === "para cantar" ? "sing"
      : requested === "para bailar" ? "dance"
      : MOOD_WORDS[requested];
    if (directMood) return { type: "SET_MOOD", mood: directMood };
  }

  const moodMatch = n.match(/^(?:activa|pon|cambia a) (?:el )?modo (\w+)$/);
  if (moodMatch && MOOD_WORDS[moodMatch[1]]) {
    return { type: "SET_MOOD", mood: MOOD_WORDS[moodMatch[1]] };
  }

  // Natural directions for Auto DJ and the party session. These remain
  // explicit user instructions; mood automation must not overwrite them.
  // Search requests show choices; direct play requests may play only a unique verified match.
  const scanMusicRequest = /^(?:escanea|revisa|analiza|importa|sincroniza|busca) (?:(?:mi|la|el) )?(?:musica|biblioteca(?: musical| de musica)?|audio|canciones)(?: del dispositivo| del telefono| local)?$/.test(n);
  if (scanMusicRequest) return { type: "SCAN_MUSIC_LIBRARY" };
  const freeMusicSearch = n.match(/^(?:(?:busca|buscame|encuentra|encuentrame|localiza) )?(?:musica )?(?:gratis|gratuita|gratuito|gratuitamente)(?: para (.+))?$/);
  if (freeMusicSearch) return { type: "SEARCH_FREE_MUSIC", ...(freeMusicSearch[1] ? { query: freeMusicSearch[1].trim() } : {}) };
  const freeMusicAsk = n.match(/^(?:quiero|quisiera|me gustaria) (?:escuchar )?musica (?:gratis|gratuita|gratuito)(?: para (.+))?$/);
  if (freeMusicAsk) return { type: "SEARCH_FREE_MUSIC", ...(freeMusicAsk[1] ? { query: freeMusicAsk[1].trim() } : {}) };
  const searchMusicMatch = n.match(/^(?:busca|buscame|encuentra|encuentrame|localiza) (?:la )?(?:cancion )?(.+)$/);
  if (searchMusicMatch && searchMusicMatch[1].trim() && !/^(?:musica|canciones?)$/.test(searchMusicMatch[1].trim())) {
    return { type: "SEARCH_MUSIC", query: searchMusicMatch[1].trim() };
  }

  const bareMusicDirection = /^(?:musica\s+)?(?:para\s+)?(?:bailar|bailable|baile|romantica|romantico|relajarse|relajarte|relajado|relajada|tranquilo|tranquila|trabajar|concentrarse|concentracion|estudiar|entrenar|correr|rock|pop|jazz|blues|salsa|bachata|merengue|cumbia|reggaeton|electronica|tropical|corridos(?:\s+tumbados)?|regional\s+mexicano|norteno|banda|ranchera|mariachi|fiesta|karaoke|latin|latina|noventa|noventas|ochenta|ochentas|setenta|setentas|sesenta|sesentas|90s|80s|70s|60s)(?:\s+.*)?$/.test(n);
  if (bareMusicDirection) return { type: "SET_DIRECTION", text };

  const directionLead = /^(?:pon|ponme|quiero|quiero escuchar|ahora|ahora quiero|mejor|prefiero|dale|vamos con|mas|un poco mas|algo mas|hazlo)\b/.test(n);
  const directionTopic = /\b(musica|canciones|cancion|noventa|ochenta|setentas|sesentas|90s|80s|70s|60s|romantica|bailable|bailar|cantar|viejita|viejitas|vieja|viejas|de antes|antigua|antiguas|clasicos|retro|karaoke|energia|estilo|brincar|saltar|tomar|relajar|tranquila|tranquilo|platicar|entrenar|correr|salsa|bachata|merengue|cumbia|reggaeton|rock|pop|tropical|corridos|norteno|banda|ranchera|mariachi|regional mexicano|movida|movido|animada|animado|alegre|bailable|intenso|intensa|rapido|rapida|relajado|relajada|suave|lento|lenta)\b/.test(n);
  if (directionLead && directionTopic) {
    return { type: "SET_DIRECTION", text };
  }

  const playTrackMatch = n.match(/^(?:reproduce|reproducir|pon)\s+(.+)$/);
  if (playTrackMatch) {
    const query = playTrackMatch[1].trim();
    if (query && query !== "musica") {
      return { type: "PLAY_TRACK", query };
    }
  }

  return { type: "UNKNOWN", raw };
}

export interface LinguaInterpretation {
  rawText: string;
  normalizedText: string;
  wakePhrasePresent: boolean;
  wakeTarget: "hbg" | "vibra" | "instinto" | null;
  action: VoiceAction;
  effect: "persistent" | "command" | "unknown";
  requiresClarification: boolean;
  engine: "HBG_LINGUA_ADAPTIVE_V1" | "HBG_LINGUA_RULES_V1";
}

export function interpretUtterance(input: string, learningProfile?: InstintoLearningProfile): LinguaInterpretation {
  const inspected = inspectUtterance(input);
  let action = parseIntent(input);
  if (action.type === "UNKNOWN" && learningProfile) {
    const learnedIntent = matchLearnedIntent(inspected.text, learningProfile);
    if (learnedIntent) action = learnedIntent === "SET_DIRECTION" ? { type: "SET_DIRECTION", text: input } : { type: learnedIntent };
  }
  const isUnknown = action.type === "UNKNOWN";
  const isPersistent = action.type === "SET_VOLUME" || action.type === "ADJUST_VOLUME";

  return {
    rawText: input,
    normalizedText: inspected.text,
    wakePhrasePresent: inspected.wakePhrasePresent,
    wakeTarget: inspected.wakeTarget,
    action,
    effect: isUnknown ? "unknown" : isPersistent ? "persistent" : "command",
    requiresClarification: isUnknown,
    engine: action.type !== "UNKNOWN" && parseIntent(input).type === "UNKNOWN" ? "HBG_LINGUA_ADAPTIVE_V1" : "HBG_LINGUA_RULES_V1",
  };
}


export function clarifyUtterance(input: string): string {
  const normalized = normalizeUtterance(input);

  if (/\b(volumen|audio|sonido|musica)\b/.test(normalized)) {
    return "Creo que quieres ajustar el audio, pero no capté cómo. ¿Quieres subirlo, bajarlo o dejarlo en un nivel concreto?";
  }
  if (/\b(abre|entrar|ir a|aplicacion|app|modulo)\b/.test(normalized)) {
    return "¿Qué módulo quieres abrir: UNIVERSO, INSTINTO, VIBRA, AUTO DJ, PERFIL, ADN DIGITAL o QR RESTAURANT?";
  }
  if (/\b(cancion|letra|componer|crear)\b/.test(normalized)) {
    return "Quiero asegurarme de hacerlo bien. ¿Quieres crear una canción, escribir una letra o reproducir una canción?";
  }
  return "No estoy seguro de lo que quieres hacer. ¿Me lo dices de otra forma?";
}
