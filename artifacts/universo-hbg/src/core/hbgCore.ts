import { HBGContextStore } from "./context.ts";
import { HBGEventBus, type HBGEventSubscriber } from "./eventBus.ts";
import { HBGError } from "./errors.ts";
import { getHBGCoreIdentity } from "./identity.ts";
import { HBGMemoryStore, type HBGDeviceSyncSubscriber } from "./memory.ts";
import { HBGRequestProcessor } from "./requestProcessor.ts";
import { HBGCapabilityRegistry } from "./capabilities.ts";
import { isHBGActionName } from "./types.ts";
import type { HBGUserMood } from "./moodEngine";
import type {
  HBGActionContext,
  HBGActionHandler,
  HBGActionName,
  HBGActionResult,
  HBGActionRouter,
  HBGContextSubscriber,
  HBGWorkflowContext,
  HBGWorkflowStep,
  HBGWorkflowResult,
  HBGWorkflowOptions,
  HBGDispatchOptions,
  HBGMemorySubscriber,
  HBGModuleCapability,
  HBGActionDiagnostic,
  HBGPlayerState,
  HBGPlayerStateSubscriber,
  HBGPendingRequest,
  HBGCoreIdentity,
  ModuleConfig,
  ModuleId,
} from "./types";

export type {
  HBGActionContext,
  HBGActionHandler,
  HBGActionName,
  HBGActionResult,
  HBGActionRouter,
  HBGDispatchOptions,
  HBGWorkflowContext,
  HBGWorkflowStep,
  HBGWorkflowResult,
  HBGWorkflowOptions,
  HBGModuleCapability,
  HBGActionDiagnostic,
  HBGPlayerState,
  HBGPendingRequest,
  HBGCoreIdentity,
  ModuleConfig,
  ModuleId,
} from "./types";

export const MODULES: ModuleConfig[] = [
  {
    id: "universo",
    label: "UNIVERSO",
    icon: "◈",
    description: "Centro de control del ecosistema HBG",
    color: "#7C4DFF",
  },
  {
    id: "instinto",
    label: "INSTINTO",
    icon: "⬡",
    description: "Módulo de notas y creatividad",
    color: "#00E5FF",
  },
  {
    id: "vibra",
    label: "VIBRA PRO",
    icon: "◉",
    description: "Motor de audio y estados de ánimo",
    color: "#FF4081",
  },
  {
    id: "autodj",
    label: "AUTO DJ",
    icon: "♛",
    description: "Mezcla y continuidad musical",
    color: "#22D3EE",
  },
  {
    id: "profile",
    label: "PERFIL",
    icon: "🐺",
    description: "Tu identidad y evolución HBG",
    color: "#A78BFA",
  },
  {
    id: "dna",
    label: "ADN DIGITAL",
    icon: "⌘",
    description: "Tu perfil creativo y musical",
    color: "#D946EF",
  },
  {
    id: "restaurant",
    label: "QR RESTAURANT",
    icon: "▦",
    description: "Menú, mesas y pedidos locales por QR",
    color: "#22D3EE",
  },
  {
    id: "terminador",
    label: "TERMINADOR",
    icon: "⬢",
    description: "Agente de automatización del sistema",
    color: "#69FF47",
  },
];

export interface HBGCoreMoodContext {
  mood: HBGUserMood;
  confidence: number;
  source: "manual" | "conversation" | "ambient";
  musicIntentExplicit: boolean;
  updatedAt?: number;
}

export interface HBGPartyAmbientContext {
  level: "quiet" | "normal" | "lively" | "loud";
  energy: number;
  confidence: number;
  source: "local-microphone";
  sampledAt: number;
}

export const HBG_CORE_EVENTS = {
  ACTION_REQUESTED: "hbg_core.action_requested",
  ACTION_SUCCEEDED: "hbg_core.action_succeeded",
  ACTION_FAILED: "hbg_core.action_failed",
  WORKFLOW_REQUESTED: "hbg_core.workflow_requested",
  WORKFLOW_SUCCEEDED: "hbg_core.workflow_succeeded",
  WORKFLOW_FAILED: "hbg_core.workflow_failed",
  MOOD_CHANGED: "hbg_core.mood_changed",
  AMBIENT_CHANGED: "hbg_core.ambient_changed",
} as const;

