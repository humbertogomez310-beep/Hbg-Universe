import type { InstintoLearningProfile } from "../modules/instintoLearning";
import { learnConfirmedVoiceIntent } from "../core/learning.ts";

export type LearnableIntent =
  | "PLAY" | "PAUSE" | "RESUME" | "NEXT" | "PREVIOUS" | "STOP" | "SET_DIRECTION";

const LEARNABLE_INTENTS: ReadonlySet<string> = new Set([
  "PLAY", "PAUSE", "RESUME", "NEXT", "PREVIOUS", "STOP", "SET_DIRECTION",
]);

const FAILED_RESPONSE_PATTERN =
  /^(?:no pude|no puedo|no se pudo|no encontré|no encontre|no hay|no entendí|no entendi|falló|fallo|todavía no)/i;

export function getLearnableIntent(actionType: string): LearnableIntent | null {
  return LEARNABLE_INTENTS.has(actionType) ? (actionType as LearnableIntent) : null;
}

export function isFailedResponse(response: string): boolean {
  return FAILED_RESPONSE_PATTERN.test(response.trim());
}

export function resolveModuleForIntent(_intent: LearnableIntent): string {
  // Todos los intents aprendibles son de VIBRA hoy.
  // Si se añaden intents de otros módulos, refactorizar aquí.
  return "vibra";
}

export interface LearningContext {
  recognizedText: string;
  intent: LearnableIntent;
  response: string;
  profile: InstintoLearningProfile | null;
}

export function applyLearningIfEligible(
  ctx: LearningContext,
): InstintoLearningProfile | null {
  if (!ctx.profile?.enabled || !ctx.profile.voiceLearningEnabled) return null;
  if (isFailedResponse(ctx.response)) return null;
  const moduleId = resolveModuleForIntent(ctx.intent);
  return learnConfirmedVoiceIntent(ctx.recognizedText, ctx.intent, moduleId);
}
