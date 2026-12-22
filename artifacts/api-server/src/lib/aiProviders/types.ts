import type { CoreChatMessage, CoreChatReply } from "../coreChat.ts";

export interface AIProviderChatOptions {
  additionalInstructions?: string;
  maxOutputTokens?: number;
}

export interface AIProviderResolverOptions extends AIProviderChatOptions {
  /** OpenAI-only test/configuration override. Never reuse this key for Gemini. */
  apiKey?: string;
  /** Gemini-only key override for isolated tests. */
  geminiApiKey?: string;
  model?: string;
  fetcher?: typeof fetch;
}

export interface AIProvider {
  readonly name: string;
  isAvailable(): boolean;
  chat(
    messages: CoreChatMessage[],
    options?: AIProviderChatOptions,
  ): Promise<CoreChatReply>;
}
