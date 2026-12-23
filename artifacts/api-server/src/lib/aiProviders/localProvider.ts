import {
  CoreChatError,
  type CoreChatMessage,
  type CoreChatReply,
} from "../coreChat.ts";
import type { AIProvider, AIProviderChatOptions } from "./types.ts";

export function createLocalProvider(): AIProvider {
  return {
    name: "local",

    isAvailable(): boolean {
      return false;
    },

    async chat(
      _messages: CoreChatMessage[],
      _options: AIProviderChatOptions = {},
    ): Promise<CoreChatReply> {
      throw new CoreChatError("use local frontend", 409, "AI_LOCAL_FRONTEND_REQUIRED");
    },
  };
}
