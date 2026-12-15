import { createLocalProvider } from "./localProvider.ts";
import { createOpenAIProvider } from "./openaiProvider.ts";
import type { AIProvider } from "./types.ts";

export function getActiveProvider(): AIProvider {
  const name = (process.env.AI_PROVIDER ?? "openai").toLowerCase();
  if (name === "openai") return createOpenAIProvider();
  if (name === "local") return createLocalProvider();
  throw new Error(
    `AI_PROVIDER desconocido: "${name}". Valores permitidos: openai, local.`,
  );
}
