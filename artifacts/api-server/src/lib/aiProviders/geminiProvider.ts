import {
  CoreChatError,
  type CoreChatMessage,
  type CoreChatReply,
} from "../coreChat.ts";
import type { AIProvider, AIProviderChatOptions } from "./types.ts";

export interface GeminiProviderOptions extends AIProviderChatOptions {
  apiKey?: string;
  model?: string;
  fetcher?: typeof fetch;
}

export const DEFAULT_GEMINI_MODEL = "gemini-helium";
const GEMINI_CHAT_COMPLETIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractGeminiResponseText(value: unknown): string | null {
  if (!isRecord(value) || !Array.isArray(value.choices)) return null;
  const choice = value.choices[0];
  if (!isRecord(choice) || !isRecord(choice.message)) return null;
  const content = choice.message.content;
  if (typeof content === "string" && content.trim()) return content.trim();
  if (!Array.isArray(content)) return null;

  const parts = content
    .filter((part) => isRecord(part) && typeof part.text === "string")
    .map((part) => (part as { text: string }).text.trim())
    .filter(Boolean);
  return parts.length ? parts.join("\n") : null;
}

export function createGeminiProvider(opts: GeminiProviderOptions = {}): AIProvider {
  const apiKey = opts.apiKey ?? process.env.GEMINI_API_KEY;
  const model = opts.model ?? process.env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL;
  const fetcher = opts.fetcher ?? fetch;

  return {
    name: "gemini",

    isAvailable(): boolean {
      return Boolean(apiKey);
    },

    async chat(
      messages: CoreChatMessage[],
      options: AIProviderChatOptions = {},
    ): Promise<CoreChatReply> {
      if (!apiKey) {
        throw new CoreChatError("missing GEMINI_API_KEY", 503, "AI_PROVIDER_NOT_CONFIGURED");
      }

      const instructions = [
        "Eres HBG CORE, el asistente conversacional del Universo HBG.",
        "Responde en español, con claridad, criterio y tono directo.",
        "Puedes explicar, analizar, organizar ideas y orientar al usuario.",
        "No afirmes que ejecutaste acciones, cambiaste módulos, archivos, permisos, datos o despliegues.",
        "No solicites ni aceptes credenciales, claves API o secretos.",
        "No puedes ejecutar herramientas, código ni operaciones sensibles; HBG Authority y los módulos locales son los únicos que autorizan y ejecutan acciones.",
        "Si el usuario pide una operación no conectada, explica la limitación sin inventar resultados.",
        options.additionalInstructions ?? opts.additionalInstructions,
      ].filter((instruction): instruction is string =>
        typeof instruction === "string" && instruction.length > 0
      ).join(" ");

      let response: Response;
      try {
        response = await fetcher(GEMINI_CHAT_COMPLETIONS_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: instructions },
              ...messages,
            ],
            max_tokens: options.maxOutputTokens ?? opts.maxOutputTokens ?? 900,
          }),
          signal: AbortSignal.timeout(25_000),
        });
      } catch (error) {
        if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
          throw new CoreChatError(
            "La respuesta de Gemini tardó demasiado. Inténtalo de nuevo.",
            504,
            "AI_PROVIDER_TIMEOUT",
          );
        }
        throw new CoreChatError(
          "No se pudo conectar con Gemini. Comprueba la conexión e inténtalo de nuevo.",
          502,
          "AI_PROVIDER_UNAVAILABLE",
        );
      }

      if (!response.ok) {
        if (response.status === 429) {
          throw new CoreChatError(
            "Gemini alcanzó el límite temporal de solicitudes o de la cuota gratuita. Revisa los límites del proyecto en Google AI Studio e inténtalo más tarde.",
            503,
            "AI_PROVIDER_BUSY",
          );
        }
        if (response.status === 401 || response.status === 403) {
          throw new CoreChatError(
            "La GEMINI_API_KEY no es válida o el proyecto no tiene acceso a este modelo.",
            503,
            "AI_PROVIDER_CONFIG_ERROR",
          );
        }
        throw new CoreChatError(
          "Gemini no pudo completar la respuesta.",
          502,
          "AI_PROVIDER_ERROR",
        );
      }

      const body: unknown = await response.json().catch(() => null);
      const text = extractGeminiResponseText(body);
      if (!text) {
        throw new CoreChatError(
          "Gemini devolvió una respuesta vacía o no válida.",
          502,
          "AI_PROVIDER_INVALID_RESPONSE",
        );
      }

      const requestId =
        (isRecord(body) && typeof body.id === "string" ? body.id : null) ??
        response.headers.get("x-request-id") ??
        response.headers.get("x-goog-request-id");

      return {
        text,
        model,
        ...(requestId ? { requestId } : {}),
      };
    },
  };
}
