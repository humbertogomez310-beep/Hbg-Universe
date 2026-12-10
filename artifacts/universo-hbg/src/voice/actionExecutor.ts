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
    .replace(/\s+/g, " ");
}

function selectVerifiedTrack(
  results: unknown[],
  query: string,
): { id: string; title: string } | null {
  const candidates = results.filter(
    (value): value is { id: string; title: string } =>
      typeof value === "object" &&
      value !== null &&
      "id" in value &&
      typeof value.id === "string" &&
      value.id.trim().length > 0 &&
      "title" in value &&
      typeof value.title === "string" &&
      value.title.trim().length > 0,
  );
  const normalizedQuery = normalizeTrackQuery(query);
  const exactMatches = candidates.filter(
    (track) => normalizeTrackQuery(track.title) === normalizedQuery,
  );
  return exactMatches.length === 1 ? exactMatches[0] : null;
}

export async function executeVoiceAction(action: VoiceAction): Promise<string> {
  switch (action.type) {
    case "UNKNOWN":
      return clarifyUtterance(action.raw);

    case "GREETING":
      return "Hola. Estoy listo para ayudarte a navegar y controlar las funciones locales del Universo HBG.";

    case "CAPABILITIES": {
      const modules = (["universo", "instinto", "vibra"] as const)
        .map((moduleId) => hbgCore.getModuleConfig(moduleId).label);
      const actions = hbgCore.getRegisteredActions();
      return `Módulos disponibles: ${modules.join(", ")}. Acciones conectadas: ${actions.length ? actions.join(", ") : "ninguna en este momento"}.`;
    }

    case "APP_INFO": {
      const module = hbgCore.getModuleConfig(action.module);
      return `${module.label}: ${module.description}.`;
    }

    case "NAVIGATE": {
      hbgCore.setModule(action.module);
      return `Abriendo ${hbgCore.getModuleConfig(action.module).label}.`;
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

    case "CANCEL": {
      const res = await hbgCore.dispatchAction("music.cancel", {}, { timeoutMs: 30_000 });
      return res.success
        ? "Operación musical cancelada. La canción que ya estaba sonando continúa."
        : res.error ?? "No se pudo cancelar la operación musical.";
    }

    case "PLAY":
    case "RESUME": {
      // Do not trust a potentially stale React context flag after browser audio-focus changes.
      // VIBRA's play action is idempotent and resumes the current media position in place.
      const res = await hbgCore.dispatchAction("music.play");
      return res.success ? "Reproduciendo." : res.error ?? "No se pudo reanudar la reproducción.";
    }

    case "PAUSE": {
      const res = await hbgCore.dispatchAction("music.pause");
      return res.success ? "Pausado." : res.error ?? "No se pudo pausar.";
    }

    case "STOP": {
      const res = await hbgCore.dispatchAction("music.stop", {}, { timeoutMs: 30_000 });
      return res.success ? "Reproducción detenida y sesión automática finalizada." : res.error ?? "No se pudo detener la reproducción.";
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
      if (!res.success) return res.error ?? "No se pudo actualizar el objetivo musical.";
      const data = res.data as { goal?: string; trackCount?: number } | undefined;
      return data?.trackCount
        ? `Preparé y estoy reproduciendo una selección local de ${data.trackCount} canciones para ${data.goal ?? action.text}.`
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

    case "PLAY_TRACK": {
      const registered = hbgCore.getRegisteredActions();
      if (!registered.includes("music.search") || !registered.includes("music.playTrack")) {
        hbgCore.setModule("vibra");
      }

      let selectedTitle: string | undefined;
      const workflow = await hbgCore.dispatchWorkflow([
        {
          id: "search",
          action: "music.search",
          payload: { query: action.query },
          options: { timeoutMs: 5_000 },
        },
        {
          id: "play",
          action: "music.playTrack",
          payload: ({ results }) => {
            const rawResults = (results.search?.data as { results?: unknown } | undefined)?.results;
            const tracks = Array.isArray(rawResults) ? rawResults : [];
            const verifiedTrack = selectVerifiedTrack(tracks, action.query);
            if (!verifiedTrack) {
              throw new Error("La búsqueda no produjo una coincidencia única y verificable.");
            }
            selectedTitle = verifiedTrack.title;
            return { id: verifiedTrack.id };
          },
          options: { timeoutMs: 5_000 },
        },
      ]);

      if (!workflow.success) {
        if (workflow.failedStep === "search") {
          return workflow.results.search?.error
            ?? "No pude buscar canciones en VIBRA en este momento.";
        }
        if (workflow.failedStep === "play" && workflow.code === "WORKFLOW_PAYLOAD_FAILED") {
          const rawResults = (workflow.results.search?.data as { results?: unknown } | undefined)?.results;
          const tracks = Array.isArray(rawResults) ? rawResults : [];
          return tracks.length === 0
            ? `No encontré ninguna canción que coincida con ${action.query}.`
            : "Encontré varias coincidencias o resultados incompletos. Indica el título exacto de la canción para evitar reproducir una pista equivocada.";
        }
        return workflow.results.play?.error
          ?? workflow.error
          ?? "No se pudo reproducir esa canción.";
      }

      const playData = workflow.results.play?.data as { track?: { title?: string } } | undefined;
      return `Reproduciendo ${playData?.track?.title ?? selectedTitle ?? action.query}.`;
    }

    default:
      return "No entendí el comando.";
  }
}