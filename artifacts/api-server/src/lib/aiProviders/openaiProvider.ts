import {
  CoreChatError,
  type CoreChatMessage,
  type CoreChatReply,
} from "../coreChat.ts";
import type { AIProvider, AIProviderChatOptions } from "./types.ts";

export interface OpenAIProviderOptions extends AIProviderChatOptions {
  apiKey?: string;
  model?: string;
  fetcher?: typeof fetch;
}

export const DEFAULT_OPENAI_MODEL = "gpt-6.2-astra";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function extractCoreResponseText(value: unknown): string | null {
  if (!isRecord(value)) return null;
  if (typeof value.output_text === "string" && value.output_text.trim()) {
    return value.output_text.trim();
  }
  if (!Array.isArray(value.output)) return null;

  const parts: string[] = [];
  for (const item of value.output) {
    if (!isRecord(item) || item.type !== "message" || !Array.isArray(item.content)) continue;
    for (const content of item.content) {
      if (
        isRecord(content) &&
        content.type === "output_text" &&
        typeof content.text === "string" &&
        content.text.trim()
      ) {
        parts.push(content.text.trim());
      }
    }
  }
  return parts.length ? parts.join("\n").trim() : null;
}

export function createOpenAIProvider(opts: OpenAIProviderOptions = {}): AIProvider {
  const apiKey = opts.apiKey ?? process.env.OPENAI_API_KEY;
  const model = opts.model ?? process.env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL;
  const fetcher = opts.fetcher ?? fetch;

  return {
    name: "openai",

    isAvailable(): boolean {
      return Boolean(apiKey);
    },

    async chat(
      messages: CoreChatMessage[],
      options: AIProviderChatOptions = {},
    ): Promise<CoreChatReply> {
      if (!apiKey) {
        throw new CoreChatError(
          "La IA remota no está configurada. HBG CORE continúa en modo local.",
          503,
          "AI_PROVIDER_NOT_CONFIGURED",
        );
      }

      let response: Response;
      try {
        response = await fetcher("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            instructions: [
              "Eres HBG CORE, el asistente conversacional del Universo HBG.",
              "Responde en español, con claridad, criterio y tono directo.",
              "Puedes explicar, analizar, organizar ideas y orientar al usuario.",
              "No afirmes que ejecutaste acciones, cambiaste módulos, archivos, permisos, datos o despliegues.",
              "No solicites ni aceptes credenciales, claves API o secretos.",
              "No puedes ejecutar herramientas, código ni operaciones sensibles; HBG Authority y los módulos locales son los únicos que autorizan y ejecutan acciones.",
              "Si el usuario pide una operación no conectada, explica la limitación sin inventar resultados.",
              options.additionalInstructions ?? opts.additionalInstructions,
            ].filter((instruction): instruction is string => typeof instruction === "string" && instruction.length > 0).join(" "),
            input: messages,
            max_output_tokens: options.maxOutputTokens ?? opts.maxOutputTokens ?? 900,
            store: false,
          }),
          signal: AbortSignal.timeout(25_000),
        });
      } catch (error) {
        if (error instanceof Error && error.name === "TimeoutError") {
          throw new CoreChatError("La respuesta de IA tardó demasiado. Inténtalo de nuevo.", 504, "AI_PROVIDER_TIMEOUT");
        }
        throw new CoreChatError("No se pudo conectar con el proveedor de IA.", 502, "AI_PROVIDER_UNAVAILABLE");
      }

      if (!response.ok) {
        if (response.status === 429) {
          throw new CoreChatError("El proveedor de IA alcanzó su límite temporal. Inténtalo más tarde.", 503, "AI_PROVIDER_BUSY");
        }
        if (response.status === 401 || response.status === 403) {
          throw new CoreChatError("La credencial del proveedor de IA no es válida o no tiene acceso.", 503, "AI_PROVIDER_CONFIG_ERROR");
        }
        throw new CoreChatError("El proveedor de IA no pudo completar la respuesta.", 502, "AI_PROVIDER_ERROR");
      }

      const body: unknown = await response.json().catch(() => null);
      const text = extractCoreResponseText(body);
      if (!text) {
        throw new CoreChatError("El proveedor de IA devolvió una respuesta vacía o no válida.", 502, "AI_PROVIDER_INVALID_RESPONSE");
      }

      return {
        text,
        model,
        ...(response.headers.get("x-request-id")
          ? { requestId: response.headers.get("x-request-id")! }
          : {}),
      };
    },
  };
}
