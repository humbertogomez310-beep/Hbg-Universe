import { HBGContextStore } from "./context.ts";
import { HBGEventBus, type HBGEventSubscriber } from "./eventBus.ts";
import { HBGError } from "./errors.ts";
import { getHBGCoreIdentity } from "./identity.ts";
import { HBGMemoryStore } from "./memory.ts";
import { HBGRequestProcessor } from "./requestProcessor.ts";
import { HBGCapabilityRegistry } from "./capabilities.ts";
import type {
  HBGActionContext,
  HBGActionHandler,
  HBGActionName,
  HBGActionResult,
  HBGActionRouter,
  HBGContextSubscriber,
  HBGDispatchOptions,
  HBGMemorySubscriber,
  HBGModuleCapability,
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
  HBGModuleCapability,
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
    id: "terminador",
    label: "TERMINADOR",
    icon: "⬢",
    description: "Agente de automatización del sistema",
    color: "#69FF47",
  },
];

export const HBG_CORE_EVENTS = {
  ACTION_REQUESTED: "hbg_core.action_requested",
  ACTION_SUCCEEDED: "hbg_core.action_succeeded",
  ACTION_FAILED: "hbg_core.action_failed",
  MOOD_CHANGED: "hbg_core.mood_changed",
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

  getRegisteredActions(): HBGActionName[] {
    return this.requestProcessor.getRegisteredActions();
  }

  registerCapability(capability: HBGModuleCapability): () => void {
    return this.capabilities.register(capability);
  }

  getCapabilities(): HBGModuleCapability[] {
    return this.capabilities.list();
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
}

export const hbgCore = new HBGCore();