export interface HBGActionLifecycleEvent {
  action: HBGActionName;
  requestId?: string;
  code?: string;
}

type ModuleSubscriber = (module: ModuleId) => void;
const STORAGE_KEY = "hbg_active_module";
const VALID_CORE_MOODS = new Set([
  "relajado",
  "feliz",
  "nostalgico",
  "triste",
  "energia",
  "enfocado",
  "creativo",
  "neutral",
]);
const VALID_MODULES = new Set<ModuleId>([
  "universo",
  "instinto",
  "vibra",
  "autodj",
  "profile",
  "dna",
  "restaurant",
  "terminador",
]);

function isModuleId(value: string): value is ModuleId {
  return VALID_MODULES.has(value as ModuleId);
}

function readStoredModule(): ModuleId | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored && isModuleId(stored) ? stored : null;
  } catch {
    return null;
  }
}

function storeModule(module: ModuleId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, module);
  } catch {
    // Navigation remains functional when browser storage is unavailable.
  }
}

function isValidPlayerState(state: HBGPlayerState): boolean {
  return (
    state !== null &&
    typeof state === "object" &&
    (state.trackId === null ||
      (typeof state.trackId === "string" && state.trackId.trim().length > 0)) &&
    typeof state.isPlaying === "boolean" &&
    Number.isFinite(state.volume) &&
    state.volume >= 0 &&
    state.volume <= 100
  );
}

export class HBGCore implements HBGActionRouter {
  private activeModule: ModuleId = "universo";
  private initialized = false;
  private readonly moduleSubscribers = new Set<ModuleSubscriber>();
  private readonly context = new HBGContextStore();
  private readonly memory = new HBGMemoryStore();
  private readonly requestProcessor = new HBGRequestProcessor();
  private readonly capabilities = new HBGCapabilityRegistry();
  private readonly events = new HBGEventBus();
  private playerState: HBGPlayerState | null = null;
  private readonly playerStateSubscribers = new Set<HBGPlayerStateSubscriber>();

  init(): void {
    if (this.initialized) return;
    this.activeModule = readStoredModule() ?? "universo";
    this.memory.init();
    this.initialized = true;
  }

  getIdentity(): HBGCoreIdentity {
    return getHBGCoreIdentity();
  }

  getModule(): ModuleId {
    return this.activeModule;
  }

  setModule(module: ModuleId): void {
    if (!isModuleId(module)) {
      throw new HBGError("INVALID_MODULE", `Módulo HBG no válido: ${module}`);
    }
    if (this.activeModule === module) {
      // A repeated navigation request still matters to the shell: the user may
      // have reopened the mobile menu while this module remained selected.
      this.moduleSubscribers.forEach((subscriber) => subscriber(module));
      return;
    }
    this.activeModule = module;
    storeModule(module);
    this.moduleSubscribers.forEach((subscriber) => subscriber(module));
  }

  subscribe(subscriber: ModuleSubscriber): () => void {
    this.moduleSubscribers.add(subscriber);
    return () => this.moduleSubscribers.delete(subscriber);
  }

  getModuleConfig(id: ModuleId): ModuleConfig {
    const config = MODULES.find((module) => module.id === id);
    if (!config) {
      throw new HBGError("INVALID_MODULE", `Módulo HBG no registrado: ${id}`);
    }
    return config;
  }

  registerAction(name: HBGActionName, handler: HBGActionHandler): () => void {
    return this.requestProcessor.registerAction(name, handler);
  }

  async dispatchAction(
    name: HBGActionName,
    payload?: Record<string, unknown>,
    options?: HBGDispatchOptions,
  ): Promise<HBGActionResult> {
    this.events.publish(HBG_CORE_EVENTS.ACTION_REQUESTED, { action: name });
    // A known capability may belong to a lazily mounted app. Activate that
    // app before waiting for its real handler; the registry never grants access.
    if (!this.getRegisteredActions().includes(name)) {
      const capability = this.capabilities.getByAction(name);
      if (capability?.enabled) this.setModule(capability.module);
    }
    const result = await this.requestProcessor.dispatchAction(name, payload, options);
    const event: HBGActionLifecycleEvent = {
      action: name,
      ...(result.requestId ? { requestId: result.requestId } : {}),
      ...(result.code ? { code: result.code } : {}),
    };
    this.events.publish(
      result.success ? HBG_CORE_EVENTS.ACTION_SUCCEEDED : HBG_CORE_EVENTS.ACTION_FAILED,
      event,
    );
    return result;
  }

