export type ModuleId = "universo" | "instinto" | "vibra" | "autodj" | "profile" | "dna" | "restaurant" | "terminador";

export const HBG_ACTION_NAMES = [
  "music.play",
  "music.pause",
  "music.next",
  "music.previous",
  "music.shuffle",
  "music.repeat",
  "music.search",
  "music.scanLibrary",
  "music.mood",
  "music.playTrack",
  "music.volume",
  "music.direct",
  "music.autoDj",
  "music.party",
  "music.favorite",
  "music.playlist",
  "universe.navigate",
  "instinto.createLyricDraft",
  "instinto.createSong",
  "instinto.generateIdea",
  "instinto.generateHook",
] as const;

export type HBGActionName = (typeof HBG_ACTION_NAMES)[number];

export function isHBGActionName(value: unknown): value is HBGActionName {
  return typeof value === "string" && HBG_ACTION_NAMES.includes(value as HBGActionName);
}

export type HBGPermissionScope = "USE" | "DEVELOP" | "SENSITIVE";

export interface HBGModuleCapability {
  name: string;
  action: HBGActionName | string;
  module: ModuleId;
  description: string;
  /** Version of this action's payload/result contract; bump only for breaking changes. */
  contractVersion: number;
  requiredPermission?: HBGPermissionScope;
  requiresUserAuth?: boolean;
  enabled: boolean;
}

export type HBGActionDiagnosticStatus =
  | "unknown-action"
  | "capability-not-found"
  | "capability-disabled"
  | "handler-not-mounted"
  | "handler-without-capability"
  | "ready";

export interface HBGActionDiagnostic {
  action: string;
  status: HBGActionDiagnosticStatus;
  handlerRegistered: boolean;
  module?: ModuleId;
  contractVersion?: number;
}

export interface HBGVoiceIntent {
  rawText: string;
  intent: string;
  module: ModuleId | "unknown";
  action?: string;
  parameters: Record<string, unknown>;
  entities: Array<{ type: string; value: string; confidence?: number }>;
  context?: Record<string, unknown>;
  confidence: number;
  requiresClarification: boolean;
  needsAuth: boolean;
  warnings: string[];
}

export interface HBGActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
  requestId?: string;
}

export interface HBGActionContext {
  requestId: string;
  signal: AbortSignal;
}

export type HBGActionHandler = (
  payload?: Record<string, unknown>,
  context?: HBGActionContext,
) => HBGActionResult | Promise<HBGActionResult>;

export interface HBGDispatchOptions {
  /** Maximum time to wait for a lazy application to register its handler. */
  timeoutMs?: number;
  /** Maximum handler execution time. Defaults to 30 seconds. */
  executionTimeoutMs?: number;
  /** Abort pending discovery or request cancellation of an active handler. */
  signal?: AbortSignal;
}

export interface HBGPendingRequest {
  requestId: string;
  name: HBGActionName;
  createdAt: number;
}

export interface HBGActionRouter {
  registerAction(name: HBGActionName, handler: HBGActionHandler): () => void;
  dispatchAction(
    name: HBGActionName,
    payload?: Record<string, unknown>,
    options?: HBGDispatchOptions,
  ): Promise<HBGActionResult>;
  getRegisteredActions(): HBGActionName[];
  subscribeActions(subscriber: (actions: HBGActionName[]) => void): () => void;
  getPendingRequests(): HBGPendingRequest[];
  cancelPending(requestId?: string): number;
}

export interface ModuleConfig {
  id: ModuleId;
  label: string;
  icon: string;
  description: string;
  color: string;
}

export interface HBGCoreIdentity {
  id: "hbg-core";
  name: "HBG CORE";
  version: string;
  protocolVersion: "1";
}

export interface HBGPlayerState {
  /** Stable library identifier; null means no selected track. */
  trackId: string | null;
  isPlaying: boolean;
  /** Normalized player volume from 0 to 100. */
  volume: number;
}

export type HBGPlayerStateSubscriber = (
  state: HBGPlayerState | null,
) => void;

export type HBGContextSubscriber = (
  key: string,
  value: unknown | undefined,
) => void;

export type HBGMemorySubscriber = (
  key: string,
  value: unknown | undefined,
) => void;

/** A deterministic step in a cross-engine workflow. Each step still goes through the normal HBG Core action dispatch pipeline. */
export interface HBGWorkflowContext {
  workflowId: string;
  results: Readonly<Record<string, HBGActionResult>>;
  sharedContext: Readonly<Record<string, unknown>>;
  previous?: HBGActionResult;
}

export interface HBGWorkflowStep {
  id: string;
  action: HBGActionName;
  payload?: Record<string, unknown> | ((context: HBGWorkflowContext) => Record<string, unknown> | undefined);
  /** Exact shared-context keys this step is allowed to read; defaults to none. */
  contextKeys?: string[];
  options?: HBGDispatchOptions;
}

export interface HBGWorkflowOptions {
  /** Cancels the active step and prevents subsequent workflow steps from starting. */
  signal?: AbortSignal;
}

export interface HBGWorkflowResult {
  success: boolean;
  workflowId: string;
  results: Record<string, HBGActionResult>;
  failedStep?: string;
  error?: string;
  code?: string;
}
