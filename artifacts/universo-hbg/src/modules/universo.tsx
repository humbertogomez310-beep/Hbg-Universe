import { useState, useEffect, useRef } from "react";
import { useVoiceCapture } from "../voice/useVoiceCapture";
import { hbgCore, MODULES, type ModuleId } from "../core/hbgCore";
import { inferExplicitUserMood, hasExplicitMusicIntent } from "../core/moodEngine";
import { remoteApiEnabled, hbgApiUrl } from "../core/apiConfig";
import { UniversoScreen } from "../components/UniversoScreen";
import { interpretUtterance } from "../voice/lingua";
import { executeVoiceAction } from "../voice/actionExecutor";
import { clarifyUtterance } from "../voice/lingua";
import { applyLearningIfEligible, getLearnableIntent, type LearnableIntent } from "../voice/learningDetection";
import { loadSharedLearningProfile } from "../core/learning";
import { askLocal, askLocalStream, getAIStatus, initLocalAI, readLocalAIInstallRecord, saveLocalAIInstallRecord, clearLocalAIInstallRecord } from "../core/aiLocalEngineSelector";
import { askLocalStreamWithTools } from "../core/aiLocalEngine.ts";
import { getCapabilitiesAsTools } from "../core/capabilitiesAsTools.ts";
import { executeAIModelToolCall } from "../core/aiToolDispatch.ts";
import { pauseWllamaDownload, resumeWllamaDownload, cancelWllamaDownload, hasCachedWllamaModel } from "../core/aiLocalEngineWllama";
import type { LocalAISelectorStatus as LocalAIStatus } from "../core/aiLocalEngineSelector";
import { checkWebGpuCompatibility, type WebGpuNavigatorLike, type WebGpuGateResult } from "../core/webGpuCompatibility";
import { Alert, AlertDescription, AlertTitle } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { buildRemoteConversation, CHAT_HISTORY_EVENT, CHAT_HISTORY_KEY, clearChatHistory, createWelcomeMessage, getAIStatusLabel, parseChatHistory, persistCompletedChatTurn, requestRemoteChat, resolveChatResponse, restoreChatHistory, shouldShowInstallBanner, type ChatMessage } from "./universoAI";

const isLocalEcho = (text: string): boolean => {
  const markers = ["hbg_context", "Eres HBG IA local", "Módulo HBG activo:", "Snapshot de contexto HBG", "No afirmes que ejecutaste", "No puedes modificar la información"];
  const normalized = text.toLocaleLowerCase();
  return markers.some((marker) => normalized.includes(marker.toLocaleLowerCase()));
};

type ViewMode = "core" | "memoria" | "mood" | "recomendaciones" | "nodos" | "sincronizacion" | "universo";

type MoodState = "relajado" | "feliz" | "nostalgico" | "triste" | "energia" | "enfocado" | "creativo" | "neutral";

const MOOD_PROFILES: Record<MoodState, { label: string; color: string; icon: string; bpm: string; palette: string }> = {
  relajado: { label: "RELAJADO", color: "var(--neon-green)", icon: "◉", bpm: "50–75", palette: "verde frío" },
  feliz: { label: "FELIZ", color: "var(--neon-yellow, #ffd740)", icon: "◐", bpm: "100–140", palette: "amarillo cálido" },
  nostalgico: { label: "NOSTÁLGICO", color: "#b388ff", icon: "◇", bpm: "70–100", palette: "violeta suave" },
  triste: { label: "TRISTE", color: "#42a5f5", icon: "◑", bpm: "45–70", palette: "azul profundo" },
  energia: { label: "ENERGÍA", color: "var(--neon-pink)", icon: "⚡", bpm: "120–160", palette: "rosa eléctrico" },
  enfocado: { label: "ENFOCADO", color: "var(--neon-cyan)", icon: "◎", bpm: "60–90", palette: "cian frío" },
  creativo: { label: "CREATIVO", color: "#ff9100", icon: "◈", bpm: "80–110", palette: "ámbar creativo" },
  neutral: { label: "NEUTRAL", color: "var(--neon-purple)", icon: "◆", bpm: "90–120", palette: "purpura equilibrado" },
};

const MOOD_TO_MUSIC: Record<MoodState, string> = {
  relajado: "chill",
  feliz: "happy",
  nostalgico: "nostalgia",
  triste: "sad",
  energia: "party",
  enfocado: "focus",
  creativo: "creative",
  neutral: "normal",
};

const MEMORY_COLORS = [
  "var(--neon-purple)",
  "var(--neon-cyan)",
  "var(--neon-pink)",
  "var(--neon-green)",
  "#ff9100",
];