  /**
   * Execute a bounded, sequential workflow across registered engines.
   * Every step is dispatched independently through the normal action router.
   * This method grants no permissions; sensitive handlers must enforce Authority.
   * Side effects from completed steps are not rolled back.
   * A failed step stops the workflow and returns all completed step results.
   */
  async dispatchWorkflow(
    steps: HBGWorkflowStep[],
    options?: HBGWorkflowOptions,
  ): Promise<HBGWorkflowResult> {
    const workflowId = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `hbg-workflow-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    // A workflow step ID is data, not an object property name. A null-prototype
    // map prevents IDs such as __proto__, constructor, and toString from
    // colliding with inherited Object properties or mutating the map prototype.
    const results = Object.create(null) as Record<string, HBGActionResult>;
    const ids = new Set<string>();

    const invalid = !Array.isArray(steps) || steps.length === 0 || steps.length > 16 ||
      steps.some((step) => {
        if (!step || typeof step.id !== "string" || !/^[a-zA-Z0-9_-]{1,48}$/.test(step.id) ||
          typeof step.action !== "string" || ids.has(step.id) ||
          (step.contextKeys !== undefined && (!Array.isArray(step.contextKeys) || step.contextKeys.length > 32 ||
            step.contextKeys.some((key) => typeof key !== "string" || key.trim().length === 0 || key.length > 128)))) return true;
        ids.add(step.id);
        return false;
      });

    this.events.publish(HBG_CORE_EVENTS.WORKFLOW_REQUESTED, {
      workflowId,
      stepCount: Array.isArray(steps) ? steps.length : 0,
    });
    if (invalid) {
      const failure: HBGWorkflowResult = {
        success: false, workflowId, results, code: "INVALID_WORKFLOW",
        error: "El flujo debe contener entre 1 y 16 pasos con identificadores únicos y válidos.",
      };
      this.events.publish(HBG_CORE_EVENTS.WORKFLOW_FAILED, {
        workflowId, code: failure.code,
      });
      return failure;
    }

    for (const step of steps) {
      if (options?.signal?.aborted) {
        const failure: HBGWorkflowResult = {
          success: false,
          workflowId,
          results,
          failedStep: step.id,
          code: "WORKFLOW_CANCELLED",
          error: `El flujo se canceló antes de iniciar el paso "${step.id}".`,
        };
        this.events.publish(HBG_CORE_EVENTS.WORKFLOW_FAILED, {
          workflowId, failedStep: step.id, code: failure.code,
        });
        return failure;
      }
      const context: HBGWorkflowContext = {
        workflowId,
        results: Object.freeze({ ...results }),
        sharedContext: Object.freeze(Object.fromEntries(
          [...new Set(step.contextKeys ?? [])]
            .filter((key) => this.hasContext(key))
            .map((key) => [key, this.getContext(key)]),
        )),
        ...(Object.keys(results).length
          ? { previous: results[Object.keys(results).at(-1)!] }
          : {}),
      };
      let payload: Record<string, unknown> | undefined;
      try {
        payload = typeof step.payload === "function" ? step.payload(context) : step.payload;
      } catch {
        const failure: HBGWorkflowResult = {
          success: false, workflowId, results, failedStep: step.id,
          code: "WORKFLOW_PAYLOAD_FAILED",
          error: `No se pudo preparar la información del paso "${step.id}".`,
        };
        this.events.publish(HBG_CORE_EVENTS.WORKFLOW_FAILED, {
          workflowId, failedStep: step.id, code: failure.code,
        });
        return failure;
      }

      let result: HBGActionResult;
      try {
        result = await this.dispatchAction(step.action, payload, {
          ...step.options,
          ...(options?.signal ? { signal: options.signal } : {}),
        });
      } catch {
        result = {
          success: false,
          code: "WORKFLOW_DISPATCH_FAILED",
          error: "No se pudo completar el despacho del paso.",
        };
      }
      results[step.id] = result;
      if (!result.success) {
        const failure: HBGWorkflowResult = {
          success: false,
          workflowId,
          results,
          failedStep: step.id,
          code: options?.signal?.aborted && result.code === "ACTION_CANCELLED"
            ? "WORKFLOW_CANCELLED"
            : result.code ?? "WORKFLOW_STEP_FAILED",
          error: options?.signal?.aborted
            ? `El flujo se canceló durante el paso "${step.id}".`
            : `El flujo se detuvo en el paso "${step.id}".`,
        };
        this.events.publish(HBG_CORE_EVENTS.WORKFLOW_FAILED, {
          workflowId, failedStep: step.id, code: failure.code,
        });
        return failure;
      }
    }

    const completed: HBGWorkflowResult = { success: true, workflowId, results };
    this.events.publish(HBG_CORE_EVENTS.WORKFLOW_SUCCEEDED, {
      workflowId, completedSteps: steps.length,
    });
    return completed;
  }

  getRegisteredActions(): HBGActionName[] {
    return this.requestProcessor.getRegisteredActions();
  }

  registerCapability(capability: HBGModuleCapability): () => void {
    return this.capabilities.register(capability);
  }

  getCapabilities(): HBGModuleCapability[] {
    return this.capabilities.list();
  }

  /**
   * Distinguishes missing capability metadata from a lazily mounted handler.
   * Diagnostics are observational only and never authorize an action.
   */
  getActionDiagnostic(action: string): HBGActionDiagnostic {
    if (!isHBGActionName(action)) {
      return { action, status: "unknown-action", handlerRegistered: false };
    }
    const handlerRegistered = this.getRegisteredActions().includes(action);
    const capability = this.capabilities.getByAction(action);
    if (!capability) {
      return {
        action,
        status: handlerRegistered ? "handler-without-capability" : "capability-not-found",
        handlerRegistered,
      };
    }
    const base = {
      action,
      handlerRegistered,
      module: capability.module,
      contractVersion: capability.contractVersion,
    };
    if (!capability.enabled) return { ...base, status: "capability-disabled" };
    return {
      ...base,
      status: handlerRegistered ? "ready" : "handler-not-mounted",
    };
  }

  subscribeActions(subscriber: (actions: HBGActionName[]) => void): () => void {
    return this.requestProcessor.subscribeActions(subscriber);
  }

  /** Publish a notification between modules; notifications never authorize actions. */
  publishEvent<T = unknown>(channel: string, payload: T): void {
    if (channel.startsWith("hbg_core.")) {
      throw new Error("Los canales hbg_core.* están reservados para eventos internos de HBG Core.");
    }
    this.events.publish(channel, payload);
  }

  /** Subscribe to lifecycle notifications; event payloads never include action data. */
  subscribeEvent<T = unknown>(
    channel: string,
    subscriber: HBGEventSubscriber<T>,
  ): () => void {
    return this.events.subscribe(channel, subscriber);
  }

  getActiveEventChannels(): string[] {
    return this.events.getActiveChannels();
  }

  getPendingRequests(): HBGPendingRequest[] {
    return this.requestProcessor.getPendingRequests();
  }

  cancelPending(requestId?: string): number {
    return this.requestProcessor.cancelPending(requestId);
  }

  getActionRouter(): HBGActionRouter {
    // Preserve lifecycle notifications for consumers using the shared router API.
    return this;
  }

  /**
   * Transitional typed snapshot of the active player.
   * VIBRA remains the playback authority until the player-state migration is complete.
   */
  setPlayerState(state: HBGPlayerState): void {
    if (!isValidPlayerState(state)) {
      throw new HBGError(
        "INVALID_PLAYER_STATE",
        "El estado del reproductor debe incluir una pista válida, reproducción booleana y volumen entre 0 y 100.",
      );
    }

    const current = this.playerState;
    if (
      current &&
      current.trackId === state.trackId &&
      current.isPlaying === state.isPlaying &&
      current.volume === state.volume
    ) return;

    this.playerState = {
      trackId: state.trackId,
      isPlaying: state.isPlaying,
      volume: state.volume,
    };
    for (const subscriber of [...this.playerStateSubscribers]) {
      try {
        subscriber(this.getPlayerState());
      } catch (error) {
        console.error("[HBGCore] Player state subscriber failed:", error);
      }
    }
  }

  getPlayerState(): HBGPlayerState | null {
    return this.playerState ? { ...this.playerState } : null;
  }

  subscribePlayerState(subscriber: HBGPlayerStateSubscriber): () => void {
    this.playerStateSubscribers.add(subscriber);
    return () => this.playerStateSubscribers.delete(subscriber);
  }

  setContext(key: string, value: unknown): void {
    this.context.set(key, value);
  }

  getContext<T>(key: string): T | undefined {
    return this.context.get<T>(key);
  }

  hasContext(key: string): boolean {
    return this.context.has(key);
  }

  deleteContext(key: string): boolean {
    return this.context.delete(key);
  }

  clearContext(): void {
    this.context.clear();
  }

  getContextSnapshot(): Record<string, unknown> {
    return this.context.snapshot();
  }

  subscribeContext(subscriber: HBGContextSubscriber): () => void {
    return this.context.subscribe(subscriber);
  }

  setAmbientContext(context: HBGPartyAmbientContext): void {
    const levels = new Set(["quiet", "normal", "lively", "loud"]);
    if (!context || !levels.has(context.level) || context.source !== "local-microphone") {
      throw new HBGError("INVALID_AMBIENT_CONTEXT", "La medición ambiental recibida no es válida.");
    }
    const safeContext: HBGPartyAmbientContext = {
      level: context.level,
      energy: Number.isFinite(context.energy) ? Math.max(0, Math.min(1, context.energy)) : 0,
      confidence: Number.isFinite(context.confidence) ? Math.max(0, Math.min(1, context.confidence)) : 0,
      source: "local-microphone",
      sampledAt: Number.isFinite(context.sampledAt) ? context.sampledAt : Date.now(),
    };
    this.context.set("vibra.partyAmbient", safeContext);
    this.events.publish(HBG_CORE_EVENTS.AMBIENT_CHANGED, safeContext);
  }

  clearAmbientContext(): void {
    this.context.delete("vibra.partyAmbient");
  }

  setMoodContext(context: HBGCoreMoodContext): void {
    if (!context || !VALID_CORE_MOODS.has(context.mood)) {
      throw new HBGError("INVALID_MOOD_CONTEXT", "El estado de ánimo recibido no es válido.");
    }
    const confidence = Number.isFinite(context.confidence)
      ? Math.max(0, Math.min(1, context.confidence))
      : 0;
    const safeContext: HBGCoreMoodContext = {
      mood: context.mood,
      confidence,
      source: context.source,
      musicIntentExplicit: context.musicIntentExplicit === true,
      updatedAt: Number.isFinite(context.updatedAt) ? context.updatedAt : Date.now(),
    };
    this.memory.remember("core.mood", safeContext.mood);
    this.memory.remember("core.moodContext", safeContext);
    this.events.publish(HBG_CORE_EVENTS.MOOD_CHANGED, safeContext);
  }

  remember(key: string, value: unknown): void {
    this.memory.remember(key, value);
    if (key === "core.mood" && typeof value === "string" && VALID_CORE_MOODS.has(value)) {
      this.events.publish(HBG_CORE_EVENTS.MOOD_CHANGED, { mood: value });
    }
  }

  recall<T>(key: string): T | undefined {
    return this.memory.recall<T>(key);
  }

  forgetMemory(key: string): boolean {
    return this.memory.forget(key);
  }

  clearMemory(): void {
    this.memory.clear();
  }

  getMemorySnapshot(): Record<string, unknown> {
    return this.memory.snapshot();
  }

  exportMemoryBackup(): string {
    return this.memory.exportBackup();
  }

  restoreMemoryBackup(serialized: string): {
    mergedEntries: number;
    persistenceAvailable: boolean;
  } {
    return this.memory.restoreBackup(serialized);
  }

  isMemoryPersistenceAvailable(): boolean {
    return this.memory.isPersistenceAvailable();
  }

  subscribeMemory(subscriber: HBGMemorySubscriber): () => void {
    return this.memory.subscribe(subscriber);
  }

  getDeviceSyncState() {
    return this.memory.getDeviceSyncState();
  }

  setDeviceSyncEnabled(enabled: boolean) {
    return this.memory.setDeviceSyncEnabled(enabled);
  }

  syncMemoryAcrossDevices() {
    return this.memory.syncRemoteNow();
  }

  subscribeDeviceSync(subscriber: HBGDeviceSyncSubscriber): () => void {
    return this.memory.subscribeDeviceSync(subscriber);
  }
}

export const hbgCore = new HBGCore();
