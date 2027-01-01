import { hbgCore } from "../core/hbgCore.ts";
import { mapVoiceActionToHBGRequest } from "../core/voiceActionContract.ts";
import type { HBGActionName, HBGActionResult } from "../core/types";
import type { VoiceAction } from "../voice/intentParser";
import {
  executeTerminadorRequest,
  type TerminadorApiRequest,
} from "./terminadorRequest.ts";
import {
  executeTerminadorPlan,
  musicActionNameForPlan,
  TerminadorTaskBlockedError,
  TerminadorTaskCancelledError,
  type TerminadorPlan,
  type TerminadorTask,
} from "./terminadorPlanner.ts";
import { TerminadorMemory } from "./terminadorMemory.ts";

type TerminadorCore = Pick<
  typeof hbgCore,
  "dispatchAction" | "getRegisteredActions" | "setModule" | "getContext"
>;

function requestForVoiceAction(action: VoiceAction): {
  name: HBGActionName;
  payload?: Record<string, unknown>;
} {
  if (action.type === "SET_VOLUME" && (action.volume < 0 || action.volume > 100)) {
    throw new TerminadorTaskBlockedError("El volumen debe estar entre 0 y 100.");
  }
  if (action.type === "SCAN_MUSIC_LIBRARY" || action.type === "SEARCH_MUSIC" || action.type === "SEARCH_FREE_MUSIC") {
    throw new TerminadorTaskBlockedError(
      "Esta operación se solicita desde VIBRA mediante su flujo de uso y permisos; TERMINADOR no la ejecuta directamente.",
    );
  }
  if (action.type === "PLAY_TRACK") {
    throw new TerminadorTaskBlockedError(
      "La reproducción requiere el ID de un resultado de búsqueda verificado.",
    );
  }
  if (action.type === "NOW_PLAYING") {
    throw new TerminadorTaskBlockedError("La consulta del estado musical no requiere un despacho.");
  }
  const request = mapVoiceActionToHBGRequest(action);
  if (!request) {
    throw new TerminadorTaskBlockedError("El tipo de acción de voz no está soportado.");
  }
  return request;
}

async function dispatchMusicAction(
  action: VoiceAction,
  core: TerminadorCore,
  signal?: AbortSignal,
): Promise<HBGActionResult> {
  const request = requestForVoiceAction(action);
  if (!core.getRegisteredActions().includes(request.name)) core.setModule("vibra");
  return core.dispatchAction(request.name, request.payload, {
    timeoutMs: 5_000,
    ...(signal ? { signal } : {}),
  });
}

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
  if (candidates.length === 1) return candidates[0];
  const normalizedQuery = normalizeTrackQuery(query);
  const exactMatches = candidates.filter(
    (track) => normalizeTrackQuery(track.title) === normalizedQuery,
  );
  return exactMatches.length === 1 ? exactMatches[0] : null;
}

function assertSuccessful(result: HBGActionResult, fallback: string): HBGActionResult {
  if (!result.success) {
    const message = result.error ?? fallback;
    if (result.code === "ACTION_CANCELLED") throw new TerminadorTaskCancelledError(message);
    throw new Error(message);
  }
  return result;
}

