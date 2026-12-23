import { createGeminiProvider } from "./geminiProvider.ts";
import { createLocalProvider } from "./localProvider.ts";
import { createOpenAIProvider } from "./openaiProvider.ts";
import type { AIProvider, AIProviderResolverOptions } from "./types.ts";

export function resolveAIProviderName(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const explicit = env.AI_PROVIDER?.trim().toLowerCase();
  if (explicit) return explicit;
  if (env.GEMINI_API_KEY?.trim()) return "gemini";
  if (env.OPENAI_API_KEY?.trim()) return "openai";
  return "local";
}

export function getActiveProvider(
  options: AIProviderResolverOptions = {},
): AIProvider {
  const name = resolveAIProviderName();
  if (name === "gemini") {
    return createGeminiProvider({
      apiKey: options.geminiApiKey,
      model: options.model,
      fetcher: options.fetcher,
      additionalInstructions: options.additionalInstructions,
      maxOutputTokens: options.maxOutputTokens,
    });
  }
  if (name === "openai") return createOpenAIProvider(options);
  if (name === "local") return createLocalProvider();
  throw new Error(
    `AI_PROVIDER desconocido: "${name}". Valores permitidos: gemini, openai, local.`,
  );
}
