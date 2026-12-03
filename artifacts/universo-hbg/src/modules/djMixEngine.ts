export type DjDeckName = "A" | "B";

export const DJ_EQ_BANDS = ["60Hz", "170Hz", "310Hz", "600Hz", "1kHz", "3kHz", "6kHz", "12kHz", "14kHz", "16kHz"] as const;
export const DJ_EQ_FREQUENCIES = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000] as const;

export interface EqualPowerCurves {
  outgoing: Float32Array;
  incoming: Float32Array;
}

export function createEqualPowerCrossfadeCurves(steps = 128): EqualPowerCurves {
  const count = Math.max(2, Math.floor(Number.isFinite(steps) ? steps : 128));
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
  const requested = Number.isFinite(durationMs) ? Math.round(durationMs) : 8_000;
  return Math.max(500, Math.min(30_000, requested));
}

export function shouldRecoverDjPlaybackError(playbackStarted: boolean, currentTime: number): boolean {
  return playbackStarted || (Number.isFinite(currentTime) && currentTime > 0.25);
}

type TimerHandle = ReturnType<typeof setTimeout>;

interface Deck {
  name: DjDeckName;
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  filters: BiquadFilterNode[];
  gain: GainNode;
  objectUrl: string | null;
  loadGeneration: number;
}

export interface VibraDjMixEngineOptions {
  audioFactory?: () => HTMLAudioElement;
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
  setTimer?: (callback: () => void, delayMs: number) => TimerHandle;
  clearTimer?: (timer: TimerHandle) => void;
}

interface ActiveTransition {
  timer: TimerHandle;
  outgoingIndex: number;
  incomingIndex: number;
}

const CURVES = createEqualPowerCrossfadeCurves();

function scheduleGainCurve(param: AudioParam, curve: Float32Array, now: number, duration: number): void {
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.setValueCurveAtTime(curve, now, duration);
}

/**
 * Independent two-deck DJ engine. It creates and owns both audio elements;
 * it cannot accept or reuse the normal VIBRA player's audio element.
 */
export class VibraDjMixEngine {
  private readonly decks: [Deck, Deck];
  private readonly masterBus: GainNode;
  private readonly musicBus: GainNode;
  private readonly voiceBus: GainNode;
  private readonly fxBus: GainNode;
  private readonly context: AudioContext;
  private readonly createObjectURL: (blob: Blob) => string;
  private readonly revokeObjectURL: (url: string) => void;
  private readonly setTimer: (callback: () => void, delayMs: number) => TimerHandle;
  private readonly clearTimer: (timer: TimerHandle) => void;
  private activeIndex = 0;
  private transition: ActiveTransition | null = null;
  private destroyed = false;
  private masterVolume = 1;

