import { HGBCapabilityRegistry } from "./capabilities.ts";
import { HBGContextStore } from "./context.ts";
import { HBGError, notifySubscribersSafely } from "./errors.ts";
import { getHBGCoreIdentity } from "./identity.ts";
import { HBGMemoryStore } from "./memory.ts";
import { HBGRequestProcessor } from "./requestProcessor.ts";
import type {
  HBGActionHandler,
  HBGActionName,
  HBGActionResult,
  HBGActionRouter,
  HBGContextSubscriber,
  HBGDispatchOptions,
  HBGMemorySubscriber,
  HBGPendingRequest,
  HBGCoreIdentity,
  HBGModuleCapability,
  ModuleConfig,
  ModuleId,
} from "./types";

export type {
  HBGActionHandler,
  HBGActionName,
  HBGActionResult,
  HBGActionRouter,
  HBGDispatchOptions,
  HBGPendingRequest,
  HBGCoreIdentity,
  HBGModuleCapability,
  ModuleConfig,
  ModuleId,
} from "./types";

const moduleDefinitions: ModuleConfig[] = [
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
export const MODULES: readonly ModuleConfig[] = Object.freeze(
  moduleDefinitions.map((module) => Object.freeze({ ...module })),
);
type ModuleSubscriber = (module: ModuleId) => void;
const STORAGE_KEY = "hbg_active_module";
const VALID_MODULES = new Set<ModuleId>(MODULES.map((module) => module.id));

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

export class HBGCore implements HBGActionRouter {
  private activeModule: ModuleId = "universo";
  private initialized = false;
  private readonly moduleSubscribers = new Set<ModuleSubscriber>();
  private readonly context = new HBGContextStore();
  private readonly memory = new HBGMemoryStore();
  private readonly requestProcessor = new HBGRequestProcessor();
  private readonly capabilities: HGBCapabilityRegistry;

  constructor(capabilities = new HGBCapabilityRegistry()) {
    this.capabilities = capabilities;
  }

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
    if (this.activeModule === module) return;
    this.activeModule = module;
    storeModule(module);
    notifySubscribersSafely("module", this.moduleSubscribers, module);
  }

  subscribe(subscriber: ModuleSubscriber): () => void {
    this.moduleSubscribers.add(subscriber);
    return () => this.moduleSubscribers.delete(subscriber);
  }

  getModules(): ModuleConfig[] {
    return MODULES.map((module) => ({ ...module }));
  }

  getModuleConfig(id: ModuleId): ModuleConfig {
    const config = MODULES.find((module) => module.id === id);
    if (!config) {
      throw new HBGError("INVALID_MODULE", `Módulo HBG no registrado: ${id}`);
    }
    return { ...config };
  }

  getCapabilities(): HBGModuleCapability[] {
    return this.capabilities.getAll();
  }

  getModuleCapabilities(module: ModuleId): HBGModuleCapability[] {
    return this.capabilities.getForModule(module);
  }

  getCapabilityForAction(action: HBGActionName): HBGModuleCapability | undefined {
    return this.capabilities.getByAction(action);
  }

  registerCapability(capability: HBGModuleCapability): () => void {
    return this.capabilities.register(capability);
  }

  registerAction(name: HBGActionName, handler: HBGActionHandler): () => void {
    const capability = this.capabilities.getByAction(name);
    if (!capability) {
      throw new HBGError("CAPABILITY_NOT_REGISTERED", "La acción no tiene una capacidad registrada: " + name);
    }
    if (!capability.enabled) {
      throw new HBGError("CAPABILITY_DISABLED", "La capacidad está deshabilitada: " + capability.name);
    }
    const guardedHandler: HBGActionHandler = async (payload) => {
      // Resolve the capability at execution time. A module may unregister and
      // replace a capability after this handler was registered; authorization
      // must always use the current definition, never a stale captured snapshot.
      const currentCapability = this.capabilities.getByAction(name);
      if (!currentCapability) {
        return {
          success: false,
          error: "La capacidad de esta acción ya no está registrada.",
          code: "CAPABILITY_NOT_REGISTERED",
        };
      }
      if (!currentCapability.enabled) {
        return {
          success: false,
          error: "La capacidad de esta acción está deshabilitada.",
          code: "CAPABILITY_DISABLED",
        };
      }
      const authorizationFailure = await this.authorizeCapability(currentCapability, payload);
      if (authorizationFailure) return authorizationFailure;
      return handler(payload);
    };
    return this.requestProcessor.registerAction(name, guardedHandler);
  }

  dispatchAction(
    name: HBGActionName,
    payload?: Record<string, unknown>,
    options?: HBGDispatchOptions,
  ): Promise<HBGActionResult> {
    const capability = this.capabilities.getByAction(name);
    if (!capability) {
      return Promise.resolve({ success: false, error: "La acción no tiene una capacidad registrada.", code: "CAPABILITY_NOT_REGISTERED" });
    }
    if (!capability.enabled) {
      return Promise.resolve({ success: false, error: "La capacidad está deshabilitada.", code: "CAPABILITY_DISABLED" });
    }
    return this.requestProcessor.dispatchAction(name, payload, options);
  }

  private async authorizeCapability(
    capability: HBGModuleCapability,
    payload?: Record<string, unknown>,
  ): Promise<HBGActionResult | undefined> {
    if (capability.requiredEntitlement && payload?.enabled !== false) {
      if (!capability.authorizationEndpoint) {
        return { success: false, error: "La capacidad PRO no tiene endpoint de autorización.", code: "CAPABILITY_NOT_AUTHORIZED" };
      }
      try {
        const response = await fetch(capability.authorizationEndpoint, {
          method: "POST",
          credentials: "include",
          cache: "no-store",
        });
        const body = await response.json().catch(() => null) as {
          success?: boolean;
          capability?: string;
          error?: string;
        } | null;
        if (!response.ok || body?.success !== true || body.capability !== capability.requiredEntitlement) {
          return {
            success: false,
            error: body?.error ?? "HBG Authority no concedió esta capacidad.",
            code: response.status >= 500 ? "AUTHORITY_UNAVAILABLE" : "CAPABILITY_NOT_AUTHORIZED",
          };
        }
      } catch {
        return {
          success: false,
          error: "HBG Authority no está disponible. Esta capacidad requiere autorización en línea.",
          code: "AUTHORITY_UNAVAILABLE",
        };
      }
    }

    // This is a client preflight for UX; protected server mutations must still enforce HBG Authority independently.
    if (capability.requiresUserAuth || capability.requiredPermission) {
      try {
        const response = await fetch("/api/auth/me", {
          credentials: "include",
          cache: "no-store",
        });
        const auth = await response.json().catch(() => null) as {
          authenticated?: boolean;
          user?: { role?: string } | null;
          isDevelopment?: boolean;
          permissions?: string[];
        } | null;
        if (!response.ok || auth?.authenticated !== true) {
          return { success: false, error: "Se requiere una sesión HBG válida.", code: "CAPABILITY_NOT_AUTHORIZED" };
        }
        if (capability.requiredPermission === "DEVELOP" &&
            !(auth.isDevelopment === true && auth.user?.role === "owner")) {
          return { success: false, error: "Esta capacidad requiere una sesión de desarrollo OWNER.", code: "CAPABILITY_NOT_AUTHORIZED" };
        }
        if (capability.requiredPermission === "SENSITIVE" &&
            !(auth.isDevelopment === true && auth.user?.role === "owner" &&
              capability.requiredPermissionName &&
              auth.permissions?.includes(capability.requiredPermissionName))) {
          return { success: false, error: "La sesión OWNER no tiene el permiso requerido para esta capacidad.", code: "CAPABILITY_NOT_AUTHORIZED" };
        }
      } catch {
        return { success: false, error: "HBG Authority no está disponible para validar la sesión.", code: "AUTHORITY_UNAVAILABLE" };
      }
    }
    return undefined;
  }

  getRegisteredActions(): HBGActionName[] {
    return this.requestProcessor.getRegisteredActions();
  }

  subscribeActions(subscriber: (actions: HBGActionName[]) => void): () => void {
    return this.requestProcessor.subscribeActions(subscriber);
  }

  getPendingRequests(): HBGPendingRequest[] {
    return this.requestProcessor.getPendingRequests();
  }

  cancelPending(requestId?: string): number {
    return this.requestProcessor.cancelPending(requestId);
  }

  getActionRouter(): HBGActionRouter {
    return this;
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

  isMemoryPersistenceAvailable(): boolean {
    return this.memory.isPersistenceAvailable();
  }

  subscribeMemory(subscriber: HBGMemorySubscriber): () => void {
    return this.memory.subscribe(subscriber);
  }
}

export const hbgCore = new HBGCore();