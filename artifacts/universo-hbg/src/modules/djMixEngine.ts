export type DjDeckName = "A" | "B";

export interface EqualPowerCurves {
  outgoing: Float32Array;
  incoming: Float32Array;
}

/** Equal-power curves keep perceived loudness steadier through a two-deck fade. */
export function createEqualPowerCrossfadeCurves(steps = 128): EqualPowerCurves {
  const count = Math.max(2, Math.floor(steps));
  const outgoing = new Float32Array(count);
  const incoming = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    const progress = index / (count - 1);
    outgoing[index] = Math.cos(progress * Math.PI * 0.5);
    incoming[index] = Math.sin(progress * Math.PI * 0.5);
  }
  return { outgoing, incoming };
}

export function normalizeCrossfadeDurationMs(durationMs: number): number {
  const requested = Number.isFinite(durationMs) ? durationMs : 8000;
  return Math.round(Math.max(500, Math.min(30_000, requested)));
}
interface Deck {
  name: DjDeckName;
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  objectUrl: string | null;
}

const CURVES = createEqualPowerCrossfadeCurves();

function scheduleGainCurve(param: AudioParam, curve: Float32Array, now: number, duration: number): void {
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.setValueCurveAtTime(curve, now, duration);
}

/**
 * Browser-side two-deck mixer. It owns two independent media elements and
 * routes both through a shared music bus, with separate DJ voice and FX buses.
 * The host application remains responsible for loading library metadata and
 * deciding when to prepare/crossfade the next track.
 */
export class VibraDjMixEngine {
  private readonly decks: [Deck, Deck];
  private readonly masterBus: GainNode;
  private readonly musicBus: GainNode;
  private readonly voiceBus: GainNode;
  private readonly fxBus: GainNode;
  private activeIndex = 0;
  private transitionTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;
  private masterVolume = 1;
  private interactionActive = false;

  constructor(private readonly context: AudioContext, outputNode?: AudioNode) {
    this.masterBus = context.createGain();
    this.musicBus = context.createGain();
    this.voiceBus = context.createGain();
    this.fxBus = context.createGain();
    this.masterBus.gain.value = 1;
    this.musicBus.gain.value = 1;
    this.voiceBus.gain.value = 1;
    this.fxBus.gain.value = 1;
    this.musicBus.connect(this.masterBus);
    this.voiceBus.connect(this.masterBus);
    this.fxBus.connect(this.masterBus);
    this.masterBus.connect(outputNode ?? context.destination);

    const createDeck = (name: DjDeckName, initialGain: number): Deck => {
      const audio = new Audio();
      audio.preload = "auto";
      const source = context.createMediaElementSource(audio);
      const gain = context.createGain();
      gain.gain.value = initialGain;
      source.connect(gain);
      gain.connect(this.musicBus);
      return { name, audio, source, gain, objectUrl: null };
    };
    this.decks = [createDeck("A", 1), createDeck("B", 0)];
  }

  get activeDeck(): DjDeckName {
    return this.decks[this.activeIndex].name;
  }

  get activeAudio(): HTMLAudioElement {
    return this.decks[this.activeIndex].audio;
  }

  get incomingDeck(): DjDeckName {
    return this.decks[1 - this.activeIndex].name;
  }

  get incomingAudio(): HTMLAudioElement {
    return this.decks[1 - this.activeIndex].audio;
  }

  get isTransitioning(): boolean {
    return this.transitionTimer !== null;
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
    this.applyMasterVolume();
  }

  setInteractionActive(active: boolean): void {
    this.interactionActive = active;
    const now = this.context.currentTime;
    const target = active ? 0.55 : 1;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setTargetAtTime(target, now, active ? 0.06 : 0.35);
    // DJ voice and effects yield completely while the user is speaking.
    this.voiceBus.gain.cancelScheduledValues(now);
    this.voiceBus.gain.setTargetAtTime(active ? 0 : 1, now, active ? 0.025 : 0.12);
    this.fxBus.gain.cancelScheduledValues(now);
    this.fxBus.gain.setTargetAtTime(active ? 0 : 1, now, active ? 0.025 : 0.2);
  }

  connectDjVoice(source: AudioNode): void {
    source.connect(this.voiceBus);
  }

  connectDjFx(source: AudioNode): void {
    source.connect(this.fxBus);
  }