  constructor(context: AudioContext, options: VibraDjMixEngineOptions = {}) {
    this.context = context;
    this.createObjectURL = options.createObjectURL ?? ((blob) => URL.createObjectURL(blob));
    this.revokeObjectURL = options.revokeObjectURL ?? ((url) => URL.revokeObjectURL(url));
    this.setTimer = options.setTimer ?? ((callback, delayMs) => setTimeout(callback, delayMs));
    this.clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer));

    this.masterBus = context.createGain();
    this.musicBus = context.createGain();
    this.voiceBus = context.createGain();
    this.fxBus = context.createGain();
    this.musicBus.gain.value = 1;
    this.voiceBus.gain.value = 1;
    this.fxBus.gain.value = 1;
    this.musicBus.connect(this.masterBus);
    this.voiceBus.connect(this.masterBus);
    this.fxBus.connect(this.masterBus);
    this.masterBus.connect(context.destination);

    const createDeck = (name: DjDeckName, initialGain: number): Deck => {
      const audio = options.audioFactory?.() ?? new Audio();
      audio.preload = "auto";
      const source = context.createMediaElementSource(audio);
      const filters = DJ_EQ_FREQUENCIES.map((frequency, index) => {
        const filter = context.createBiquadFilter();
        filter.frequency.value = frequency;
        filter.type = index === 0 ? "lowshelf" : index === DJ_EQ_FREQUENCIES.length - 1 ? "highshelf" : "peaking";
        filter.Q.value = filter.type === "peaking" ? 1 : 0.7;
        return filter;
      });
      source.connect(filters[0]);
      filters.forEach((filter, index) => {
        if (index < filters.length - 1) filter.connect(filters[index + 1]);
      });
      const gain = context.createGain();
      gain.gain.value = initialGain;
      filters[filters.length - 1].connect(gain);
      gain.connect(this.musicBus);
      return { name, audio, source, filters, gain, objectUrl: null, loadGeneration: 0 };
    };
    this.decks = [createDeck("A", 1), createDeck("B", 0)];
  }

  get activeDeck(): DjDeckName {
    return this.decks[this.activeIndex].name;
  }

  get incomingDeck(): DjDeckName {
    return this.decks[1 - this.activeIndex].name;
  }

  get activeAudio(): HTMLAudioElement {
    return this.decks[this.activeIndex].audio;
  }

  get incomingAudio(): HTMLAudioElement {
    return this.decks[1 - this.activeIndex].audio;
  }

  get audioElements(): readonly [HTMLAudioElement, HTMLAudioElement] {
    return [this.decks[0].audio, this.decks[1].audio];
  }

  get isTransitioning(): boolean {
    return this.transition !== null;
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
    const now = this.context.currentTime;
    this.masterBus.gain.cancelScheduledValues(now);
    this.masterBus.gain.setTargetAtTime(this.masterVolume, now, 0.04);
  }

  setEqualizer(values: readonly number[]): void {
    const now = this.context.currentTime;
    for (const deck of this.decks) {
      deck.filters.forEach((filter, index) => {
        const raw = Number(values[index] ?? 50);
        const normalized = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 50;
        const decibels = ((normalized - 50) / 50) * 12;
        filter.gain.setTargetAtTime(decibels, now, 0.035);
      });
    }
  }

  setInteractionActive(active: boolean): void {
    const now = this.context.currentTime;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setTargetAtTime(active ? 0.25 : 1, now, active ? 0.06 : 0.35);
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

  async loadActive(blob: Blob): Promise<boolean> {
    if (this.destroyed) return false;
    this.cancelTransition(false);

    const previousIndex = this.activeIndex;
    const previous = this.decks[previousIndex];
    const replacingLoadedTrack = Boolean(previous.audio.src);
    const targetIndex = replacingLoadedTrack ? 1 - previousIndex : previousIndex;
    const target = this.decks[targetIndex];

    // Prepare replacements on the idle deck first. A corrupt/unsupported file
    // must not destroy the currently loaded or playing DJ track.
    const loaded = await this.loadBlobIntoDeck(target, blob);
    if (!loaded || this.destroyed) return false;

    if (replacingLoadedTrack) {
      const now = this.context.currentTime;
      target.gain.gain.cancelScheduledValues(now);
      target.gain.gain.setValueAtTime(1, now);
      previous.gain.gain.cancelScheduledValues(now);
      previous.gain.gain.setValueAtTime(0, now);
      this.activeIndex = targetIndex;
      this.clearDeck(previous);
    } else {
      this.clearDeck(this.decks[1 - previousIndex]);
    }
    return true;
  }

  async prepareNext(blob: Blob): Promise<boolean> {
    if (this.destroyed || this.transition) return false;
    return this.loadBlobIntoDeck(this.decks[1 - this.activeIndex], blob);
  }

  clearPreparedNext(): void {
    if (this.destroyed || this.transition) return;
    this.clearDeck(this.decks[1 - this.activeIndex]);
  }

  private async loadBlobIntoDeck(deck: Deck, blob: Blob): Promise<boolean> {
    this.clearDeck(deck);
    const generation = deck.loadGeneration;
    try {
      deck.objectUrl = this.createObjectURL(blob);
      deck.audio.src = deck.objectUrl;
    } catch {
      this.clearDeck(deck);
      return false;
    }

    return new Promise<boolean>((resolve) => {
      let settled = false;
      let timer: TimerHandle | null = null;
      const finish = (success: boolean) => {
        if (settled) return;
        settled = true;
        if (timer !== null) this.clearTimer(timer);
        deck.audio.removeEventListener("canplay", onReady);
        deck.audio.removeEventListener("error", onError);
        if (generation !== deck.loadGeneration) {
          resolve(false);
          return;
        }
        if (!success) this.clearDeck(deck);
        resolve(success);
      };
      const onReady = () => finish(true);
      const onError = () => finish(false);
      timer = this.setTimer(() => finish(false), 12_000);
      deck.audio.addEventListener("canplay", onReady, { once: true });
      deck.audio.addEventListener("error", onError, { once: true });
      try {
        deck.audio.load();
        if (deck.audio.readyState >= 3) queueMicrotask(onReady);
      } catch {
        finish(false);
      }
    });
  }

  async crossfadeToNext(durationMs = 8_000): Promise<boolean> {
    if (this.destroyed || this.transition) return false;
    const outgoingIndex = this.activeIndex;
    const incomingIndex = 1 - outgoingIndex;
    const outgoing = this.decks[outgoingIndex];
    const incoming = this.decks[incomingIndex];
    if (!incoming.audio.src) return false;

    try {
      await this.context.resume();
      await incoming.audio.play();
    } catch {
      incoming.audio.pause();
      incoming.gain.gain.cancelScheduledValues(this.context.currentTime);
      incoming.gain.gain.setValueAtTime(0, this.context.currentTime);
      return false;
    }

    const effectiveDurationMs = normalizeCrossfadeDurationMs(durationMs);
    const now = this.context.currentTime;
    scheduleGainCurve(outgoing.gain.gain, CURVES.outgoing, now, effectiveDurationMs / 1000);
    scheduleGainCurve(incoming.gain.gain, CURVES.incoming, now, effectiveDurationMs / 1000);
    this.activeIndex = incomingIndex;
    const timer = this.setTimer(() => this.finishTransition(outgoingIndex, incomingIndex), effectiveDurationMs);
    this.transition = { timer, outgoingIndex, incomingIndex };
    return true;
  }

  cancelTransition(keepIncoming = false): boolean {
    const transition = this.transition;
    if (!transition) return false;
    this.clearTimer(transition.timer);
    this.transition = null;
    const winnerIndex = keepIncoming ? transition.incomingIndex : transition.outgoingIndex;
    const loserIndex = keepIncoming ? transition.outgoingIndex : transition.incomingIndex;
    const now = this.context.currentTime;
    this.activeIndex = winnerIndex;
    const winner = this.decks[winnerIndex];
    const loser = this.decks[loserIndex];
    winner.gain.gain.cancelScheduledValues(now);
    winner.gain.gain.setValueAtTime(1, now);
    loser.gain.gain.cancelScheduledValues(now);
    loser.gain.gain.setValueAtTime(0, now);
    this.clearDeck(loser);
    return true;
  }

  private finishTransition(outgoingIndex: number, incomingIndex: number): void {
    const transition = this.transition;
    if (!transition || transition.outgoingIndex !== outgoingIndex || transition.incomingIndex !== incomingIndex) return;
    this.transition = null;
    const outgoing = this.decks[outgoingIndex];
    const incoming = this.decks[incomingIndex];
    this.clearDeck(outgoing);
    const now = this.context.currentTime;
    outgoing.gain.gain.cancelScheduledValues(now);
    outgoing.gain.gain.setValueAtTime(0, now);
    incoming.gain.gain.cancelScheduledValues(now);
    incoming.gain.gain.setValueAtTime(1, now);
  }

  private clearDeck(deck: Deck): void {
    deck.loadGeneration += 1;
    deck.audio.pause();
    deck.audio.removeAttribute("src");
    deck.audio.load();
    if (deck.objectUrl) this.revokeObjectURL(deck.objectUrl);
    deck.objectUrl = null;
  }

  pauseAll(): void {
    for (const deck of this.decks) deck.audio.pause();
  }

  destroy(): void {
    if (this.destroyed) return;
    if (this.transition) this.cancelTransition(false);
    this.destroyed = true;
    for (const deck of this.decks) {
      this.clearDeck(deck);
      deck.source.disconnect();
      deck.filters.forEach((filter) => filter.disconnect());
      deck.gain.disconnect();
    }
    this.musicBus.disconnect();
    this.voiceBus.disconnect();
    this.fxBus.disconnect();
    this.masterBus.disconnect();
  }
}