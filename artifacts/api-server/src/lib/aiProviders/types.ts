import type { CoreChatMessage, CoreChatReply } from "../coreChat.ts";

export interface AIProviderChatOptions {
  additionalInstructions?: string;
  maxOutputTokens?: number;
}

export interface AIProvider {
  readonly name: string;
  isAvailable(): boolean;
  chat(
    messages: CoreChatMessage[],
    options?: AIProviderChatOptions,
  ): Promise<CoreChatReply>;
}
