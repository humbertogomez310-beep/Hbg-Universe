/**
 * HBG audio coordination for audio outputs owned by Universo applications.
 * This controls only registered in-app media; it cannot change device volume.
 */
export type AudioDuckingTarget = (factor: number) => void;
export interface AudioSessionLifecycle {
  onStart?: () => void;
  onEnd?: (shouldRestorePlayback: boolean) => void;
  onBeforeUpdate?: () => void | Promise<void>;
  onUpdateCancelled?: () => void | Promise<void>;
}

export const VOICE_DUCK_FACTOR = 0.5; // -6 dB, 50% linear gain
export interface VoiceInteractionAudioState {
  wakePending: boolean;
  browserWakeArmed: boolean;
  processing: boolean;
  isAndroidApp: boolean;
  browserListening: boolean;
}

/** Only a confirmed wake acknowledgement or active command ducks music. Session standby never does. */
export function shouldDuckForVoiceInteraction(state: VoiceInteractionAudioState): boolean {
  return state.wakePending || state.processing || (state.browserWakeArmed && state.browserListening);
}

const outputs = new Map<string, AudioDuckingTarget>();
const sessionLifecycles = new Map<string, AudioSessionLifecycle>();
const voiceSessions = new Set<symbol>();
const duckingSessions = new Set<symbol>();
let lastAppliedFactor = 1;
let suppressVoicePlaybackRestore = false;

export function getCurrentAudioDuckingFactor(): number {
  return voiceSessions.size > 0 || duckingSessions.size > 0 ? VOICE_DUCK_FACTOR : 1;
}

/** Combines the user's persistent level with temporary voice attenuation. */
export function calculateEffectiveAudioVolume(
  baseVolume: number,
  duckingFactor: number = getCurrentAudioDuckingFactor(),
): number {
  const clamp = (value: number) =>
    Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  return clamp(baseVolume) * clamp(duckingFactor);
}

function applyFactor(): void {
  const factor = getCurrentAudioDuckingFactor();
  if (factor === lastAppliedFactor) return;
  lastAppliedFactor = factor;
  for (const target of outputs.values()) {
    try {
      target(factor);
    } catch {
      // One unavailable output must not prevent other registered outputs from updating.
    }
  }
}

export function registerAudioOutput(id: string, target: AudioDuckingTarget): () => void {
  if (!id.trim()) throw new Error("El identificador de salida de audio es obligatorio.");
  outputs.set(id, target);
  try {
    target(getCurrentAudioDuckingFactor());
  } catch {
    // The output can still be registered and updated on the next session change.
  }

  return () => {
    if (outputs.get(id) === target) outputs.delete(id);
  };
}

/**
 * Registers an output whose media runtime outlives its React module.
 * The registration remains active across module unmounts; a remount can
 * replace the callback by registering the same stable ID again.
 */
export function registerPersistentAudioOutput(id: string, target: AudioDuckingTarget): void {
  registerAudioOutput(id, target);
}

/** Registers optional media lifecycle hooks for browser-level capture interruptions. */
export function registerAudioSessionLifecycle(
  id: string,
  lifecycle: AudioSessionLifecycle,
): () => void {
  if (!id.trim()) throw new Error("El identificador de ciclo de audio es obligatorio.");
  sessionLifecycles.set(id, lifecycle);
  return () => {
    if (sessionLifecycles.get(id) === lifecycle) sessionLifecycles.delete(id);
  };
}

/** Pauses registered audio outputs safely before the PWA replaces its active document. */
export async function prepareAudioForUpdate(): Promise<void> {
  const callbacks = [...sessionLifecycles.values()]
    .map((lifecycle) => lifecycle.onBeforeUpdate)
    .filter((callback): callback is () => void | Promise<void> => Boolean(callback));
  await Promise.all(callbacks.map((callback) => callback()));
}

/** Restores registered audio outputs if the update flow is cancelled before reload. */
export async function cancelAudioUpdatePreparation(): Promise<void> {
  const callbacks = [...sessionLifecycles.values()]
    .map((lifecycle) => lifecycle.onUpdateCancelled)
    .filter((callback): callback is () => void | Promise<void> => Boolean(callback));
  await Promise.all(callbacks.map(async (callback) => {
    try {
      await callback();
    } catch {
      // One output's recovery must not prevent other registered outputs from recovering.
    }
  }));
}

/** Prevents automatic playback restoration after an explicit user pause command. */
export function preventVoiceSessionPlaybackRestore(): void {
  if (voiceSessions.size > 0) suppressVoicePlaybackRestore = true;
}

/** Applies temporary volume attenuation without invoking playback pause/restore lifecycle hooks. */
export function beginVoiceDuckingSession(): () => void {
  const token = Symbol("hbg-voice-ducking-session");
  duckingSessions.add(token);
  applyFactor();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    duckingSessions.delete(token);
    applyFactor();
  };
}

/** Starts a temporary voice session and returns an idempotent release function. */
export function beginVoiceAudioSession(): () => void {
  const isFirstSession = voiceSessions.size === 0;
  if (isFirstSession) {
    suppressVoicePlaybackRestore = false;
    for (const lifecycle of sessionLifecycles.values()) {
      try {
        lifecycle.onStart?.();
      } catch {
        // Lifecycle hooks are best-effort and cannot block voice capture.
      }
    }
  }

  const token = Symbol("hbg-voice-audio-session");
  voiceSessions.add(token);
  applyFactor();
  let released = false;

  return () => {
    if (released) return;
    released = true;
    voiceSessions.delete(token);
    applyFactor();

    if (voiceSessions.size === 0) {
      const shouldRestorePlayback = !suppressVoicePlaybackRestore;
      for (const lifecycle of sessionLifecycles.values()) {
        try {
          lifecycle.onEnd?.(shouldRestorePlayback);
        } catch {
          // One output's recovery must not prevent other outputs from recovering.
        }
      }
      suppressVoicePlaybackRestore = false;
    }
  };
}
