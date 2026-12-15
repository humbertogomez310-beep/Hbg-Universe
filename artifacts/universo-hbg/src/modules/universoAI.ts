import type { VoiceAction } from "../voice/lingua.ts";
import type { LocalAIState } from "../core/aiLocalEngine.ts";

export function getAIStatusLabel(
  localState: LocalAIState,
  remoteAvailable: boolean,
  remoteModel = "",
): string {
  if (localState === "error") return "IA LOCAL ERROR · usa OpenAI si disponible";
  if (localState === "ready") {
    return remoteAvailable ? "IA HÍBRIDA (local + remoto)" : "IA LOCAL";
  }
  if (remoteAvailable) return remoteModel ? `IA REMOTA · ${remoteModel}` : "IA REMOTA";
  return "SIN IA";
}

export function shouldShowInstallBanner(
  localState: LocalAIState,
  reminderUntil: number | undefined,
  now = Date.now(),
): boolean {
  return localState === "idle" && !(typeof reminderUntil === "number" && reminderUntil > now);
}

interface ResolveChatResponseOptions {
  action: VoiceAction;
  prompt: string;
  localStatus: LocalAIState;
  remoteAvailable: boolean;
  preferRemote?: boolean;
  executeVoiceAction: (action: VoiceAction) => Promise<string>;
  askLocal: (prompt: string) => Promise<string>;
  requestRemote: (prompt: string) => Promise<string>;
  clarify: (prompt: string) => string;
}

async function tryRemote(
  requestRemote: (prompt: string) => Promise<string>,
  prompt: string,
): Promise<string | null> {
  try {
    const response = await requestRemote(prompt);
    return response.trim() || null;
  } catch {
    return null;
  }
}

export async function resolveChatResponse({
  action,
  prompt,
  localStatus,
  remoteAvailable,
  preferRemote = false,
  executeVoiceAction,
  askLocal,
  requestRemote,
  clarify,
}: ResolveChatResponseOptions): Promise<string> {
  if (action.type !== "UNKNOWN") return executeVoiceAction(action);

  if (localStatus === "ready" && !preferRemote) {
    try {
      const localResponse = await askLocal(prompt);
      if (localResponse.trim()) return localResponse.trim();
    } catch {
      // A failed local inference may fall through to the configured remote provider.
    }
    if (remoteAvailable) {
      const remoteResponse = await tryRemote(requestRemote, prompt);
      if (remoteResponse) return remoteResponse;
    }
    return clarify(prompt);
  }

  if (remoteAvailable) {
    const remoteResponse = await tryRemote(requestRemote, prompt);
    if (remoteResponse) return remoteResponse;
  }

  if (localStatus === "loading") {
    return "Estoy preparando la IA local. Mientras tanto, ¿qué necesitas?";
  }

  return clarify(prompt);
}