export async function executeTerminadorPlanWithHBG(
  plan: TerminadorPlan,
  options: {
    request: TerminadorApiRequest;
    signal?: AbortSignal;
    core?: TerminadorCore;
    memory?: TerminadorMemory;
  },
): Promise<TerminadorPlan> {
  const core = options.core ?? hbgCore;
  return executeTerminadorPlan<unknown>(
    plan,
    async (task: TerminadorTask, priorResults) => {
      if (task.operation.type === "apps.list" || task.operation.type === "apps.set_status") {
        const intent = task.operation.type === "apps.list"
          ? { type: "list_apps" as const }
          : {
              type: "set_app_status" as const,
              target: task.operation.target,
              status: task.operation.status,
            };
        const outcome = await executeTerminadorRequest(intent, options.request);
        if (outcome.status === "denied" || outcome.status === "blocked") {
          throw new TerminadorTaskBlockedError(outcome.message);
        }
        if (outcome.status === "needs_context") {
          throw new TerminadorTaskBlockedError(outcome.message);
        }
        if (outcome.status === "failed") throw new Error(outcome.message);
        return outcome;
      }

      if (task.operation.type === "capabilities.list") {
        return core.getRegisteredActions();
      }
      if (task.operation.type === "memory.remember") {
        const memory = options.memory ?? new TerminadorMemory();
        return memory.remember(task.operation.key, task.operation.value, {
          kind: task.operation.kind,
          scope: "persistent",
        });
      }
      if (task.operation.type === "memory.recall") {
        const memory = options.memory ?? new TerminadorMemory();
        return task.operation.query
          ? memory.recallRelevant(task.operation.query)
          : memory.list();
      }
      if (task.operation.type === "development") {
        throw new TerminadorTaskBlockedError(
          "Las acciones de desarrollo no se ejecutan desde TERMINADOR de uso normal. Inicia una sesión de desarrollo autorizada.",
        );
      }
      if (task.operation.type === "music.search_for_track") {
        if (!core.getRegisteredActions().includes("music.search")) {
          core.setModule("vibra");
        }
        const search = await core.dispatchAction(
          "music.search",
          { query: task.operation.query },
          { timeoutMs: 5_000, ...(options.signal ? { signal: options.signal } : {}) },
        );
        assertSuccessful(search, "La búsqueda local no pudo completarse.");
        const results = (search.data as { results?: unknown[] } | undefined)?.results;
        if (!Array.isArray(results) || results.length === 0) {
          throw new TerminadorTaskBlockedError("No se encontró una canción para reproducir.");
        }
        const selected = selectVerifiedTrack(results, task.operation.query);
        if (!selected) {
          throw new TerminadorTaskBlockedError(
            "La búsqueda devolvió varias coincidencias o resultados incompletos. Indica el título exacto para evitar reproducir una pista equivocada.",
          );
        }
        return { search, firstResult: selected };
      }
      if (task.operation.type === "music") {
        if (task.operation.action.type === "NOW_PLAYING") {
          const track = core.getContext<{ title?: string; artist?: string }>("music.currentTrack");
          if (!track) throw new TerminadorTaskBlockedError("No hay una canción seleccionada en VIBRA.");
          return {
            track,
            playing: core.getContext<boolean>("music.isPlaying") ?? false,
          };
        }
        if (task.operation.action.type === "PLAY_TRACK") {
          const prior = task.dependsOn.map((id) => priorResults.get(id)).find(Boolean);
          if (!prior || typeof prior !== "object" || !("firstResult" in prior)) {
            throw new TerminadorTaskBlockedError("No hay un resultado de búsqueda verificado.");
          }
          const firstResult = prior.firstResult;
          if (
            typeof firstResult !== "object" ||
            firstResult === null ||
            !("id" in firstResult) ||
            typeof firstResult.id !== "string" ||
            !firstResult.id.trim()
          ) {
            throw new TerminadorTaskBlockedError("El resultado de búsqueda no contiene un ID de pista válido.");
          }
          if (!core.getRegisteredActions().includes("music.playTrack")) {
            core.setModule("vibra");
          }
          const play = await core.dispatchAction(
            "music.playTrack",
            { id: firstResult.id },
            { timeoutMs: 5_000, ...(options.signal ? { signal: options.signal } : {}) },
          );
          assertSuccessful(play, "No se pudo reproducir el resultado encontrado.");
          return play;
        }
        const result = await dispatchMusicAction(task.operation.action, core, options.signal);
        return assertSuccessful(result, "La capacidad de HBG Core no confirmó la operación.");
      }
      throw new TerminadorTaskBlockedError("No existe un ejecutor para esta operación.");
    },
    {
      signal: options.signal,
    },
  );
}

export function getMusicActionForTask(task: TerminadorTask): string | undefined {
  return task.operation.type === "music"
    ? musicActionNameForPlan(task.operation.action)
    : undefined;
}
