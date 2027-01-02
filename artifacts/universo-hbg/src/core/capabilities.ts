import type { HBGActionName, HBGModuleCapability, ModuleId } from "./types";

const MODULE_CAPABILITIES: HBGModuleCapability[] = [
  {
    name: "universe.navigate",
    action: "universe.navigate",
    module: "universo",
    description: "Navegación entre los módulos públicos del Universo HBG.",
    contractVersion: 1,
    enabled: true,
  },
  ...([
    "music.play", "music.pause", "music.next", "music.previous", "music.shuffle",
    "music.repeat", "music.search", "music.mood", "music.playTrack", "music.volume",
    "music.direct", "music.autoDj", "music.party", "music.favorite", "music.playlist",
  ] as HBGActionName[]).map((action) => ({
    name: action,
    action,
    module: "vibra" as ModuleId,
    description: `Capacidad de reproducción y gestión musical de VIBRA: ${action}`,
    contractVersion: 1,
    enabled: true,
  })),
  ...([
    "instinto.createLyricDraft", "instinto.createSong",
    "instinto.generateIdea", "instinto.generateHook",
  ] as HBGActionName[]).map((action) => ({
    name: action,
    action,
    module: "instinto" as ModuleId,
    description: `Capacidad creativa de INSTINTO: ${action}`,
    contractVersion: 1,
    enabled: true,
  })),
];

export class HBGCapabilityRegistry {
  private readonly byAction = new Map<HBGActionName, HBGModuleCapability>();

  constructor(initial: HBGModuleCapability[] = MODULE_CAPABILITIES) {
    initial.forEach((capability) => this.register(capability));
  }

  register(capability: HBGModuleCapability): () => void {
    if (!capability.name.trim() || !capability.action.trim()) {
      throw new Error("Una capacidad HBG necesita nombre y acción.");
    }
    if (!Number.isInteger(capability.contractVersion) || capability.contractVersion < 1) {
      throw new Error("La versión del contrato de capacidad debe ser un entero positivo.");
    }
    const previous = this.byAction.get(capability.action as HBGActionName);
    if (previous && previous.module !== capability.module) {
      throw new Error(
        `La acción "${capability.action}" ya pertenece a "${previous.module}" y no puede reasignarse a "${capability.module}".`,
      );
    }
    if (previous && previous.contractVersion !== capability.contractVersion) {
      throw new Error(
        `La acción "${capability.action}" requiere una migración explícita para cambiar su versión de contrato.`,
      );
    }
    this.byAction.set(capability.action as HBGActionName, { ...capability });
    return () => {
      const current = this.byAction.get(capability.action as HBGActionName);
      if (current?.name === capability.name) {
        if (previous) this.byAction.set(capability.action as HBGActionName, previous);
        else this.byAction.delete(capability.action as HBGActionName);
      }
    };
  }

  getByAction(action: HBGActionName): HBGModuleCapability | undefined {
    const capability = this.byAction.get(action);
    return capability ? { ...capability } : undefined;
  }

  list(): HBGModuleCapability[] {
    return [...this.byAction.values()].map((capability) => ({ ...capability }));
  }
}

export const hbgCapabilityRegistry = new HBGCapabilityRegistry();