export function UniversoModule() {
  const [view, setView] = useState<ViewMode>("core");
  const [mood, setMood] = useState<MoodState>(() => {
    const saved = hbgCore.recall<MoodState>("core.mood");
    return typeof saved === "string" && saved in MOOD_PROFILES ? saved : "enfocado";
  });
  const [chatInput, setChatInput] = useState("");
  const [processing, setProcessing] = useState(false);
  const [localAIStatus, setLocalAIStatus] = useState<LocalAIStatus>(() => getAIStatus());
  const [localAIToast, setLocalAIToast] = useState<{ message: string; kind: "info" | "success" | "error" } | null>(null);
  const [localAICapability, setLocalAICapability] = useState<WebGpuGateResult | null>(null);
  const [installReminderUntil, setInstallReminderUntil] = useState<number | undefined>(undefined);
  const [installReminderChecked, setInstallReminderChecked] = useState(false);
  // Local-first: cuando el motor local esté listo, se usa por defecto. La IA remota es una opción explícita de sesión.
  const [preferRemoteForSession, setPreferRemoteForSession] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [createWelcomeMessage()]);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const pendingTokensRef = useRef("");
  const rafRef = useRef<number | null>(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  useEffect(() => {
    const syncSharedChatHistory = (event: Event) => {
      const history = parseChatHistory((event as CustomEvent<unknown>).detail);
      if (history.length > 0) {
        setMessages(history);
        setHistoryLoaded(true);
      }
    };
    window.addEventListener(CHAT_HISTORY_EVENT, syncSharedChatHistory);
    return () => window.removeEventListener(CHAT_HISTORY_EVENT, syncSharedChatHistory);
  }, []);
  const [memory, setMemory] = useState<Record<string, unknown>>(() => hbgCore.getMemorySnapshot());
  const [memoryPersistent, setMemoryPersistent] = useState(() => hbgCore.isMemoryPersistenceAvailable());
  const [remoteAIStatus, setRemoteAIStatus] = useState<{ available: boolean; model: string }>({
    available: false,
    model: "",
  });
  const [registeredActions, setRegisteredActions] = useState<string[]>(() => hbgCore.getRegisteredActions());
  const [activeNode, setActiveNode] = useState<ModuleId>(() => hbgCore.getModule());
  const [memoryKey, setMemoryKey] = useState("");
  const [memoryValue, setMemoryValue] = useState("");
  const [syncMsg, setSyncMsg] = useState("");
  const [deviceSyncState, setDeviceSyncState] = useState(() => hbgCore.getDeviceSyncState());
  useEffect(() => hbgCore.subscribeDeviceSync(setDeviceSyncState), []);
  const memoryFileRef = useRef<HTMLInputElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const localAIToastTimerRef = useRef<number | null>(null);
  const localAIAbortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const learningProfileRef = useRef<Awaited<ReturnType<typeof loadSharedLearningProfile>> | null>(null);

  const pttHoldTimerRef = useRef<number | null>(null);
  const pttActiveRef = useRef(false);
  const pttTranscriptRef = useRef("");
  const pttVoice = useVoiceCapture((transcript) => {
    pttTranscriptRef.current = [pttTranscriptRef.current, transcript].filter(Boolean).join(" ").trim();
    setChatInput(pttTranscriptRef.current);
  });
  const beginPttHold = () => {
    if (!pttVoice.supported || processing || pttHoldTimerRef.current !== null) return;
    pttTranscriptRef.current = "";
    pttHoldTimerRef.current = window.setTimeout(() => {
      pttHoldTimerRef.current = null;
      pttActiveRef.current = true;
      pttVoice.start();
    }, 3000);
  };
  const finishPttHold = () => {
    if (pttHoldTimerRef.current !== null) {
      window.clearTimeout(pttHoldTimerRef.current);
      pttHoldTimerRef.current = null;
    }
    if (!pttActiveRef.current) return;
    pttActiveRef.current = false;
    pttVoice.stop();
    window.setTimeout(() => {
      const transcript = pttTranscriptRef.current.trim();
      if (transcript) sendMessage(transcript);
    }, 450);
  };
  useEffect(() => () => {
    if (pttHoldTimerRef.current !== null) window.clearTimeout(pttHoldTimerRef.current);
    if (pttActiveRef.current) pttVoice.cancel();
  }, []);

  const moodProfile = MOOD_PROFILES[mood];
  const memoryEntries = Object.entries(memory);
  const recommendations = [
    { type: "CAPACIDADES", text: `${registeredActions.length} acciones locales están registradas en este momento.`, icon: "◎", color: "var(--neon-cyan)" },
    { type: "MEMORIA", text: `${memoryEntries.length} recuerdos están guardados en HBG CORE.`, icon: "◈", color: "var(--neon-purple)" },
    { type: "MÓDULO ACTIVO", text: `${hbgCore.getModuleConfig(activeNode).label} es el módulo seleccionado.`, icon: "⬡", color: "var(--neon-green)" },
  ];

  const flushTokens = () => {
    if (pendingTokensRef.current.length === 0) return;
    const tokens = pendingTokensRef.current;
    pendingTokensRef.current = "";
    setStreamingText(prev => (prev ?? "") + tokens);
    rafRef.current = null;
  };

  const handleToken = (token: string) => {
    pendingTokensRef.current += token;
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(flushTokens);
    }
  };

  const finalizeStreaming = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    flushTokens();
  };

  const resetStreaming = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    pendingTokensRef.current = "";
    setStreamingText(null);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (localAIToastTimerRef.current !== null) {
        window.clearTimeout(localAIToastTimerRef.current);
        localAIToastTimerRef.current = null;
      }
      pendingTokensRef.current = "";
    };
  }, []);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [messages, streamingText]);

  useEffect(() => {
    if (!remoteApiEnabled()) return;
    const controller = new AbortController();
    void fetch(hbgApiUrl("/api/core/status"), {
      credentials: "include",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return null;
        return await response.json() as { success?: boolean; available?: boolean; model?: string };
      })
      .then((status) => {
        if (!status?.success) return;
        setRemoteAIStatus({
          available: status.available === true,
          model: typeof status.model === "string" ? status.model : "",
        });
      })
      .catch(() => {
        // Local commands remain available when the authenticated API is unreachable.
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let active = true;
    void loadSharedLearningProfile()
      .then((profile) => { if (active) learningProfileRef.current = profile; })
      .catch(() => undefined);
    hbgCore.init();
    setMessages(restoreChatHistory(hbgCore.recall<unknown>(CHAT_HISTORY_KEY)));
    setHistoryLoaded(true);
    const reminder = hbgCore.recall<number>("core.aiLocal.remindLaterUntil");
    setInstallReminderUntil(typeof reminder === "number" && reminder > Date.now() ? reminder : undefined);
    setInstallReminderChecked(true);
    setLocalAIStatus(getAIStatus());
    const initialMood = hbgCore.recall<MoodState>("core.mood");
    if (typeof initialMood === "string" && initialMood in MOOD_PROFILES) {
      setMood(initialMood);
    }
    const unsubscribeMemory = hbgCore.subscribeMemory(() => {
      setMemory(hbgCore.getMemorySnapshot());
      setMemoryPersistent(hbgCore.isMemoryPersistenceAvailable());
      const savedReminder = hbgCore.recall<number>("core.aiLocal.remindLaterUntil");
      setInstallReminderUntil(typeof savedReminder === "number" && savedReminder > Date.now() ? savedReminder : undefined);
      const savedMood = hbgCore.recall<MoodState>("core.mood");
      if (typeof savedMood === "string" && savedMood in MOOD_PROFILES) {
        setMood(savedMood);
      }
    });
    const unsubscribeActions = hbgCore.subscribeActions(setRegisteredActions);
    const unsubscribeModule = hbgCore.subscribe(setActiveNode);
    setMemory(hbgCore.getMemorySnapshot());
    setMemoryPersistent(hbgCore.isMemoryPersistenceAvailable());
    setRegisteredActions(hbgCore.getRegisteredActions());
    setActiveNode(hbgCore.getModule());
    return () => {
      active = false;
      unsubscribeMemory();
      unsubscribeActions();
      unsubscribeModule();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let savedMode = readLocalAIInstallRecord()?.mode;
      // Migration path: detect the GGUF already downloaded by the previous beta
      // even though that version did not persist an installation marker.
      if (!savedMode && await hasCachedWllamaModel()) savedMode = "light";
      if (!savedMode || cancelled) return;
      const onProgress = (progress: number, progressText: string) => {
        if (cancelled) return;
        setLocalAIStatus((previous) => ({ ...previous, state: progress >= 1 && /SmolLM2 CPU listo/i.test(progressText) ? "ready" : "loading", progress, progressText }));
      };
      setLocalAIStatus({
        ...getAIStatus(),
        state: "loading",
        progress: 0,
        progressText: "Recuperando la IA local instalada desde el almacenamiento del dispositivo…",
      });
      const requestedMode = savedMode === "light"
        ? "light"
        : savedMode === "complete"
          ? "complete"
          : undefined;
      try {
        const status = await initLocalAI(onProgress, undefined, requestedMode);
        // Do a real, small inference before telling the UI that the saved model is usable.
        const smokeTest = await askLocal("Responde únicamente con OK.", { maxTokens: 16, temperature: 0 });
        if (!smokeTest.trim()) throw new Error("El modelo está guardado, pero no pudo generar una respuesta de prueba.");
        if (cancelled) return;
        saveLocalAIInstallRecord(status);
        setLocalAIStatus(status);
      } catch (cause) {
        if (cancelled) return;
        const message = cause instanceof Error ? cause.message : "No se pudo recuperar la IA local instalada.";
        setLocalAIStatus({
          ...getAIStatus(),
          state: "error",
          progress: 0,
          progressText: "No se pudo recuperar la IA local instalada",
          error: message,
        });
        notifyLocalAI(message, "error");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (installReminderUntil === undefined) return;
    const remaining = installReminderUntil - Date.now();
    if (remaining <= 0) {
      setInstallReminderUntil(undefined);
      return;
    }
    const timeout = window.setTimeout(() => setInstallReminderUntil(undefined), remaining);
    return () => window.clearTimeout(timeout);
  }, [installReminderUntil]);

  useEffect(() => {
    const gpu = (navigator as Navigator & { gpu?: WebGpuNavigatorLike }).gpu;
    void checkWebGpuCompatibility(gpu).then(setLocalAICapability);
  }, []);

  const notifyLocalAI = (message: string, kind: "info" | "success" | "error" = "info") => {
    setLocalAIToast({ message, kind });
    if (localAIToastTimerRef.current !== null) window.clearTimeout(localAIToastTimerRef.current);
    localAIToastTimerRef.current = window.setTimeout(() => {
      setLocalAIToast(null);
      localAIToastTimerRef.current = null;
    }, 4200);
  };

  const handleInstallLocalAI = () => {
    setLocalAIStatus({
      state: "loading",
      modelId: getAIStatus().modelId,
      progress: 0,
      progressText: "Preparando motor IA local…",
    });
    const controller = new AbortController();
    localAIAbortRef.current = controller;
    notifyLocalAI("Preparando descarga de IA local…");
    const onProgress = (progress: number, progressText: string) => {
      setLocalAIStatus(prev => ({
        ...prev,
        state: progress >= 1 && /SmolLM2 CPU listo/i.test(progressText) ? "ready" : "loading",
        progress,
        progressText,
      }));
      notifyLocalAI(progressText);
    };
    const initialization = initLocalAI(onProgress, controller.signal);
    void initialization
      .then(async (status) => {
        const smokeTest = await askLocal("Responde únicamente con OK.", { maxTokens: 16, temperature: 0 });
        if (!smokeTest.trim()) throw new Error("La descarga terminó, pero la IA local no superó la prueba de respuesta.");
        const saved = saveLocalAIInstallRecord(status);
        localAIAbortRef.current = null;
        setLocalAIStatus(status);
        notifyLocalAI(
          saved
            ? "IA local instalada, verificada y guardada para próximos inicios."
            : "IA local lista, pero el navegador no permitió guardar el registro de instalación.",
          saved ? "success" : "error",
        );
      })
      .catch((cause) => {
        localAIAbortRef.current = null;
        clearLocalAIInstallRecord();
        const status = getAIStatus();
        const message = cause instanceof Error ? cause.message : status.error || "No se pudo preparar la IA local.";
        setLocalAIStatus({
          ...status,
          state: "error",
          progress: 0,
          progressText: "La IA local no superó la verificación de instalación",
          error: message,
        });
        notifyLocalAI(message, "error");
      });
  };

  const pauseLocalAIInstall = () => {
    if (pauseWllamaDownload()) {
      setLocalAIStatus((prev) => ({ ...prev, progressText: "Descarga pausada. Reanudar reiniciará la transferencia desde cero." }));
    }
  };

  const resumeLocalAIInstall = () => {
    if (resumeWllamaDownload()) {
      setLocalAIStatus((prev) => ({ ...prev, progress: 0, progressText: "Reanudando descarga desde cero…" }));
    }
  };

  const cancelLocalAIInstall = async () => {
    const downloadedMB = Math.round(localAIStatus.progress * 105);
    if (!window.confirm(`¿Eliminar ${downloadedMB} MB descargados?`)) return;
    await cancelWllamaDownload();
    clearLocalAIInstallRecord();
    localAIAbortRef.current = null;
    setLocalAIStatus({ state: "idle", modelId: getAIStatus().modelId, progress: 0, progressText: "IA local sin inicializar" });
    notifyLocalAI("Descarga cancelada. Se limpió el archivo de modelo local si estaba presente en OPFS.", "info");
  };

  // TODO: botón 'Instalar IA local' en Settings que resetee
  // core.aiLocal.remindLaterUntil.
  const rememberInstallLater = () => {
    const reminderUntil = Date.now() + 24 * 60 * 60 * 1000;
    hbgCore.remember("core.aiLocal.remindLaterUntil", reminderUntil);
    setInstallReminderUntil(reminderUntil);
  };

  const sendMessage = (text?: string) => {
    const input = text ?? chatInput.trim();
    if (!input || processing) return;
    const time = new Date().toLocaleTimeString("es-ES", { hour12: false, hour: "2-digit", minute: "2-digit" });
    const userMessage: ChatMessage = { from: "user", text: input, time };
    const moodSignal = inferExplicitUserMood(input);
    if (moodSignal) {
      hbgCore.setMoodContext({
        mood: moodSignal.mood,
        confidence: moodSignal.confidence,
        source: "conversation",
        musicIntentExplicit: hasExplicitMusicIntent(input),
      });
    }
    setMessages((prev) => [...prev, userMessage]);
    setChatInput("");
    if (inputRef.current) inputRef.current.style.height = "44px";
    setProcessing(true);

    void (async () => {
      let response = "";
      let executionSucceeded = false;
      let learningProfile = learningProfileRef.current;
      let learnableIntent: LearnableIntent | null = null;
      try {
        try {
          // Load once in the background; the first message waits for the profile if needed.
          if (!learningProfile) {
            learningProfile = await loadSharedLearningProfile();
            learningProfileRef.current = learningProfile;
          }
          // Chat and microphone share LINGUA and its confirmed, closed-set learned intents.
          const interpretation = interpretUtterance(input, learningProfile);
          learnableIntent = getLearnableIntent(interpretation.action.type);
          const action = interpretation.action;
          const resolveStandardResponse = () => resolveChatResponse({
            action,
            prompt: input,
            localStatus: localAIStatus.state,
            remoteAvailable: remoteApiEnabled() && remoteAIStatus.available,
            preferRemote: preferRemoteForSession,
            onLocalEcho: isLocalEcho,
            executeVoiceAction,
            askLocal,
            clarify: clarifyUtterance,
            requestRemote: async () => {
              return requestRemoteChat(
                hbgApiUrl("/api/core/chat"),
                buildRemoteConversation(messages, userMessage),
              );
            },
            streaming: {
              askLocalStream,
              onToken: handleToken,
              onReset: resetStreaming,
            },
          });

          // P1-B: when WebGPU is ready, let HBG Core request typed capability
          // tools. The CPU wllama path stays on the existing safe text/intent flow.
          if (
            action.type === "UNKNOWN" &&
            localAIStatus.state === "ready" &&
            localAIStatus.engine === "webllm" &&
            !preferRemoteForSession
          ) {
            resetStreaming();
            try {
              const generated = await askLocalStreamWithTools(
                input,
                handleToken,
                getCapabilitiesAsTools({ permittedOnly: true }),
              );
              if (generated.toolCalls.length > 0) {
                const outcomes: Awaited<ReturnType<typeof executeAIModelToolCall>>[] = [];
                for (const call of generated.toolCalls) {
                  outcomes.push(await executeAIModelToolCall(call, {
                    confirm: (message) => window.confirm(message),
                  }));
                }
                response = [
                  generated.text.trim(),
                  outcomes.map((outcome) => outcome.response).filter(Boolean).join("\n"),
                ].filter(Boolean).join("\n\n");
                executionSucceeded = outcomes.every((outcome) => outcome.success);
              } else if (generated.text.trim() && !isLocalEcho(generated.text)) {
                response = generated.text.trim();
                executionSucceeded = true;
              } else {
                resetStreaming();
                response = await resolveStandardResponse();
                executionSucceeded = true;
              }
            } catch {
              // Unsupported model tool-calling or a stream failure falls back to
              // the established LINGUA/local/remote response path.
              resetStreaming();
              response = await resolveStandardResponse();
              executionSucceeded = true;
            }
          } else {
            response = await resolveStandardResponse();
            executionSucceeded = true;
          }
        } catch (cause) {
          response = cause instanceof Error ? cause.message : "No se pudo procesar la solicitud.";
        } finally {
          if (executionSucceeded) finalizeStreaming();
          else resetStreaming();
        }

        // Exceptions never teach; the helper also rejects known failure responses.
        if (executionSucceeded && learnableIntent && learningProfile) {
          try {
            const updated = applyLearningIfEligible({
              recognizedText: input,
              intent: learnableIntent,
              response,
              profile: learningProfile,
            });
            if (updated) learningProfileRef.current = updated;
          } catch {
            // A learning-storage problem must never replace a completed chat response.
          }
        }

        const responseTime = new Date().toLocaleTimeString("es-ES", { hour12: false, hour: "2-digit", minute: "2-digit" });
        const coreMessage: ChatMessage = { from: "core", text: response, time: responseTime };
        // TODO (tradeoff Variante C): si la app se cierra durante la generación,
        // el turno en curso no se persiste y se pierde.
        persistCompletedChatTurn(
          messages,
          userMessage,
          coreMessage,
          setMessages,
          (key, value) => hbgCore.remember(key, value),
        );
      } finally {
        resetStreaming();
        setProcessing(false);
      }
    })();
  };

  const saveMemory = () => {
    const key = memoryKey.trim();
    const value = memoryValue.trim();
    if (!key || !value || key.length > 100) return;
    hbgCore.remember(key, value);
    setMemoryKey("");
    setMemoryValue("");
  };

  const exportCoreBackup = () => {
    const data = {
      format: "hbg-core-memory-v1",
      exportedAt: new Date().toISOString(),
      activeModule: hbgCore.getModule(),
      memory: hbgCore.getMemorySnapshot(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "hbg-core-memory.json";
    anchor.click();
    URL.revokeObjectURL(url);
    setSyncMsg("Respaldo de memoria HBG CORE exportado.");
  };

  const restoreCoreBackup = async (file?: File) => {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed) ||
        !("format" in parsed) ||
        parsed.format !== "hbg-core-memory-v1" ||
        !("memory" in parsed) ||
        typeof parsed.memory !== "object" ||
        parsed.memory === null ||
        Array.isArray(parsed.memory)
      ) {
        throw new Error("El archivo no es un respaldo válido de HBG CORE.");
      }
      const entries = Object.entries(parsed.memory);
      if (entries.length > 500 || entries.some(([key]) => !key.trim() || key.length > 100)) {
        throw new Error("El respaldo supera los límites permitidos.");
      }
      if (!window.confirm("¿Reemplazar la memoria local de HBG CORE con este respaldo?")) return;
      hbgCore.clearMemory();
      entries.forEach(([key, value]) => hbgCore.remember(key, value));
      setSyncMsg(`Memoria restaurada: ${entries.length} registros.`);
    } catch (cause) {
      setSyncMsg(cause instanceof Error ? cause.message : "No se pudo restaurar la memoria.");
    } finally {
      if (memoryFileRef.current) memoryFileRef.current.value = "";
    }
  };

  const configureDeviceSync = (enabled: boolean) => {
    if (enabled && !window.confirm(
      "Activar sincronización enviará la memoria de HBG CORE a tu cuenta HBG mediante la API autenticada. " +
      "Solo se sincroniza memoria HBG CORE (máx. 256 KB); no se envían archivos de INSTINTO, música ni modelos locales. ¿Continuar?",
    )) return;
    const result = hbgCore.setDeviceSyncEnabled(enabled);
    if (!result.ok) {
      setSyncMsg(result.reason === "not-configured"
        ? "Sincronización no habilitada en este build: requiere VITE_HBG_API_ENABLED=true y VITE_HBG_DEVICE_SYNC_ENABLED=true."
        : "No se pudo guardar el consentimiento local. La sincronización sigue desactivada.");
      return;
    }
    setSyncMsg(enabled
      ? "Consentimiento guardado. HBG CORE intentará sincronizar con tu sesión autenticada."
      : "Sincronización desactivada. Los datos remotos existentes no se borran.");
  };

  const syncCoreNow = async () => {
    const result = await hbgCore.syncMemoryAcrossDevices();
    if (!result.ok) {
      const messages: Record<string, string> = {
        unavailable: "Sincronización no disponible en este build.",
        disabled: "Activa primero la sincronización entre dispositivos.",
        "authentication-required": "Inicia sesión en HBG para sincronizar tu memoria.",
        offline: "Sin conexión. Tu memoria local permanece intacta.",
        "blocked-sensitive-data": "Sincronización bloqueada: hay una clave de memoria con nombre sensible.",
        error: "No se pudo sincronizar. Tu memoria local permanece intacta.",
        idle: "Sincronización pendiente.",
        syncing: "Sincronización en curso.",
        synced: "Memoria sincronizada.",
      };
      setSyncMsg(messages[result.status] ?? "No se pudo sincronizar. La memoria local permanece intacta.");
    } else {
      setSyncMsg("Memoria HBG CORE sincronizada.");
    }
  };

  const applyMood = async (nextMood: MoodState) => {
    setMood(nextMood);
    hbgCore.setMoodContext({ mood: nextMood, confidence: 1, source: "manual", musicIntentExplicit: false });
    const result = await hbgCore.dispatchAction(
      "music.mood",
      { mode: MOOD_TO_MUSIC[nextMood] },
      { timeoutMs: 3000 },
    );
    setSyncMsg(
      result.success
        ? `Modo ${MOOD_PROFILES[nextMood].label} aplicado en VIBRA.`
        : `Modo guardado en CORE; VIBRA no confirmó el cambio: ${result.error ?? "sin respuesta"}.`,
    );
  };

  const QUICK_CMDS = ["reproduce música relajante", "abre Instinto", "capacidades", "activa modo fiesta"];

  const NAV_ITEMS: { id: ViewMode; label: string; icon: string }[] = [
    { id: "core", label: "CORE IA", icon: "◈" },
    { id: "memoria", label: "MEMORIA", icon: "▣" },
    { id: "mood", label: "MOOD", icon: "◆" },
    { id: "recomendaciones", label: "RECOMENDACIONES", icon: "◎" },
    { id: "nodos", label: "NODOS", icon: "⬡" },
    { id: "sincronizacion", label: "SINCRONIZACIÓN", icon: "⟳" },
    { id: "universo", label: "UNIVERSO HBG", icon: "⬢" },
  ];

  return (
    <div className={view === "core" ? "hbg-core-module hbg-core-module-chat" : "hbg-core-module"}>
      <div className="mod-header" style={{ "--mod-color": "var(--neon-purple)" } as React.CSSProperties}>
        <span className="mod-icon">◈</span>
        <div className="mod-title-group">
          <div className="mod-title">HBG CORE</div>
          <div className="mod-subtitle">// orquestación local — comandos, memoria y módulos conectados</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center" }}>
          <span className="hbg-badge" role="status">
            {getAIStatusLabel(
              localAIStatus.state,
              remoteApiEnabled() && remoteAIStatus.available,
              remoteAIStatus.model,
              localAIStatus.engine,
              localAIStatus.model ?? localAIStatus.modelId,
              preferRemoteForSession,
            )}
          </span>
          {localAIStatus.state === "loading" && <span className="hbg-badge" role="status">{Math.round(localAIStatus.progress * 100)}%</span>}
          <span className="hbg-badge" style={{ background: `${moodProfile.color}15`, borderColor: `${moodProfile.color}50`, color: moodProfile.color }}>
            {moodProfile.icon} {moodProfile.label}
          </span>
        </div>
      </div>

      {/* Sub-nav */}
      <div className="hbg-core-subnav" style={{ display: "flex", gap: 2, marginBottom: 8, background: "var(--bg-deep)", padding: 4, borderRadius: 4, border: "1px solid var(--border-dim)", flexWrap: "wrap" }}>
        {NAV_ITEMS.map((n) => (
          <button key={n.id} onClick={() => setView(n.id)}
            style={{ flex: 1, minWidth: 70, padding: "7px 4px", fontFamily: "var(--font-mono)", fontSize: 8, letterSpacing: "0.06em", background: view === n.id ? "rgba(124,77,255,0.15)" : "transparent", border: `1px solid ${view === n.id ? "var(--neon-purple)" : "transparent"}`, borderRadius: 3, color: view === n.id ? "var(--neon-purple)" : "var(--text-muted)", cursor: "pointer", boxShadow: view === n.id ? "0 0 10px rgba(124,77,255,0.2)" : "none", transition: "all 0.15s" }}>
            {n.label}
          </button>
        ))}
      </div>

      {/* CORE IA — Chat */}
      {view === "core" && (
        <div className="hbg-core-chat">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
            <div className="section-title hbg-core-chat-status" style={{ marginBottom: 0 }}>
              // HBG CORE — {getAIStatusLabel(localAIStatus.state, remoteApiEnabled() && remoteAIStatus.available, remoteAIStatus.model, localAIStatus.engine, localAIStatus.model ?? localAIStatus.modelId, preferRemoteForSession)}
            </div>
            <Button
              size="sm"
              variant="ghost"
              // TODO: test de disabled del botón durante processing (requiere montaje React).
              disabled={!historyLoaded || processing}
              onClick={() => clearChatHistory(
                (key) => hbgCore.forgetMemory(key),
                setMessages,
                createWelcomeMessage(),
              )}
            >
              Borrar historial
            </Button>
          </div>
          {shouldShowInstallBanner(localAIStatus.state, installReminderChecked ? installReminderUntil : undefined) && (
            <details className="hbg-ai-optional-setup">
              <summary>Motor generativo opcional · preparar solo si lo necesitas</summary>
              <div className="hbg-ai-optional-setup-copy">
                Las órdenes locales, navegación y controles de HBG CORE están disponibles sin descargar un modelo. La generación abierta se prepara únicamente cuando tú la solicitas.
                <button type="button" className="hbg-btn hbg-btn-ghost" onClick={handleInstallLocalAI} disabled={localAIStatus.state === "loading"}>Preparar motor generativo</button>
                <button type="button" className="hbg-btn hbg-btn-ghost" onClick={rememberInstallLater}>Recordar más tarde</button>
              </div>
            </details>
          )}
          {localAIStatus.state === "ready" && localAIStatus.engine === "wllama" && (
            <div className="hbg-ai-ready-pill" role="status">● IA LOCAL ACTIVA · CPU <span>Generación puede ser lenta en este dispositivo.</span></div>
          )}
          {localAIStatus.state === "loading" && (
            <div className="hbg-ai-progress-banner" role="status" aria-live="polite">
              <div className="hbg-ai-progress-top">
                <strong>{localAIStatus.progressText.startsWith("Descarga pausada") ? "Descarga pausada" : localAIStatus.progress > 0 ? "Descargando IA local" : "Preparando motor IA local"}</strong>
                <span>{Math.round(localAIStatus.progress * 100)}%</span>
              </div>
              <progress className="hbg-ai-progress-bar" value={localAIStatus.progress} max={1} aria-label="Progreso de descarga de IA local" title={localAIStatus.progressText} />
              <div className="hbg-ai-progress-bottom">
                <span className="hbg-ai-progress-detail">{localAIStatus.progressText}</span>
                {localAICapability !== null && !localAICapability.supported && (
                  <>
                    {localAIStatus.progressText.startsWith("Descarga pausada")
                      ? <button type="button" className="hbg-btn hbg-btn-ghost" onClick={resumeLocalAIInstall}>Reanudar</button>
                      : <button type="button" className="hbg-btn hbg-btn-ghost" onClick={pauseLocalAIInstall}>Pausar</button>}
                    <button type="button" className="hbg-btn hbg-btn-ghost hbg-ai-cancel" onClick={() => void cancelLocalAIInstall()}>Cancelar</button>
                  </>
                )}
                {localAICapability?.supported && <span className="hbg-ai-progress-detail">El motor WebGPU no expone pausa/reanudación durante la descarga.</span>}
              </div>
            </div>
          )}
          {localAIStatus.state === "error" && (
            <Alert className="hbg-ai-error-banner" variant="destructive" style={{ marginBottom: 10 }}>
              <AlertTitle>No se pudo preparar IA local</AlertTitle>
              <AlertDescription>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  <Button size="sm" variant="outline" onClick={handleInstallLocalAI}>Reintentar</Button>
                  {remoteApiEnabled() && remoteAIStatus.available && (
                    preferRemoteForSession
                      ? <span role="status" style={{ fontSize: 11 }}>Preferencia Gemini activa para esta sesión.</span>
                      : <Button size="sm" variant="secondary" onClick={() => setPreferRemoteForSession(true)}>Usar Gemini</Button>
                  )}
                </div>
                {localAIStatus.error && (
                  <p style={{ marginTop: 8 }}>
                    {localAIStatus.error}
                  </p>
                )}
              </AlertDescription>
            </Alert>
          )}
          {remoteApiEnabled() && remoteAIStatus.available && (
            <div role="status" className="hbg-card" style={{ marginBottom: 10, fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <span>Las acciones reconocidas y las consultas se resuelven localmente cuando el motor está listo. Gemini queda como respaldo si la IA local no está disponible, o puede activarse para esta sesión.</span>
              {localAIStatus.state === "ready" && (
                <Button size="sm" variant="ghost" onClick={() => setPreferRemoteForSession((current) => !current)}>
                  {preferRemoteForSession ? "Usar IA local" : "Usar Gemini"}
                </Button>
              )}
            </div>
          )}
          {/* No mostrar welcome ni controles hasta terminar la restauración síncrona del historial. */}
          {historyLoaded && (
            <>
          <div
            ref={chatRef}
            className="hbg-core-chat-messages"
            style={{ height: "auto", minHeight: 0, flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 12, padding: "8px 0", marginBottom: 8 }}
          >
            {messages.map((msg, i) => (
              <div key={i} style={{ display: "flex", flexDirection: msg.from === "user" ? "row-reverse" : "row", gap: 10, alignItems: "flex-end" }}>
                {msg.from === "core" && (
                  <div style={{ width: 28, height: 28, borderRadius: "50%", background: "rgba(124,77,255,0.2)", border: "1px solid var(--neon-purple)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, flexShrink: 0 }}>◈</div>
                )}
                <div
                  style={{
                    maxWidth: "70%", padding: "9px 14px", borderRadius: msg.from === "user" ? "10px 10px 2px 10px" : "2px 10px 10px 10px",
                    background: msg.from === "user" ? "rgba(0,229,255,0.1)" : "rgba(124,77,255,0.12)",
                    border: `1px solid ${msg.from === "user" ? "rgba(0,229,255,0.25)" : "rgba(124,77,255,0.25)"}`,
                    fontFamily: "var(--font-ui)", fontSize: 13, color: "var(--text-primary)", lineHeight: 1.6,
                  }}
                >
                  {msg.from === "core" && (
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 8, color: "var(--neon-purple)", marginBottom: 4, letterSpacing: "0.1em" }}>HBG CORE</div>
                  )}
                  {msg.text}
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 8, color: "var(--text-muted)", marginTop: 4, textAlign: "right" }}>{msg.time}</div>
                </div>
              </div>
            ))}
            {streamingText !== null && (
              <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
                <div style={{ width: 28, height: 28, borderRadius: "50%", background: "rgba(124,77,255,0.2)", border: "1px solid var(--neon-purple)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, flexShrink: 0 }}>
                  ◈
                </div>
                <div
                  style={{
                    maxWidth: "70%",
                    padding: "9px 14px",
                    borderRadius: "2px 10px 10px 10px",
                    background: "rgba(124,77,255,0.12)",
                    border: "1px solid rgba(124,77,255,0.25)",
                    fontFamily: "var(--font-ui)",
                    fontSize: 13,
                    color: "var(--text-primary)",
                    lineHeight: 1.6,
                  }}
                >
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 8, color: "var(--neon-purple)", marginBottom: 4, letterSpacing: "0.1em" }}>
                    HBG CORE
                  </div>
                  {streamingText}
                </div>
              </div>
            )}
          </div>

          {/* Quick commands */}
          <div className="hbg-core-quick-commands" style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            {QUICK_CMDS.map((cmd) => (
              <button key={cmd} className="hbg-badge" style={{ cursor: "pointer", fontFamily: "var(--font-mono)", fontSize: 9, padding: "5px 10px" }} onClick={() => sendMessage(cmd)}>
                {cmd}
              </button>
            ))}
          </div>

          <div className="hbg-core-chat-input" style={{ display: "flex", gap: 8 }}>
            <textarea
              ref={inputRef}
              className="hbg-input hbg-core-composer-field"
              aria-label="Mensaje para HBG CORE"
              placeholder={pttVoice.supported ? "Escribe o mantén 3 s para hablar..." : "Escribe a HBG CORE..."}
              value={chatInput}
              rows={1}
              onChange={(event) => {
                setChatInput(event.target.value);
                event.currentTarget.style.height = "auto";
                event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 116)}px`;
              }}
              onPointerDown={(event) => { if (event.button === 0) beginPttHold(); }}
              onPointerUp={finishPttHold}
              onPointerLeave={finishPttHold}
              onPointerCancel={finishPttHold}
              onContextMenu={(event) => { if (pttActiveRef.current) event.preventDefault(); }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage();
                }
              }}
              style={{ flex: 1, minWidth: 0, resize: "none", overflowY: "auto" }}
            />
            <button className="hbg-btn hbg-btn-primary hbg-core-send" onClick={() => sendMessage()} disabled={!chatInput.trim() || processing}>{processing ? "PROCESANDO..." : "ENVIAR"}</button>
          </div>
            </>
          )}
          {localAIToast && (
            <div className={`hbg-local-ai-toast is-${localAIToast.kind}`} role="status" aria-live="polite">
              <span aria-hidden="true">{localAIToast.kind === "success" ? "✓" : localAIToast.kind === "error" ? "!" : "◎"}</span>
              {localAIToast.message}
            </div>
          )}
        </div>
      )}

      {/* MEMORIA */}
      {view === "memoria" && (
        <div>
          <div className="section-title">// memory core — recuerdos locales reales</div>
          <div role="status" className="hbg-card" style={{ marginBottom: 12, fontFamily: "var(--font-mono)", fontSize: 10, color: memoryPersistent ? "var(--neon-green)" : "var(--neon-pink)" }}>
            {memoryPersistent
              ? "Persistencia local disponible en este navegador."
              : "Almacenamiento persistente no disponible; los recuerdos solo duran esta sesión."}
          </div>
          <div className="hbg-card" style={{ marginBottom: 12 }}>
            <input
              className="hbg-input"
              placeholder="Clave del recuerdo..."
              value={memoryKey}
              maxLength={100}
              onChange={(event) => setMemoryKey(event.target.value)}
              style={{ marginBottom: 8 }}
            />
            <textarea
              className="hbg-input hbg-textarea"
              placeholder="Contenido del recuerdo..."
              value={memoryValue}
              maxLength={4000}
              rows={3}
              onChange={(event) => setMemoryValue(event.target.value)}
              style={{ marginBottom: 8 }}
            />
            <button className="hbg-btn hbg-btn-primary" disabled={!memoryKey.trim() || !memoryValue.trim()} onClick={saveMemory}>
              + GUARDAR RECUERDO
            </button>
          </div>
          {memoryEntries.length === 0 ? (
            <div className="hbg-card" style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 10 }}>
              // La memoria está vacía. Los datos aparecerán aquí cuando los guardes.
            </div>
          ) : (
            <div className="hbg-list" style={{ gap: 8 }}>
              {memoryEntries.map(([key, value], index) => (
                <div key={key} className="hbg-card" style={{ padding: "12px 16px", borderColor: `${MEMORY_COLORS[index % MEMORY_COLORS.length]}20` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)" }}>{key}</span>
                    <button className="hbg-btn hbg-btn-danger" style={{ padding: "3px 7px", fontSize: 8 }} onClick={() => hbgCore.forgetMemory(key)}>OLVIDAR</button>
                  </div>
                  <div style={{ fontFamily: "var(--font-ui)", fontSize: 13, color: MEMORY_COLORS[index % MEMORY_COLORS.length], marginTop: 4, overflowWrap: "anywhere" }}>
                    {typeof value === "string" ? value : JSON.stringify(value)}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
            <button className="hbg-btn hbg-btn-ghost" style={{ flex: 1, justifyContent: "center" }} onClick={exportCoreBackup}>↓ EXPORTAR MEMORIA</button>
            <button className="hbg-btn hbg-btn-ghost" style={{ flex: 1, justifyContent: "center" }} onClick={() => memoryFileRef.current?.click()}>♻ RESTAURAR BACKUP</button>
            <input ref={memoryFileRef} type="file" accept=".json,application/json" style={{ display: "none" }} onChange={(event) => void restoreCoreBackup(event.target.files?.[0])} />
          </div>
        </div>
      )}

      {/* MOOD CORE */}
      {view === "mood" && (
        <div>
          <div className="section-title">// mood core — estado emocional activo</div>
          <div className="hbg-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginBottom: 20 }}>
            {(Object.entries(MOOD_PROFILES) as [MoodState, typeof MOOD_PROFILES[MoodState]][]).map(([key, p]) => (
              <button
                key={key}
                className="hbg-card"
                style={{ cursor: "pointer", textAlign: "left", padding: "12px 14px", border: `1px solid ${mood === key ? p.color : "var(--border-dim)"}`, background: mood === key ? `${p.color}10` : "var(--bg-card)", boxShadow: mood === key ? `0 0 16px ${p.color}25` : "none" }}
                onClick={() => void applyMood(key)}
              >
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 4 }}>
                  <span style={{ fontSize: 16, color: p.color, filter: mood === key ? `drop-shadow(0 0 6px ${p.color})` : "none" }}>{p.icon}</span>
                  <span style={{ fontFamily: "var(--font-display)", fontSize: 9, fontWeight: 700, letterSpacing: "0.1em", color: mood === key ? p.color : "var(--text-secondary)" }}>{p.label}</span>
                </div>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)" }}>{p.bpm} BPM</div>
              </button>
            ))}
          </div>
          <div className="hbg-card hbg-card-accent" style={{ "--card-color": moodProfile.color } as React.CSSProperties}>
            <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
              <span style={{ fontSize: 40, color: moodProfile.color, filter: `drop-shadow(0 0 12px ${moodProfile.color})` }}>{moodProfile.icon}</span>
              <div>
                <div style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 900, color: moodProfile.color, letterSpacing: "0.1em" }}>{moodProfile.label}</div>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>BPM sugerido: {moodProfile.bpm}</div>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-muted)" }}>Paleta visual: {moodProfile.palette}</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              <button className="hbg-btn hbg-btn-ghost" onClick={() => void applyMood(mood)}>◉ APLICAR EN VIBRA</button>
              <button className="hbg-btn hbg-btn-ghost" onClick={() => hbgCore.setModule("instinto")}>⬡ ABRIR INSTINTO</button>
            </div>
          </div>
        </div>
      )}

      {/* RECOMENDACIONES */}
      {view === "recomendaciones" && (
        <div>
          <div className="section-title">// estado real de capacidades y memoria</div>
          <div className="hbg-list" style={{ gap: 10 }}>
            {recommendations.map((rec, i) => (
              <div key={i} className="hbg-card hbg-card-accent" style={{ "--card-color": rec.color } as React.CSSProperties}>
                <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <span style={{ fontSize: 22, color: rec.color, filter: `drop-shadow(0 0 8px ${rec.color})`, flexShrink: 0 }}>{rec.icon}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: rec.color, marginBottom: 4, letterSpacing: "0.1em" }}>{rec.type.toUpperCase()}</div>
                    <div style={{ fontFamily: "var(--font-ui)", fontSize: 13, color: "var(--text-primary)", lineHeight: 1.5 }}>{rec.text}</div>
                  </div>
                  <button className="hbg-btn hbg-btn-ghost" style={{ padding: "5px 10px", fontSize: 9, flexShrink: 0 }} onClick={() => setView(rec.type === "MEMORIA" ? "memoria" : "nodos")}>VER</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* NODOS */}
      {view === "nodos" && (
        <div>
          <div className="section-title">// estado de módulos — bus local</div>
          <div className="hbg-grid hbg-grid-4" style={{ gap: 10, marginBottom: 20 }}>
            {MODULES.filter((module) => module.id !== "terminador").map((module) => {
              const active = activeNode === module.id;
              const actionCount = module.id === "vibra"
                ? registeredActions.filter((name) => name.startsWith("music.")).length
                : 0;
              const detail = module.id === "vibra"
                ? `${actionCount} acciones musicales registradas`
                : active
                  ? "Módulo seleccionado"
                  : "Disponible; sin telemetría propia";
              return (
                <button
                  key={module.id}
                  className="hbg-card hbg-card-accent"
                  style={{ "--card-color": active ? module.color : "var(--text-muted)", textAlign: "left", cursor: "pointer" } as React.CSSProperties}
                  onClick={() => hbgCore.setModule(module.id)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: active ? module.color : "var(--text-muted)" }} />
                    <span style={{ fontFamily: "var(--font-display)", fontSize: 9, fontWeight: 700, letterSpacing: "0.12em", color: active ? module.color : "var(--text-muted)" }}>{module.label}</span>
                  </div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)" }}>{detail}</div>
                  <span className="hbg-badge" style={{ marginTop: 8, display: "inline-flex", background: active ? `${module.color}12` : "rgba(255,255,255,0.04)", borderColor: active ? `${module.color}40` : "var(--border-dim)", color: active ? module.color : "var(--text-muted)" }}>
                    {active ? "SELECCIONADO" : "DISPONIBLE"}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="hbg-card" style={{ fontFamily: "var(--font-mono)", fontSize: 10, lineHeight: 1.9, overflowWrap: "anywhere" }}>
            <div style={{ color: "var(--text-muted)", marginBottom: 4 }}>ACCIONES REGISTRADAS EN HBG CORE</div>
            {registeredActions.length ? registeredActions.join(" · ") : "Ninguna acción registrada en este momento."}
          </div>
        </div>
      )}

      {/* SINCRONIZACIÓN */}
      {view === "sincronizacion" && (
        <div>
          <div className="section-title">// respaldo de memoria HBG CORE</div>
          <div className="hbg-grid hbg-grid-2" style={{ gap: 12 }}>
            <div className="hbg-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button className="hbg-btn hbg-btn-success w-full" onClick={exportCoreBackup}>↓ EXPORTAR MEMORIA CORE</button>
              <button className="hbg-btn hbg-btn-ghost w-full" onClick={() => memoryFileRef.current?.click()}>♻ RESTAURAR MEMORIA CORE</button>
              <input ref={memoryFileRef} type="file" accept=".json,application/json" style={{ display: "none" }} onChange={(event) => void restoreCoreBackup(event.target.files?.[0])} />
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)" }}>
                Solo se sincroniza la memoria versionada de HBG CORE. Requiere sesión autenticada. INSTINTO (IndexedDB), archivos de audio, bibliotecas musicales y modelos IA permanecen locales. Desactivar no borra la copia remota.
              </div>
              <button
                className={deviceSyncState.enabled ? "hbg-btn hbg-btn-ghost w-full" : "hbg-btn hbg-btn-success w-full"}
                disabled={!deviceSyncState.available}
                onClick={() => configureDeviceSync(!deviceSyncState.enabled)}
              >
                {deviceSyncState.enabled ? "DESACTIVAR SINCRONIZACIÓN" : "ACTIVAR SINCRONIZACIÓN ENTRE DISPOSITIVOS"}
              </button>
              <button
                className="hbg-btn hbg-btn-ghost w-full"
                disabled={!deviceSyncState.available || !deviceSyncState.enabled || deviceSyncState.status === "syncing"}
                onClick={() => void syncCoreNow()}
              >
                ⟳ SINCRONIZAR AHORA
              </button>
            </div>
            <div className="hbg-card">
              <div className="section-title">// estado del respaldo</div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-secondary)" }}>
                Registros de memoria: {memoryEntries.length}
                {"\n"}Módulo activo: {hbgCore.getModuleConfig(activeNode).label}
                {"\n"}Acciones registradas: {registeredActions.length}
                {"\n"}Estado de sincronización: {
                  !deviceSyncState.available ? "NO HABILITADA EN ESTE BUILD" :
                  !deviceSyncState.enabled ? "DESACTIVADA" :
                  deviceSyncState.status === "syncing" ? "SINCRONIZANDO" :
                  deviceSyncState.status === "synced" ? "SINCRONIZADA" :
                  deviceSyncState.status === "authentication-required" ? "INICIA SESIÓN" :
                  deviceSyncState.status === "offline" ? "SIN CONEXIÓN" :
                  deviceSyncState.status === "blocked-sensitive-data" ? "CLAVE SENSIBLE DETECTADA" :
                  deviceSyncState.status === "error" ? "ERROR · DATOS LOCALES CONSERVADOS" : "ACTIVADA · PENDIENTE"
                }
                {deviceSyncState.lastSyncedAt ? "\nÚltima sincronización: " + new Date(deviceSyncState.lastSyncedAt).toLocaleString("es-ES") : ""}
              </div>
              {syncMsg && <div role="status" style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: syncMsg.startsWith("No se pudo") || syncMsg.startsWith("El archivo") ? "var(--neon-pink)" : "var(--neon-green)", marginTop: 8 }}>{syncMsg}</div>}
            </div>
          </div>
        </div>
      )}

      {/* UNIVERSO HBG */}
      {view === "universo" && (
        <UniversoScreen currentApp="universo" appColor="var(--neon-purple)" mood={mood} />
      )}
    </div>
  );
}