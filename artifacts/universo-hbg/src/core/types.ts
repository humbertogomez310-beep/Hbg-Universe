export type ModuleId = "universo" | "instinto" | "vibra" | "terminador";

export const HBG_ACTION_NAMES = [
  "music.play",
  "music.pause",
  "music.next",
  "music.previous",
  "music.shuffle",
  "music.repeat",
  "music.search",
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
  requiredPermission?: HBGPermissionScope;
  requiresUserAuth?: boolean;
  enabled: boolean;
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
