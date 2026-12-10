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
      .catch(() => createInstintoLearningProfile())
      .then((profile) => {
        const current = hbgCore.recall<unknown>(SHARED_LEARNING_KEY);
        const migrated = parseInstintoLearningProfile(current ?? profile);
        cachedProfile = migrated;
        try { hbgCore.remember(SHARED_LEARNING_KEY, migrated); } catch { /* IndexedDB remains the durable fallback if core memory is full. */ }
        ensureLifecycleLearning();
        return migrated;
      });
  }
  return legacyMigration;
}

export function getSharedLearningProfile(): InstintoLearningProfile {
  hbgCore.init();
  if (cachedProfile) return cachedProfile;
  cachedProfile = parseInstintoLearningProfile(hbgCore.recall<unknown>(SHARED_LEARNING_KEY) ?? createInstintoLearningProfile());
  return cachedProfile;
}

export async function saveSharedLearningProfile(profile: InstintoLearningProfile): Promise<boolean> {
  hbgCore.init();
  const safeProfile = parseInstintoLearningProfile(profile);
  cachedProfile = safeProfile;
  try { hbgCore.remember(SHARED_LEARNING_KEY, safeProfile); } catch { /* Keep the in-memory cache and IndexedDB fallback usable. */ }
  try {
    await saveInstintoLearningProfile(safeProfile);
    return true;
  } catch {
    return false;
  }
}

/** Modules call this only after an explicit user preference, correction, or confirmed result. */
export async function learnFromModuleInteraction(moduleId: string, confirmedText: string): Promise<InstintoLearningProfile> {
  const current = await loadSharedLearningProfile();
  const next = recordModuleKnowledge(current, moduleId, confirmedText);
  saveSharedLearningProfile(next);
  return next;
}

/** Voice examples are learned only after a successful, non-ambiguous action. */
export function learnConfirmedVoiceIntent(
  phrase: string,
  intent: LearnableVoiceIntent,
  moduleId: string,
): InstintoLearningProfile {
  const next = recordConfirmedIntent(getSharedLearningProfile(), phrase, intent, moduleId);
  saveSharedLearningProfile(next);
  return next;
}

function ensureLifecycleLearning(): void {
  if (lifecycleSubscription) return;
  // Successful action names are shared as module capability knowledge. Payloads,
  // transcripts and private content are deliberately excluded.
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
    saveSharedLearningProfile({ ...profile, moduleKnowledge, updatedAt: new Date().toISOString() });
  });
}
