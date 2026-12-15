import { createLocalProvider } from "./localProvider.ts";
import { createOpenAIProvider, type OpenAIProviderOptions } from "./openaiProvider.ts";
import type { AIProvider } from "./types.ts";

export function getActiveProvider(options: OpenAIProviderOptions = {}): AIProvider {
  const name = (process.env.AI_PROVIDER ?? "openai").toLowerCase();
  if (name === "openai") return createOpenAIProvider(options);
  if (name === "local") return createLocalProvider();
  throw new Error(
    `AI_PROVIDER desconocido: "${name}". Valores permitidos: openai, local.`,
  );
}
