export type AmbientLevel = "quiet" | "normal" | "lively" | "loud";

export interface PartyAmbientSnapshot {
  level: AmbientLevel;
  energy: number;
  rms: number;
  dbfs: number;
  confidence: number;
  sampledAt: number;
  source: "local-microphone";
}

export function classifyAmbientLevel(rms: number): AmbientLevel {
  if (!Number.isFinite(rms) || rms <= 0.0004) return "quiet";
  const dbfs = 20 * Math.log10(Math.max(0.000001, rms));
  if (dbfs < -46) return "quiet";
  if (dbfs < -34) return "normal";
  if (dbfs < -24) return "lively";
  return "loud";
}


export function resolveAmbientEnergyDirection(
  level: AmbientLevel,
  explicitMusicDirection: boolean,
): "up" | "steady" | null {
  if (explicitMusicDirection) return null;
  return level === "lively" || level === "loud" ? "up" : "steady";
}

export function normalizeAmbientEnergy(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return 0;
  const dbfs = 20 * Math.log10(Math.max(0.000001, rms));
  return Math.max(0, Math.min(1, (dbfs + 60) / 42));
}

/**
 * Opt-in room-energy meter for Party Mode. It only computes short-lived
 * amplitude statistics in memory; it does not record, store, or transmit audio.
 */
export class PartyAmbientAnalyzer {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private timer: number | null = null;
  private lastLevel: AmbientLevel | null = null;
  private candidateLevel: AmbientLevel | null = null;
  private candidateCount = 0;
  private lastEmitAt = 0;
  private stopped = false;

  async start(onSnapshot: (snapshot: PartyAmbientSnapshot) => void): Promise<void> {
    if (this.stream) return;
    if (typeof window === "undefined" || !window.isSecureContext) {
      throw new Error("El análisis ambiental requiere una conexión segura (HTTPS) y permiso de micrófono.");
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Este navegador no permite acceder al micrófono para analizar el ambiente.");
    }

    this.stopped = false;
    let context: AudioContext | null = null;
    let stream: MediaStream | null = null;
    try {
      // Resume Web Audio immediately inside the user's tap, before the
      // microphone permission prompt can consume the transient activation.
      context = new AudioContext({ latencyHint: "interactive" });
      await context.resume();
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
          channelCount: 1,
        },
        video: false,
      });
      if (this.stopped) {
        stream.getTracks().forEach((track) => track.stop());
        if (context.state !== "closed") await context.close().catch(() => undefined);
        return;
      }

      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.55;
      source.connect(analyser);

      this.stream = stream;
      this.context = context;
      this.analyser = analyser;
      this.source = source;
      const samples = new Float32Array(analyser.fftSize);

      this.timer = window.setInterval(() => {
        if (this.stopped || !this.analyser) return;
        this.analyser.getFloatTimeDomainData(samples);
        let squareSum = 0;
        for (let index = 0; index < samples.length; index += 1) {
          const value = samples[index];
          squareSum += value * value;
        }
        const rms = Math.sqrt(squareSum / samples.length);
        const dbfs = 20 * Math.log10(Math.max(0.000001, rms));
        const level = classifyAmbientLevel(rms);
        if (level === this.candidateLevel) this.candidateCount += 1;
        else {
          this.candidateLevel = level;
          this.candidateCount = 1;
        }

        const now = Date.now();
        const stable = this.candidateCount >= 3;
        const changed = stable && level !== this.lastLevel;
        const refresh = now - this.lastEmitAt >= 5000;
        if (!changed && !refresh) return;
        if (!stable && this.lastLevel !== null) return;

        this.lastLevel = level;
        this.lastEmitAt = now;
        const energy = normalizeAmbientEnergy(rms);
        const confidence = Math.min(0.95, 0.65 + Math.min(this.candidateCount - 3, 3) * 0.1);
        onSnapshot({
          level,
          energy,
          rms,
          dbfs,
          confidence,
          sampledAt: now,
          source: "local-microphone",
        });
      }, 1000);
    } catch (cause) {
      stream?.getTracks().forEach((track) => track.stop());
      if (context && context.state !== "closed") await context.close().catch(() => undefined);
      throw cause instanceof Error ? cause : new Error("No se pudo iniciar el análisis ambiental.");
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.analyser = null;
    this.source?.disconnect();
    this.source = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    const context = this.context;
    this.context = null;
    if (context && context.state !== "closed") await context.close().catch(() => undefined);
    this.lastLevel = null;
    this.candidateLevel = null;
    this.candidateCount = 0;
  }

  get active(): boolean {
    return this.stream !== null && !this.stopped;
  }
}
