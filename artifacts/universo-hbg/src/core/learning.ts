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
let lifecycleSubscription: (() => void) | null = null;

/** One shared, device-local learning profile for every current and future HBG module. */
export async function loadSharedLearningProfile(): Promise<InstintoLearningProfile> {
  hbgCore.init();
  const existing = hbgCore.recall<unknown>(SHARED_LEARNING_KEY);
  if (existing) {
    ensureLifecycleLearning();
    return parseInstintoLearningProfile(existing);
  }
  if (!legacyMigration) {
    legacyMigration = loadInstintoLearningProfile()
      .catch(() => createInstintoLearningProfile())
      .then((profile) => {
        const current = hbgCore.recall<unknown>(SHARED_LEARNING_KEY);
        const migrated = parseInstintoLearningProfile(current ?? profile);
        hbgCore.remember(SHARED_LEARNING_KEY, migrated);
        ensureLifecycleLearning();
        return migrated;
      });
  }
  return legacyMigration;
}

export function getSharedLearningProfile(): InstintoLearningProfile {
  hbgCore.init();
  return parseInstintoLearningProfile(hbgCore.recall<unknown>(SHARED_LEARNING_KEY) ?? createInstintoLearningProfile());
}

export function saveSharedLearningProfile(profile: InstintoLearningProfile): void {
  hbgCore.init();
  const safeProfile = parseInstintoLearningProfile(profile);
  hbgCore.remember(SHARED_LEARNING_KEY, safeProfile);
  void saveInstintoLearningProfile(safeProfile).catch(() => undefined);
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
