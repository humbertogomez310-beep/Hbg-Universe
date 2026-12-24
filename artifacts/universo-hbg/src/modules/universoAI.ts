import type { VoiceAction } from "../voice/lingua.ts";
import type { LocalAIState } from "../core/aiLocalEngine.ts";

export interface ChatMessage {
  from: "user" | "core";
  text: string;
  time: string;
}

export const CHAT_HISTORY_KEY = "universo.chat.history";
export const CHAT_HISTORY_LIMIT = 50;
const CHAT_WELCOME_TEXT = "HBG CORE está conectado al enrutador local. Puedo ejecutar acciones reconocidas y responder consultas con IA local o remota cuando estén disponibles.";
// TODO: identificación de welcome por texto es frágil. Considerar añadir campo isWelcome?: boolean
// al tipo ChatMessage o migrar historiales si el texto cambia; requiere backwards compatibility.

export function parseChatHistory(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) return [];
  const isValid = value.every((message: unknown) => {
    if (typeof message !== "object" || message === null || Array.isArray(message)) return false;
    const candidate = message as Record<string, unknown>;
    return (
      (candidate.from === "user" || candidate.from === "core") &&
      typeof candidate.text === "string" &&
      typeof candidate.time === "string"
    );
  });
  if (!isValid) return [];
  return (value as ChatMessage[]).slice(-CHAT_HISTORY_LIMIT);
}

export function createWelcomeMessage(now = new Date()): ChatMessage {
  return {
    from: "core",
    text: CHAT_WELCOME_TEXT,
    time: now.toLocaleTimeString("es-ES", { hour12: false, hour: "2-digit", minute: "2-digit" }),
  };
}

export function restoreChatHistory(value: unknown, welcome = createWelcomeMessage()): ChatMessage[] {
  const history = parseChatHistory(value);
  return history.length > 0 ? history : [welcome];
}

export function persistCompletedChatTurn(
  history: ChatMessage[],
  userMessage: ChatMessage,
  coreMessage: ChatMessage,
  setMessages: (messages: ChatMessage[]) => void,
  remember: (key: string, value: unknown) => void,
): ChatMessage[] {
  const completedHistory = [
    ...history.filter((message) => !(message.from === "core" && message.text === CHAT_WELCOME_TEXT)),
    userMessage,
    coreMessage,
  ].slice(-CHAT_HISTORY_LIMIT);
  setMessages(completedHistory);
  try {
    remember(CHAT_HISTORY_KEY, completedHistory);
  } catch {
    // A storage failure must never interrupt the chat response.
  }
  return completedHistory;
}

export function clearChatHistory(
  forget: (key: string) => unknown,
  setMessages: (messages: ChatMessage[]) => void,
  welcome = createWelcomeMessage(),
): void {
  forget(CHAT_HISTORY_KEY);
  setMessages([welcome]);
}

export function buildRemoteConversation(
  history: ChatMessage[],
  currentUserMessage: ChatMessage,
): Array<{ role: "user" | "assistant"; content: string }> {
  return [...history, currentUserMessage].slice(-12).map((message) => ({
    role: message.from === "user" ? "user" : "assistant",
    content: message.text,
  }));
}

export function getAIStatusLabel(
  localState: LocalAIState,
  remoteAvailable: boolean,
  remoteModel = "",
  localEngine?: "webllm" | "wllama",
  localModel = "",
  preferRemote = false,
): string {
  const localModelLabel = localEngine === "wllama"
    ? "SmolLM2-135M · CPU"
    : localEngine === "webllm"
      ? localModel.includes("360M")
        ? "SmolLM2-360M · WebGPU"
        : localModel
          ? `${localModel} · WebGPU`
          : "WebGPU"
      : "modelo local";
  const remoteLabel = remoteModel ? `IA REMOTA · ${remoteModel}` : "IA REMOTA";
  if (preferRemote && remoteAvailable) return remoteLabel;
  if (localState === "ready") {
    return remoteAvailable
      ? `IA HÍBRIDA · LOCAL ${localModelLabel} + ${remoteLabel}`
      : `IA LOCAL · ${localModelLabel}`;
  }
  if (localState === "loading") {
    return remoteAvailable ? `IA LOCAL PREPARANDO · ${remoteLabel}` : "IA LOCAL PREPARANDO";
  }
  if (localState === "error") {
    return remoteAvailable ? `${remoteLabel} · IA LOCAL NO DISPONIBLE` : "IA LOCAL ERROR";
  }
  return remoteAvailable ? remoteLabel : "IA NO CONFIGURADA";
}

export function shouldShowInstallBanner(
  localState: LocalAIState,
  reminderUntil: number | undefined,
  now = Date.now(),
): boolean {
  return localState === "idle" && !(typeof reminderUntil === "number" && reminderUntil > now);
}


export const REMOTE_CHAT_TIMEOUT_MS = 10_000;

export async function requestRemoteChat(
  endpoint: string,
  conversation: Array<{ role: "user" | "assistant"; content: string }>,
  fetcher: typeof fetch = fetch,
  timeoutMs = REMOTE_CHAT_TIMEOUT_MS,
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(1, timeoutMs));
  try {
    const response = await fetcher(endpoint, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: conversation }),
      signal: controller.signal,
    });
    const result: unknown = await response.json().catch(() => null);
    if (
      !response.ok ||
      typeof result !== "object" ||
      result === null ||
      !("success" in result) ||
      result.success !== true ||
      !("text" in result) ||
      typeof result.text !== "string"
    ) {
      const message =
        typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error
          : "No se pudo completar la respuesta de HBG CORE.";
      throw new Error(message);
    }
    return result.text;
  } catch (cause) {
    if (controller.signal.aborted) {
      throw new Error("La IA remota superó el límite de espera. HBG CORE seguirá disponible con el motor local.");
    }
    throw cause;
  } finally {
    clearTimeout(timeout);
  }
}

export interface StreamingAdapter {
  askLocalStream: (prompt: string, onToken: (t: string) => void) => Promise<string>;
  onToken: (token: string) => void;
  onReset: () => void;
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
  onLocalEcho?: (response: string) => boolean;
  streaming?: StreamingAdapter;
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
  preferRemote = true,
  executeVoiceAction,
  askLocal,
  requestRemote,
  clarify,
  onLocalEcho = () => false,
  streaming,
}: ResolveChatResponseOptions): Promise<string> {
  if (action.type !== "UNKNOWN") return executeVoiceAction(action);

  if (localStatus === "ready" && !preferRemote) {
    if (streaming) {
      streaming.onReset();
      try {
        const localResponse = await streaming.askLocalStream(prompt, streaming.onToken);
        if (localResponse.trim() && !onLocalEcho(localResponse)) return localResponse.trim();
        streaming.onReset();
      } catch {
        streaming.onReset();
        // A failed stream is discarded before falling through to the remote provider.
      }
    } else {
      try {
        const localResponse = await askLocal(prompt);
        if (localResponse.trim() && !onLocalEcho(localResponse)) return localResponse.trim();
      } catch {
        // A failed local inference may fall through to the configured remote provider.
      }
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
