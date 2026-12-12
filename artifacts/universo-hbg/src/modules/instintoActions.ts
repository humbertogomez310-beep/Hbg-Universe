import type { HBGActionHandler, HBGActionName } from "../core/types";
import { generateInstintoHook, generateInstintoIdea, type InstintoMood } from "./instintoInspiration.ts";

type SongGenerationResult = {
  success: boolean;
  data?: {
    title: string;
    saved: boolean;
    generatedWithAI: boolean;
    message: string;
  };
  error?: string;
  code?: string;
};

type GenerateSong = (input: {
  title: string;
  concept: string;
  genre: string;
  signal?: AbortSignal;
}) => Promise<SongGenerationResult>;

export interface InstintoActionDependencies {
  registerAction: (name: HBGActionName, handler: HBGActionHandler) => () => void;
  publishEvent: (event: string, payload: Record<string, unknown>) => void;
  mood: InstintoMood;
  setNewContent: (content: string) => void;
  setNewCategory: (category: "ideas" | "letras") => void;
  setView: (view: "bloc" | "letras") => void;
  setNewLyricTitle: (title: string) => void;
  generateSong: GenerateSong;
}

/**
 * Registers the production INSTINTO command handlers used by both voice and chat.
 * Draft actions never persist content; song creation delegates to the module's
 * existing generation/persistence workflow.
 */
export function registerInstintoActions(deps: InstintoActionDependencies): () => void {
  const unregister = [
    deps.registerAction("instinto.generateIdea", (payload) => {
      const context = typeof payload?.context === "string"
        ? payload.context.trim().slice(0, 240)
        : "";
      deps.setNewContent(generateInstintoIdea(deps.mood, context));
      deps.setNewCategory("ideas");
      deps.setView("bloc");
      deps.publishEvent("instinto.idea_generated", { mood: deps.mood });
      return { success: true, data: { category: "ideas" } };
    }),
    deps.registerAction("instinto.generateHook", () => {
      deps.setNewContent(generateInstintoHook(deps.mood));
      deps.setNewCategory("letras");
      deps.setView("bloc");
      deps.publishEvent("instinto.rhyme_generated", { mood: deps.mood });
      return { success: true, data: { category: "letras" } };
    }),
    deps.registerAction("instinto.createLyricDraft", (payload) => {
      const title = typeof payload?.title === "string" ? payload.title.trim() : "";
      if (!title || title.length > 80) {
        return { success: false, error: "El título de la letra debe tener entre 1 y 80 caracteres." };
      }
      deps.setNewLyricTitle(title);
      deps.setView("letras");
      return { success: true, data: { draft: true } };
    }),
    deps.registerAction("instinto.createSong", async (payload, context) => {
      const title = typeof payload?.title === "string" ? payload.title.trim().slice(0, 100) : "Mi historia";
      const concept = typeof payload?.concept === "string"
        ? payload.concept.trim().slice(0, 1200)
        : "mi historia, mis sueños y mi camino";
      if (context?.signal.aborted) {
        return { success: false, error: "La creación de la canción fue cancelada.", code: "ACTION_CANCELLED" };
      }
      const result = await deps.generateSong({ title, concept, genre: "pop", signal: context?.signal });
      if (!result.success || !result.data) {
        return {
          success: false,
          error: result.error ?? "No se pudo generar la canción.",
          ...(result.code ? { code: result.code } : {}),
        };
      }
      return {
        success: true,
        data: {
          title: result.data.title,
          saved: result.data.saved,
          generatedWithAI: result.data.generatedWithAI,
          message: result.data.message,
        },
      };
    }),
  ];

  return () => unregister.forEach((remove) => remove());
}
