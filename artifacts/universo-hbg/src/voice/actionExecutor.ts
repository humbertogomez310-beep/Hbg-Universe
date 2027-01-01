import { hbgCore } from "../core/hbgCore.ts";
import type { VoiceAction } from "./intentParser";
import { clarifyUtterance } from "./lingua.ts";

const MOOD_LABELS: Record<string, string> = {
  party: "fiesta",
  focus: "enfoque",
  creative: "creativo",
  chill: "chill",
  nostalgia: "nostalgia",
  sad: "triste",
  happy: "feliz",
  romantic: "romántico",
  dance: "bailable",
  sing: "para cantar",
  ambient: "ambiental",
  normal: "normal",
};

const CORE_MOOD_KEYS: Record<string, string> = {
  party: "energia",
  focus: "enfocado",
  creative: "creativo",
  chill: "relajado",
  nostalgia: "nostalgico",
  sad: "triste",
  happy: "feliz",
  romantic: "romantico",
  dance: "energia",
  sing: "cantable",
  ambient: "relajado",
  normal: "neutral",
};

function normalizeTrackQuery(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\b(de|del|la|el|los|las|por|the|by)\b/g, " ")
    .replace(/\s+/g, " ");
}

function selectVerifiedTrack(
  results: unknown[],
  query: string,
): { id: string; title: string; artist?: string } | null {
  const candidates = results.filter(
    (value): value is { id: string; title: string; artist?: string } =>
      typeof value === "object" &&
      value !== null &&
      "id" in value &&
      typeof value.id === "string" &&
      value.id.trim().length > 0 &&
      "title" in value &&
      typeof value.title === "string" &&
      value.title.trim().length > 0 &&
      (!("artist" in value) || typeof value.artist === "string"),
  );
  const normalizedQuery = normalizeTrackQuery(query);
  const exactMatches = candidates.filter((track) => {
    const title = normalizeTrackQuery(track.title);
    const artist = normalizeTrackQuery(track.artist ?? "");
    return title === normalizedQuery ||
      (artist && normalizeTrackQuery(track.title + " " + track.artist) === normalizedQuery) ||
      (artist && normalizeTrackQuery(track.artist + " " + track.title) === normalizedQuery);
  });
  return exactMatches.length === 1 ? exactMatches[0] : null;
}

