export type ModuleId = "universo" | "instinto" | "vibra" | "terminador";

export type HBGActionName =
  | "music.play" | "music.pause" | "music.normal.pause" | "music.next"
  | "music.previous" | "music.shuffle" | "music.repeat" | "music.search"
  | "music.mood" | "music.playTrack" | "music.volume" | "music.voiceCapture"
  | "music.dj.pause" | "music.dj.play" | "music.dj.next" | "music.dj.previous"
  | "music.dj.volume" | "music.dj.shuffle" | "music.dj.repeat" | "music.dj.voiceCapture"
  | "music.direct" | "music.autoDj" | "music.party" | "music.favorite"
  | "music.playlist" | "universe.navigate" | "instinto.createLyricDraft";

export type HBGPermissionScope = "USE" | "DEVELOP" | "SENSITIVE";

export interface HBGModuleCapability {
  name: string;
  action: HBGActionName | string;
  module: ModuleId;
  description: string;
  requiredPermission?: HBGPermissionScope;
  requiredPermissionName?: string;
  requiresUserAuth?: boolean;
  requiredEntitlement?: string;
  authorizationEndpoint?: string;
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

export type HBGActionHandler = (
  payload?: Record<string, unknown>,
) => HBGActionResult | Promise<HBGActionResult>;

export interface HBGDispatchOptions {
  /**
   * Timeout applies while an action is queued waiting for its module handler.
   * It does not interrupt a handler that has already started running.
   */
  timeoutMs?: number;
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

export type HBGContextSubscriber = (key: string, value: unknown | undefined) => void;
export type HBGMemorySubscriber = (key: string, value: unknown | undefined) => void;
