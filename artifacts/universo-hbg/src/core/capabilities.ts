import type { HBGActionName, HBGModuleCapability, ModuleId } from "./types";

const MODULE_CAPABILITIES: HBGModuleCapability[] = [
  ...([
    "music.play", "music.pause", "music.stop", "music.cancel", "music.next", "music.previous", "music.shuffle",
    "music.repeat", "music.search", "music.mood", "music.playTrack", "music.volume",
    "music.direct", "music.autoDj", "music.party", "music.normal.pause", "music.dj.pause", "music.dj.stop", "music.dj.play", "music.dj.playTrack", "music.dj.next", "music.dj.previous", "music.dj.volume", "music.dj.shuffle", "music.dj.repeat", "music.dj.voiceCapture", "music.dj.autoDj", "music.dj.party", "music.dj.direct", "music.favorite", "music.playlist",
  ] as HBGActionName[]).map((action) => ({
    name: action,
    action,
    module: "vibra" as ModuleId,
    description: `Capacidad de reproducción y gestión musical de VIBRA: ${action}`,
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
    const previous = this.byAction.get(capability.action as HBGActionName);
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