export async function executeVoiceAction(action: VoiceAction): Promise<string> {
  switch (action.type) {
    case "UNKNOWN":
      return clarifyUtterance(action.raw);

    case "GREETING":
      return "Hola. Estoy listo para ayudarte a navegar y controlar las funciones locales del Universo HBG.";

    case "CAPABILITIES": {
      const modules = (["universo", "instinto", "vibra", "autodj", "profile", "dna", "restaurant"] as const)
        .map((moduleId) => hbgCore.getModuleConfig(moduleId).label);
      const actions = hbgCore.getRegisteredActions();
      return `Módulos disponibles: ${modules.join(", ")}. Acciones conectadas: ${actions.length ? actions.join(", ") : "ninguna en este momento"}.`;
    }

    case "APP_INFO": {
      const module = hbgCore.getModuleConfig(action.module);
      return `${module.label}: ${module.description}.`;
    }

    case "NAVIGATE": {
      const result = await hbgCore.dispatchAction(
        "universe.navigate",
        { module: action.module },
        { timeoutMs: 3000 },
      );
      return result.success
        ? `Abriendo ${hbgCore.getModuleConfig(action.module).label}.`
        : result.error ?? "No se pudo abrir el módulo solicitado.";
    }

    case "CREATE_LYRIC_DRAFT": {
      hbgCore.setModule("instinto");
      const result = await hbgCore.dispatchAction(
        "instinto.createLyricDraft",
        { title: action.title },
        { timeoutMs: 30_000 },
      );
      if (!result.success) return result.error ?? "No se pudo crear el borrador de letra en INSTINTO.";
      const data = result.data as { title?: string } | undefined;
      return data?.title
        ? `Borrador de letra "${data.title}" creado y guardado en INSTINTO.`
        : "Borrador de letra creado y guardado en INSTINTO.";
    }

    case "CREATE_SONG": {
      hbgCore.setModule("instinto");
      const result = await hbgCore.dispatchAction(
        "instinto.createSong",
        { title: action.title, concept: action.concept },
        // INSTINTO lazy-loads and restores local data before registering actions.
        { timeoutMs: 30_000, executionTimeoutMs: 90_000 },
      );
      if (!result.success) return result.error ?? "No se pudo crear la canción en INSTINTO.";
      const data = result.data as { message?: string } | undefined;
      return data?.message ?? "La canción se creó en INSTINTO.";
    }

    case "INSTINTO_IDEA": {
      hbgCore.setModule("instinto");
      const result = await hbgCore.dispatchAction(
        "instinto.generateIdea",
        { context: action.context },
        { timeoutMs: 30_000 },
      );
      return result.success
        ? "Preparé una idea en el borrador de INSTINTO. Revísala y guárdala cuando esté lista."
        : result.error ?? "No se pudo generar la idea en INSTINTO.";
    }

    case "INSTINTO_HOOK": {
      hbgCore.setModule("instinto");
      const result = await hbgCore.dispatchAction(
        "instinto.generateHook",
        {},
        { timeoutMs: 30_000 },
      );
      return result.success
        ? "Preparé un hook en el borrador de INSTINTO. Puedes editarlo antes de guardarlo."
        : result.error ?? "No se pudo generar el hook en INSTINTO.";
    }

    case "BLOCKED_DEVELOPMENT":
      return "Esa operación requiere una sesión de desarrollo autorizada. El modo de uso no puede modificar código, permisos ni despliegues.";

    case "SHUTDOWN_VOICE":
      return "De acuerdo. Entro en espera. Cuando me necesites, di «Oye HBG» para volver a activarme.";

    case "DISABLE_VOICE_WAKE":
      return "Manos Libres quedó desactivado. Para volver a escuchar, activa el botón de Manos Libres cuando tengas el teléfono a mano.";

    case "CANCEL":
      return "No hay una orden activa que cancelar.";

    case "PLAY":
    case "RESUME": {
      // Do not trust a potentially stale React context flag after browser audio-focus changes.
      // VIBRA's play action is idempotent and resumes the current media position in place.
      const res = await hbgCore.dispatchAction("music.play");
      return res.success ? "Reproduciendo." : res.error ?? "No se pudo reanudar la reproducción.";
    }

    case "PAUSE":
    case "STOP": {
      // Always dispatch the explicit pause intent so VIBRA can suppress automatic recovery.
      const res = await hbgCore.dispatchAction("music.pause");
      return res.success ? "Pausado." : res.error ?? "No se pudo pausar.";
    }

    case "NEXT": {
      const res = await hbgCore.dispatchAction("music.next");
      return res.success ? "Siguiente canción." : res.error ?? "No hay una siguiente canción.";
    }

    case "PREVIOUS": {
      const res = await hbgCore.dispatchAction("music.previous");
      return res.success ? "Canción anterior." : res.error ?? "No hay una canción anterior.";
    }

    case "SET_SHUFFLE": {
      const res = await hbgCore.dispatchAction("music.shuffle", { enabled: action.value });
      return res.success
        ? `Modo aleatorio ${action.value ? "activado" : "desactivado"}.`
        : res.error ?? "No se pudo cambiar el modo aleatorio.";
    }

    case "SET_REPEAT": {
      const mode = action.value ? "all" : "off";
      const res = await hbgCore.dispatchAction("music.repeat", { mode });
      return res.success
        ? `Repetición ${action.value ? "activada para toda la cola" : "desactivada"}.`
        : res.error ?? "No se pudo cambiar la repetición.";
    }

    case "SET_MOOD": {
      const res = await hbgCore.dispatchAction("music.mood", { mode: action.mood });
      if (res.success) {
        const coreMood = CORE_MOOD_KEYS[action.mood];
        if (coreMood) hbgCore.remember("core.mood", coreMood);
        const label = MOOD_LABELS[action.mood] ?? action.mood;
        const count = (res.data as { trackCount?: number } | undefined)?.trackCount ?? 0;
        return count > 0
          ? `Modo ${label} activado. Reproduciendo una selección de ${count} canciones de tu biblioteca local.`
          : `Modo ${label} activado.`;
      }
      return res.error ?? "No se pudo cambiar el modo de ánimo.";
    }

    case "SET_DIRECTION": {
      const res = await hbgCore.dispatchAction("music.direct", { text: action.text });
      if (!res.success) {
        const message = res.error ?? "No se pudo actualizar el objetivo musical.";
        return /No encontré música local ni resultados disponibles/i.test(message)
          ? message + " En VIBRA tienes enlaces oficiales a Spotify y YouTube Music, o puedes probar otro estilo."
          : message;
      }
      const data = res.data as { goal?: string; trackCount?: number; source?: string } | undefined;
      return data?.trackCount
        ? `Preparé y estoy reproduciendo una selección de ${data.trackCount} canciones para ${data.goal ?? action.text}${data.source === "free-catalog" ? " desde los catálogos gratuitos" : " de tu biblioteca local"}.`
        : `Objetivo musical actualizado: ${data?.goal ?? action.text}.`;
    }

    case "SET_AUTO_DJ": {
      const res = await hbgCore.dispatchAction("music.autoDj", { enabled: action.enabled });
      return res.success
        ? `Auto DJ ${action.enabled ? "activado" : "desactivado"}.`
        : res.error ?? "No se pudo cambiar Auto DJ.";
    }

    case "SET_PARTY": {
      const res = await hbgCore.dispatchAction("music.party", { enabled: action.enabled });
      return res.success
        ? `Modo Fiesta PRO ${action.enabled ? "activado" : "desactivado"}.`
        : res.error ?? "No se pudo cambiar Modo Fiesta PRO.";
    }

    case "WHY_TRACK": {
      const reason = hbgCore.getContext<string>("music.currentTrackReason");
      return reason ?? "Todavía no tengo una explicación guardada para esta selección. Si Auto DJ está activo, puedo explicar la siguiente pista según su ritmo y energía.";
    }

    case "NOW_PLAYING": {
      const track = hbgCore.getContext<{ title?: string; artist?: string }>("music.currentTrack");
      if (!track) return "No hay una canción seleccionada en VIBRA.";
      const title = `${track.title ?? "una canción"}${track.artist ? ` de ${track.artist}` : ""}`;
      return hbgCore.getContext<boolean>("music.isPlaying")
        ? `Está sonando ${title}.`
        : `${title} está seleccionada, pero la reproducción está en pausa.`;
    }

    case "SET_VOLUME": {
      if (!hbgCore.getRegisteredActions().includes("music.volume")) hbgCore.setModule("vibra");
      const res = await hbgCore.dispatchAction("music.volume", { volume: action.volume });
      if (res.success) hbgCore.setContext("music.volume", action.volume);
      return res.success
        ? `Volumen ajustado al ${action.volume}%.`
        : res.error ?? "No se pudo cambiar el volumen.";
    }

    case "ADJUST_VOLUME": {
      if (!hbgCore.getRegisteredActions().includes("music.volume")) hbgCore.setModule("vibra");
      // Ask VIBRA for its live state instead of relying on a potentially empty
      // or stale HBG cache when the command arrives from another module.
      const volumeState = await hbgCore.dispatchAction("music.volume", {});
      if (!volumeState.success) {
        return volumeState.error ?? "No pude consultar el volumen actual de VIBRA.";
      }
      const reportedVolume = (volumeState.data as { volume?: unknown } | undefined)?.volume;
      if (typeof reportedVolume !== "number" || !Number.isFinite(reportedVolume)) {
        return "No pude consultar el volumen actual de VIBRA. Dime un nivel concreto, por ejemplo: déjalo al 50%.";
      }
      const currentVolume = Math.max(0, Math.min(100, reportedVolume));
      const volume = Math.max(0, Math.min(100, currentVolume + action.delta));
      const res = await hbgCore.dispatchAction("music.volume", { volume });
      if (res.success) hbgCore.setContext("music.volume", volume);
      return res.success
        ? `Listo, dejé el volumen en ${volume}%.`
        : res.error ?? "No pude cambiar el volumen.";
    }

    case "PLAYLIST_CREATE": {
      const res = await hbgCore.dispatchAction("music.playlist", {
        mode: "create",
        name: action.name,
        ...(action.query ? { query: action.query } : {}),
      });
      if (!res.success) return res.error ?? "No se pudo crear la playlist.";
      const playlist = (res.data as { playlist?: { trackIds?: string[] } } | undefined)?.playlist;
      return `Playlist "${action.name}" creada con ${playlist?.trackIds?.length ?? 0} canciones reales de la biblioteca.`;
    }

    case "PLAYLIST_ADD":
    case "PLAYLIST_REMOVE": {
      const res = await hbgCore.dispatchAction("music.playlist", {
        mode: action.type === "PLAYLIST_ADD" ? "add" : "remove",
        name: action.name,
      });
      return res.success
        ? `Canción ${action.type === "PLAYLIST_ADD" ? "agregada a" : "quitada de"} "${action.name}".`
        : res.error ?? "No se pudo modificar la playlist.";
    }

    case "PLAYLIST_PLAY": {
      const res = await hbgCore.dispatchAction("music.playlist", { mode: "play", name: action.name });
      return res.success
        ? `Reproduciendo la playlist "${action.name}".`
        : res.error ?? `No se pudo reproducir "${action.name}".`;
    }

    case "SCAN_MUSIC_LIBRARY": {
      if (!hbgCore.getRegisteredActions().includes("music.scanLibrary")) hbgCore.setModule("vibra");
      const res = await hbgCore.dispatchAction("music.scanLibrary", {}, { timeoutMs: 600_000 });
      if (!res.success) return res.error ?? "No pude acceder a la biblioteca musical.";
      const summary = res.data as { status?: string; imported?: number; alreadyRegistered?: number; exactDuplicates?: number; failed?: number; total?: number } | undefined;
      if (summary?.status === "busy") return "Ya hay un escaneo de música en curso.";
      if (summary?.status !== "completed") return "No pude completar el escaneo de música.";
      if (!summary.total) {
        await hbgCore.dispatchAction("music.search", { query: "" }, { timeoutMs: 10_000 });
        return "No encontré música en tu dispositivo. Puedo buscar en catálogos gratuitos. ¿Qué tipo de música o qué canción quieres escuchar?";
      }
      const details = [
        summary.imported ? `${summary.imported} canciones nuevas añadidas` : "tu biblioteca ya estaba actualizada",
        summary.alreadyRegistered ? `${summary.alreadyRegistered} ya registradas` : "",
        summary.exactDuplicates ? `${summary.exactDuplicates} duplicadas exactas omitidas` : "",
        summary.failed ? `${summary.failed} archivos no se pudieron leer` : "",
      ].filter(Boolean).join("; ");
      return `Listo. Música escaneada: ${details}. Tienes ${summary.total} canciones en tu biblioteca. ¿Quieres reproducir o activar Auto DJ?`;
    }

    case "SEARCH_FREE_MUSIC": {
      if (!hbgCore.getRegisteredActions().includes("music.search")) hbgCore.setModule("vibra");
      const query = action.query?.trim() ?? "";
      if (!query) {
        await hbgCore.dispatchAction("music.search", { query: "" }, { timeoutMs: 5_000 });
        return "Claro. ¿Qué tipo de música gratuita quieres encontrar: para bailar, relajarte, trabajar, algún género o una canción concreta?";
      }
      const res = await hbgCore.dispatchAction("music.search", { query }, { timeoutMs: 15_000 });
      if (!res.success) return res.error ?? "No pude consultar los catálogos gratuitos en este momento.";
      const count = (res.data as { count?: number } | undefined)?.count ?? 0;
      return count
        ? `Encontré ${count} opciones gratuitas para ${query}. Te las muestro en VIBRA; dime cuál quieres reproducir.`
        : `No encontré resultados gratuitos para ${query}. Prueba con otro género o una canción.`;
    }

    case "SEARCH_MUSIC": {
      if (!hbgCore.getRegisteredActions().includes("music.search")) hbgCore.setModule("vibra");
      const res = await hbgCore.dispatchAction("music.search", { query: action.query }, { timeoutMs: 15_000 });
      if (!res.success) return res.error ?? "No pude buscar esa música en este momento.";
      const count = (res.data as { count?: number } | undefined)?.count ?? 0;
      return count
        ? `Encontré ${count} coincidencias para ${action.query}. Te las muestro en VIBRA; puedes elegir una o decirme el título y el artista.`
        : `No encontré coincidencias para ${action.query} en tu biblioteca ni en los catálogos gratuitos disponibles. Puedes continuar en Spotify o YouTube Music desde los enlaces oficiales de VIBRA.`;
    }

    case "PLAY_TRACK": {
      const registered = hbgCore.getRegisteredActions();
      if (!registered.includes("music.search") || !registered.includes("music.playTrack")) {
        hbgCore.setModule("vibra");
      }
      const searchRes = await hbgCore.dispatchAction(
        "music.search",
        { query: action.query },
        { timeoutMs: 5_000 },
      );
      if (!searchRes.success) {
        return searchRes.error ?? "No pude buscar canciones en VIBRA en este momento.";
      }
      const rawResults = (searchRes.data as { results?: unknown } | undefined)?.results;
      const results = Array.isArray(rawResults) ? rawResults : [];
      if (results.length === 0) {
        return `No encontré ninguna canción que coincida con ${action.query} en tu biblioteca ni en los catálogos gratuitos. Puedes continuar en Spotify o YouTube Music desde los enlaces oficiales de VIBRA.`;
      }
      const selected = selectVerifiedTrack(results, action.query);
      if (!selected) {
        const artists = results.map((item) => item && typeof item === "object" && "artist" in item ? String(item.artist ?? "") : "").filter(Boolean).slice(0, 4);
        return artists.length ? `Encontré varias versiones. Elige una en VIBRA o dime «reproduce ${action.query} de ${artists[0]}».` : "Encontré varias coincidencias. Elige una en VIBRA o dime el título y el artista.";
      }
      const playRes = await hbgCore.dispatchAction(
        "music.playTrack",
        { id: selected.id },
        { timeoutMs: 5_000 },
      );
      if (playRes.success) {
        const track = (playRes.data as { track?: { title?: string } } | undefined)?.track;
        return `Reproduciendo ${track?.title ?? selected.title}.`;
      }
      return playRes.error ?? "No se pudo reproducir esa canción.";
    }

    default:
      return "No entendí el comando.";
  }
}