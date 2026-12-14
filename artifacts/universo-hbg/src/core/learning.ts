import { hbgCore } from "./hbgCore.ts";
import {
  createInstintoLearningProfile,
  parseInstintoLearningProfile,
  recordModuleKnowledge,
  recordConfirmedIntent,
  type InstintoLearningProfile,
  type LearnableVoiceIntent,
} from "../modules/instintoLearning.ts";
import { loadInstintoLearningProfile, saveInstintoLearningProfile } from "../modules/instintoDB.ts";

const SHARED_LEARNING_KEY = "hbg.learning.shared.profile.v1";
let legacyMigration: Promise<InstintoLearningProfile> | null = null;
let cachedProfile: InstintoLearningProfile | null = null;
let lifecycleSubscription: (() => void) | null = null;

export type LearningPersistResult =
  | { ok: true }
  | { ok: false; error: unknown };

/** One shared, device-local learning profile for every current and future HBG module. */
export async function loadSharedLearningProfile(): Promise<InstintoLearningProfile> {
  hbgCore.init();
  if (cachedProfile) {
    ensureLifecycleLearning();
    return cachedProfile;
  }
  const existing = hbgCore.recall<unknown>(SHARED_LEARNING_KEY);
  if (existing) {
    cachedProfile = parseInstintoLearningProfile(existing);
    ensureLifecycleLearning();
    return cachedProfile;
  }
  if (!legacyMigration) {
    legacyMigration = loadInstintoLearningProfile()
      .then((profile) => {
        const current = hbgCore.recall<unknown>(SHARED_LEARNING_KEY);
        const migrated = parseInstintoLearningProfile(current ?? profile);
        cachedProfile = migrated;
        try {
          hbgCore.remember(SHARED_LEARNING_KEY, migrated);
        } catch {
          /* IndexedDB remains the durable fallback if core memory is full. */
        }
        ensureLifecycleLearning();
        return migrated;
      })
      .catch((error) => {
        // Un fallo de IndexedDB NO se convierte en perfil vacío persistido.
        // Devolvemos lo que haya en HBG Core (si existe), o un perfil
        // temporal sin cachear ni persistir. El próximo loadSharedLearningProfile
        // volverá a intentar IndexedDB.
        legacyMigration = null;
        const existingCore = hbgCore.recall<unknown>(SHARED_LEARNING_KEY);
        if (existingCore) {
          const fromCore = parseInstintoLearningProfile(existingCore);
          cachedProfile = fromCore;
          ensureLifecycleLearning();
          return fromCore;
        }
        if (error instanceof Error) {
          console.warn(
            "[HBG] learning: IndexedDB no disponible. Perfil no persistido.",
            error.message,
          );
        }
        return createInstintoLearningProfile();
      });
  }
  return legacyMigration;
}

export function getSharedLearningProfile(): InstintoLearningProfile {
  hbgCore.init();
  if (cachedProfile) return cachedProfile;
  cachedProfile = parseInstintoLearningProfile(
    hbgCore.recall<unknown>(SHARED_LEARNING_KEY) ?? createInstintoLearningProfile(),
  );
  return cachedProfile;
}

export async function saveSharedLearningProfile(
  profile: InstintoLearningProfile,
): Promise<LearningPersistResult> {
  hbgCore.init();
  const safeProfile = parseInstintoLearningProfile(profile);
  cachedProfile = safeProfile;
  try {
    hbgCore.remember(SHARED_LEARNING_KEY, safeProfile);
  } catch {
    /* IndexedDB remains the durable fallback if core memory is full. */
  }
  try {
    await saveInstintoLearningProfile(safeProfile);
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}

/** Modules call this only after an explicit user preference, correction, or confirmed result. */
export async function learnFromModuleInteraction(
  moduleId: string,
  confirmedText: string,
): Promise<InstintoLearningProfile> {
  const current = await loadSharedLearningProfile();
  const next = recordModuleKnowledge(current, moduleId, confirmedText);
  await saveSharedLearningProfile(next);
  return next;
}

/** Voice examples are learned only after a successful, non-ambiguous action. */
export function learnConfirmedVoiceIntent(
  phrase: string,
  intent: LearnableVoiceIntent,
  moduleId: string,
): InstintoLearningProfile {
  const next = recordConfirmedIntent(getSharedLearningProfile(), phrase, intent, moduleId);
  void saveSharedLearningProfile(next).catch((error) => {
    console.warn("[HBG] learning: no se pudo persistir intent confirmado.", error);
  });
  return next;
}

function ensureLifecycleLearning(): void {
  if (lifecycleSubscription) return;
  lifecycleSubscription = hbgCore.subscribeEvent("hbg_core.action_succeeded", (event) => {
    const action = (event as { action?: unknown } | null)?.action;
    if (typeof action !== "string") return;
    const hasPrefix = (prefix: string) => action.startsWith(prefix);
    const moduleId = ["music.", "vibra.", "dj.", "karaoke."].some(hasPrefix) ? "vibra"
      : ["instinto.", "lyrics.", "song.", "notes.", "creative."].some(hasPrefix) ? "instinto"
      : ["qr.", "restaurant.", "reservation.", "booking."].some(hasPrefix) ? "qr"
      : ["terminador.", "system.", "owner."].some(hasPrefix) ? "terminador"
      : "universo";
    const profile = getSharedLearningProfile();
    const existing = profile.moduleKnowledge.find((entry) => entry.moduleId === moduleId);
    const terms = [...new Set([...(existing?.terms ?? []), action])].slice(-40);
    const moduleKnowledge = [
      { moduleId, terms, phrases: existing?.phrases ?? [], updatedAt: new Date().toISOString() },
      ...profile.moduleKnowledge.filter((entry) => entry.moduleId !== moduleId),
    ].slice(0, 100);
    void saveSharedLearningProfile({
      ...profile,
      moduleKnowledge,
      updatedAt: new Date().toISOString(),
    }).catch((error) => {
      console.warn("[HBG] learning: no se pudo persistir moduleKnowledge.", error);
    });
  });
}

/** Solo para pruebas: resetea el estado de módulo para aislar tests. */
export function _resetForTests(): void {
  cachedProfile = null;
  legacyMigration = null;
  if (lifecycleSubscription) {
    lifecycleSubscription();
    lifecycleSubscription = null;
  }
}