  /** Load the active deck for the initial DJ session without using the normal player element. */
  async loadInitial(blob: Blob, startTime = 0): Promise<boolean> {
    if (this.destroyed || this.transitionTimer !== null) return false;
    const deck = this.decks[this.activeIndex];
    deck.audio.pause();
    if (deck.objectUrl) URL.revokeObjectURL(deck.objectUrl);
    const objectUrl = URL.createObjectURL(blob);
    deck.objectUrl = objectUrl;
    deck.gain.gain.cancelScheduledValues(this.context.currentTime);
    deck.gain.gain.setValueAtTime(1, this.context.currentTime);

    return new Promise((resolve) => {
      let settled = false;
      const finish = (success: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        deck.audio.removeEventListener("canplay", onReady);
        deck.audio.removeEventListener("error", onError);
        if (success && Number.isFinite(startTime) && startTime > 0) {
          try { deck.audio.currentTime = startTime; } catch { /* Metadata may not expose seek yet. */ }
        }
        if (!success) {
          deck.audio.pause();
          deck.audio.removeAttribute("src");
          deck.audio.load();
          if (deck.objectUrl === objectUrl) {
            URL.revokeObjectURL(objectUrl);
            deck.objectUrl = null;
          }
        }
        resolve(success);
      };
      const onReady = () => finish(true);
      const onError = () => finish(false);
      const timeout = setTimeout(() => finish(false), 12000);
      deck.audio.addEventListener("canplay", onReady, { once: true });
      deck.audio.addEventListener("error", onError, { once: true });
      try {
        deck.audio.src = objectUrl;
        deck.audio.load();
      } catch {
        finish(false);
      }
    });
  }

  /** Load the inactive deck while the active deck continues playing. */
  async prepareNext(blob: Blob): Promise<boolean> {
    if (this.destroyed || this.transitionTimer !== null) return false;
    const deck = this.decks[1 - this.activeIndex];
    deck.audio.pause();
    if (deck.objectUrl) URL.revokeObjectURL(deck.objectUrl);
    const objectUrl = URL.createObjectURL(blob);
    deck.objectUrl = objectUrl;

    return new Promise((resolve) => {
      let settled = false;
      const finish = (success: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        deck.audio.removeEventListener("canplay", onReady);
        deck.audio.removeEventListener("error", onError);
        if (!success) {
          deck.audio.pause();
          deck.audio.removeAttribute("src");
          deck.audio.load();
          if (deck.objectUrl === objectUrl) {
            URL.revokeObjectURL(objectUrl);
            deck.objectUrl = null;
          }
        }
        resolve(success);
      };
      const onReady = () => finish(true);
      const onError = () => finish(false);
      const timeout = setTimeout(() => finish(false), 12000);
      // Attach listeners before load() so cached files cannot beat the handlers.
      deck.audio.addEventListener("canplay", onReady, { once: true });
      deck.audio.addEventListener("error", onError, { once: true });
      try {
        deck.audio.src = objectUrl;
        deck.audio.load();
      } catch {
        finish(false);
      }
    });
  }

  /** Start the incoming deck, then crossfade without stopping either track early. */
  async crossfadeToNext(durationMs = 8000): Promise<boolean> {
    if (this.destroyed || this.transitionTimer !== null) return false;
    const outgoing = this.decks[this.activeIndex];
    const incoming = this.decks[1 - this.activeIndex];
    if (!incoming.audio.src) return false;

    try {
      await this.context.resume();
      await incoming.audio.play();
    } catch {
      return false;
    }

    const now = this.context.currentTime;
    const transitionDurationMs = normalizeCrossfadeDurationMs(durationMs);
    const duration = transitionDurationMs / 1000;
    scheduleGainCurve(outgoing.gain.gain, CURVES.outgoing, now, duration);
    scheduleGainCurve(incoming.gain.gain, CURVES.incoming, now, duration);
    this.activeIndex = 1 - this.activeIndex;

    this.transitionTimer = setTimeout(() => {
      this.transitionTimer = null;
      outgoing.audio.pause();
      outgoing.audio.removeAttribute("src");
      outgoing.audio.load();
      if (outgoing.objectUrl) URL.revokeObjectURL(outgoing.objectUrl);
      outgoing.objectUrl = null;
      outgoing.gain.gain.cancelScheduledValues(this.context.currentTime);
      outgoing.gain.gain.setValueAtTime(0, this.context.currentTime);
      incoming.gain.gain.cancelScheduledValues(this.context.currentTime);
      incoming.gain.gain.setValueAtTime(1, this.context.currentTime);
    }, transitionDurationMs);
    return true;
  }

  private applyMasterVolume(): void {
    const now = this.context.currentTime;
    this.masterBus.gain.cancelScheduledValues(now);
    this.masterBus.gain.setTargetAtTime(this.masterVolume, now, 0.04);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.transitionTimer !== null) clearTimeout(this.transitionTimer);
    this.transitionTimer = null;
    for (const deck of this.decks) {
      deck.audio.pause();
      deck.audio.removeAttribute("src");
      deck.audio.load();
      if (deck.objectUrl) URL.revokeObjectURL(deck.objectUrl);
      deck.objectUrl = null;
      deck.source.disconnect();
      deck.gain.disconnect();
    }
    this.musicBus.disconnect();
    this.voiceBus.disconnect();
    this.fxBus.disconnect();
    this.masterBus.disconnect();
  }
}
