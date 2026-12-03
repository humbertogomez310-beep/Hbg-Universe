import { HBGError } from "./errors.ts";
import type { HBGActionName, HBGModuleCapability, ModuleId } from "./types";

const definitions = ([
  ["music.play", "vibra", "Reproducir la pista actual"],
  ["music.pause", "vibra", "Pausar el reproductor normal"],
  ["music.normal.pause", "vibra", "Pausar exclusivamente el reproductor normal"],
  ["music.next", "vibra", "Avanzar en la cola normal"],
  ["music.previous", "vibra", "Retroceder en la cola normal"],
  ["music.shuffle", "vibra", "Cambiar el modo aleatorio normal"],
  ["music.repeat", "vibra", "Cambiar la repetición normal"],
  ["music.search", "vibra", "Buscar música en la biblioteca local"],
  ["music.mood", "vibra", "Cambiar la dirección musical"],
  ["music.playTrack", "vibra", "Reproducir una pista identificada"],
  ["music.volume", "vibra", "Ajustar el volumen normal"],
  ["music.voiceCapture", "vibra", "Capturar una orden de voz para VIBRA"],
  ["music.dj.pause", "vibra", "Pausar el motor Auto DJ"],
  ["music.dj.play", "vibra", "Reanudar el motor Auto DJ"],
  ["music.dj.next", "vibra", "Avanzar al siguiente deck DJ"],
  ["music.dj.previous", "vibra", "Volver al deck DJ anterior"],
  ["music.dj.volume", "vibra", "Ajustar el volumen DJ"],
  ["music.dj.shuffle", "vibra", "Cambiar aleatoriedad de Auto DJ"],
  ["music.dj.repeat", "vibra", "Cambiar repetición de Auto DJ"],
  ["music.dj.voiceCapture", "vibra", "Capturar órdenes de voz DJ"],
  ["music.direct", "vibra", "Aplicar dirección musical"],
  ["music.autoDj", "vibra", "Activar o desactivar Auto DJ manual"],
  ["music.party", "vibra", "Activar o desactivar Modo Fiesta PRO", "vibra.party_mode.pro"],
  ["music.favorite", "vibra", "Marcar una pista como favorita"],
  ["music.playlist", "vibra", "Gestionar una playlist local"],
  ["universe.navigate", "universo", "Navegar entre módulos del ecosistema"],
  ["instinto.createLyricDraft", "instinto", "Crear un borrador lírico en INSTINTO"],
] as Array<[HBGActionName, ModuleId, string, string?]>).map(([action, module, description, entitlement]) => ({
  name: action === "music.party" ? "vibra.party_mode.pro" : "hbg.action." + action,
  action: action as HBGActionName,
  module: module as ModuleId,
  description: description as string,
  enabled: true,
  ...(entitlement ? {
    requiredEntitlement: entitlement as string,
    authorizationEndpoint: "/api/vibra/party-mode/authorize",
  } : {}),
}));

const VALID_MODULES = new Set<ModuleId>(["universo", "instinto", "vibra", "terminador"]);

export const DEFAULT_HBG_CAPABILITIES: readonly HBGModuleCapability[] =
  Object.freeze(definitions.map((capability) => Object.freeze({ ...capability })));

export class HGBCapabilityRegistry {
  private readonly byName = new Map<string, HBGModuleCapability>();
  private readonly byAction = new Map<HBGActionName, HBGModuleCapability>();

  constructor(initial: readonly HBGModuleCapability[] = DEFAULT_HBG_CAPABILITIES) {
    initial.forEach((capability) => this.register(capability));
  }

  register(capability: HBGModuleCapability): () => void {
    if (
      !capability ||
      typeof capability.name !== "string" ||
      !capability.name.trim() ||
      capability.name.length > 128 ||
      typeof capability.action !== "string" ||
      !capability.action.trim() ||
      !VALID_MODULES.has(capability.module) ||
      typeof capability.description !== "string" ||
      !capability.description.trim() ||
      typeof capability.enabled !== "boolean"
    ) {
      throw new HBGError("INVALID_CAPABILITY", "La definición de capacidad HBG no es válida.");
    }
    if (this.byName.has(capability.name) || this.byAction.has(capability.action as HBGActionName)) {
      throw new HBGError("DUPLICATE_CAPABILITY", "La capacidad o acción ya está registrada: " + capability.name);
    }
    if (capability.requiresUserAuth !== undefined && typeof capability.requiresUserAuth !== "boolean") {
      throw new HBGError("INVALID_CAPABILITY", "requiresUserAuth debe ser booleano.");
    }
    if (capability.requiredPermission &&
        !["USE", "DEVELOP", "SENSITIVE"].includes(capability.requiredPermission)) {
      throw new HBGError("INVALID_CAPABILITY", "El alcance de permiso HBG no es válido.");
    }
    if (capability.requiredPermission === "SENSITIVE" &&
        (!capability.requiredPermissionName || !capability.requiredPermissionName.trim() ||
          capability.requiredPermissionName.length > 128)) {
      throw new HBGError("INVALID_CAPABILITY", "Una capacidad SENSITIVE requiere un permiso concreto.");
    }
    if (capability.requiredEntitlement &&
        (!capability.requiredEntitlement.trim() || capability.requiredEntitlement.length > 128)) {
      throw new HBGError("INVALID_CAPABILITY", "El derecho requerido no es válido.");
    }
    if (capability.authorizationEndpoint &&
        (!capability.authorizationEndpoint.startsWith("/api/") ||
          capability.authorizationEndpoint.startsWith("//"))) {
      throw new HBGError("INVALID_CAPABILITY", "El endpoint de autorización debe ser una ruta API del mismo origen.");
    }
    if (capability.requiredEntitlement && !capability.authorizationEndpoint) {
      throw new HBGError("INVALID_CAPABILITY", "Una capacidad PRO requiere un endpoint de autorización.");
    }
    const entry = Object.freeze({ ...capability });
    this.byName.set(entry.name, entry);
    this.byAction.set(entry.action as HBGActionName, entry);
    return () => {
      if (this.byName.get(entry.name) === entry) this.byName.delete(entry.name);
      if (this.byAction.get(entry.action as HBGActionName) === entry) {
        this.byAction.delete(entry.action as HBGActionName);
      }
    };
  }

  getByName(name: string): HBGModuleCapability | undefined {
    const capability = this.byName.get(name);
    return capability ? { ...capability } : undefined;
  }

  getByAction(action: HBGActionName): HBGModuleCapability | undefined {
    const capability = this.byAction.get(action);
    return capability ? { ...capability } : undefined;
  }

  getAll(): HBGModuleCapability[] {
    return [...this.byName.values()].map((capability) => ({ ...capability }));
  }

  getForModule(module: ModuleId): HBGModuleCapability[] {
    return [...this.byName.values()]
      .filter((capability) => capability.module === module)
      .map((capability) => ({ ...capability }));
  }
}
