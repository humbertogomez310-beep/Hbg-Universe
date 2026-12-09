export type InstintoLearningSource = "typed" | "voice" | "creative";
export interface InstintoPersonalWord {
  term: string;
  meaning?: string;
  count: number;
  sources: InstintoLearningSource[];
  firstSeen: string;
  lastSeen: string;
  manual: boolean;
}
export interface InstintoPersonalPhrase {
  phrase: string;
  count: number;
  sources: InstintoLearningSource[];
  firstSeen: string;
  lastSeen: string;
}
export interface InstintoSpeechCorrection {
  heardAs: string;
  preferred: string;
  updatedAt: string;
}
export type LearnableVoiceIntent = "PLAY" | "PAUSE" | "RESUME" | "NEXT" | "PREVIOUS" | "STOP" | "SET_DIRECTION";
export interface InstintoLearnedIntent {
  phrase: string;
  intent: LearnableVoiceIntent;
  moduleId: string;
  count: number;
  updatedAt: string;
}
export interface InstintoModuleKnowledge {
  moduleId: string;
  terms: string[];
  phrases: string[];
  updatedAt: string;
}
export interface InstintoLearningProfile {
  version: 1;
  enabled: boolean;
  voiceLearningEnabled: boolean;
  words: InstintoPersonalWord[];
  phrases: InstintoPersonalPhrase[];
  speechCorrections: InstintoSpeechCorrection[];
  learnedIntents: InstintoLearnedIntent[];
  moduleKnowledge: InstintoModuleKnowledge[];
  updatedAt: string;
}
export const MAX_PERSONAL_WORDS = 500;
export const MAX_SPEECH_CORRECTIONS = 100;
export const MAX_PERSONAL_PHRASES = 200;
const MAX_INPUT_LENGTH = 12_000;
const STOP_WORDS = new Set(("a al algo algunas algunos ante antes como con contra cual cuando de del desde donde durante e el ella ellas ellos en entre era erais eran eras eres es esa esas ese eso esos esta estaba estaban estado estamos están estar estas este esto estos fue fueron ha había han hasta hay la las le les lo los mas más me mi mis mucha muchas mucho muchos muy nada ni no nos o os otra otras otro otros para pero poco por porque que quien se sea según ser si sin sobre son su sus te tiene tienen toda todas todo todos tu tus un una unas uno unos y ya también oye hbg instinto vibra").split(/\s+/));

export function createInstintoLearningProfile(now = new Date().toISOString()): InstintoLearningProfile {
  return { version: 1, enabled: true, voiceLearningEnabled: true, words: [], phrases: [], speechCorrections: [], learnedIntents: [], moduleKnowledge: [], updatedAt: now };
}
export function parseInstintoLearningProfile(value: unknown): InstintoLearningProfile {
  const fallback = createInstintoLearningProfile();
  if (typeof value !== "object" || value === null || Array.isArray(value)) return fallback;
  const input = value as Record<string, unknown>;
  const words = Array.isArray(input.words) ? input.words.flatMap((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
    const word = item as Record<string, unknown>;
    const term = normalizePersonalTerm(word.term);
    if (!term || typeof word.count !== "number" || !Number.isFinite(word.count) || word.count < 1) return [];
    const sources = Array.isArray(word.sources)
      ? word.sources.filter((source): source is InstintoLearningSource => source === "typed" || source === "voice" || source === "creative")
      : [];
    return [{
      term,
      ...(typeof word.meaning === "string" && word.meaning.trim() ? { meaning: word.meaning.trim().slice(0, 500) } : {}),
      count: Math.min(1_000_000, Math.floor(word.count)),
      sources: [...new Set(sources)],
      firstSeen: typeof word.firstSeen === "string" ? word.firstSeen : fallback.updatedAt,
      lastSeen: typeof word.lastSeen === "string" ? word.lastSeen : fallback.updatedAt,
      manual: word.manual === true,
    }];
  }).slice(0, MAX_PERSONAL_WORDS) : [];
  const phrases = Array.isArray(input.phrases) ? input.phrases.flatMap((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
    const phrase = item as Record<string, unknown>;
    const value = typeof phrase.phrase === "string" ? phrase.phrase.trim().toLocaleLowerCase("es-MX").slice(0, 100) : "";
    if (!value || typeof phrase.count !== "number" || !Number.isFinite(phrase.count) || phrase.count < 1) return [];
    const sources = Array.isArray(phrase.sources)
      ? phrase.sources.filter((source): source is InstintoLearningSource => source === "typed" || source === "voice" || source === "creative")
      : [];
    return [{ phrase: value, count: Math.min(1_000_000, Math.floor(phrase.count)), sources: [...new Set(sources)], firstSeen: typeof phrase.firstSeen === "string" ? phrase.firstSeen : fallback.updatedAt, lastSeen: typeof phrase.lastSeen === "string" ? phrase.lastSeen : fallback.updatedAt }];
  }).slice(0, MAX_PERSONAL_PHRASES) : [];
  const speechCorrections = Array.isArray(input.speechCorrections) ? input.speechCorrections.flatMap((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
    const correction = item as Record<string, unknown>;
    const heardAs = normalizeCorrectionPhrase(correction.heardAs);
    const preferred = normalizeCorrectionPhrase(correction.preferred);
    if (!heardAs || !preferred || heardAs === preferred) return [];
    return [{ heardAs, preferred, updatedAt: typeof correction.updatedAt === "string" ? correction.updatedAt : fallback.updatedAt }];
  }).slice(0, MAX_SPEECH_CORRECTIONS) : [];
  const learnableIntents = new Set<LearnableVoiceIntent>(["PLAY", "PAUSE", "RESUME", "NEXT", "PREVIOUS", "STOP", "SET_DIRECTION"]);
  const learnedIntents = Array.isArray(input.learnedIntents) ? input.learnedIntents.flatMap((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
    const candidate = item as Record<string, unknown>;
    const phrase = normalizeCorrectionPhrase(candidate.phrase);
    const intent = candidate.intent;
    const moduleId = typeof candidate.moduleId === "string" ? candidate.moduleId.trim().toLowerCase().slice(0, 64) : "";
    if (!phrase || !learnableIntents.has(intent as LearnableVoiceIntent) || !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(moduleId)) return [];
    const count = typeof candidate.count === "number" && Number.isFinite(candidate.count) ? Math.max(1, Math.min(1_000_000, Math.floor(candidate.count))) : 1;
    return [{ phrase, intent: intent as LearnableVoiceIntent, moduleId, count, updatedAt: typeof candidate.updatedAt === "string" ? candidate.updatedAt : fallback.updatedAt }];
  }).slice(0, 200) : [];
  const moduleKnowledge = Array.isArray(input.moduleKnowledge) ? input.moduleKnowledge.flatMap((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
    const candidate = item as Record<string, unknown>;
    const moduleId = typeof candidate.moduleId === "string" ? candidate.moduleId.trim().toLowerCase().slice(0, 64) : "";
    if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(moduleId)) return [];
    const terms = Array.isArray(candidate.terms) ? [...new Set(candidate.terms.filter((v): v is string => typeof v === "string").map(normalizePersonalTerm).filter(Boolean))].slice(0, 40) : [];
    const learnedPhrases = Array.isArray(candidate.phrases) ? [...new Set(candidate.phrases.filter((v): v is string => typeof v === "string").map(normalizeCorrectionPhrase).filter(Boolean))].slice(0, 20) : [];
    return [{ moduleId, terms, phrases: learnedPhrases, updatedAt: typeof candidate.updatedAt === "string" ? candidate.updatedAt : fallback.updatedAt }];
  }).slice(0, 100) : [];
  return {
    version: 1,
    enabled: input.enabled !== false,
    voiceLearningEnabled: input.voiceLearningEnabled !== false,
    words,
    phrases,
    speechCorrections,
    learnedIntents,
    moduleKnowledge,
    updatedAt: typeof input.updatedAt === "string" ? input.updatedAt : fallback.updatedAt,
  };
}
export function normalizePersonalTerm(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.normalize("NFC").trim().toLocaleLowerCase("es-MX").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'’-]+$/gu, "").slice(0, 64);
}
function normalizeCorrectionPhrase(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.normalize("NFC").trim().replace(/\s+/g, " ").slice(0, 100);
}
export function learnFromText(
  current: InstintoLearningProfile,
  text: string,
  source: InstintoLearningSource,
  now = new Date().toISOString(),
): InstintoLearningProfile {
  const profile = parseInstintoLearningProfile(current);
  if (!profile.enabled || typeof text !== "string" || !text.trim()) return profile;
  const bounded = text.slice(0, MAX_INPUT_LENGTH);
  const tokens = bounded.match(/[\p{L}][\p{L}\p{M}'’-]{1,62}/gu) ?? [];
  const counts = new Map<string, number>();
  for (const token of tokens.slice(0, 500)) {
    const term = normalizePersonalTerm(token);
    if (term.length < 3 || STOP_WORDS.has(term)) continue;
    counts.set(term, (counts.get(term) ?? 0) + 1);
  }
  const words = new Map(profile.words.map((word) => [word.term, word]));
  const phraseCounts = new Map<string, number>();
  for (const segment of bounded.split(/[.!?;\n]+/u)) {
    const normalizedTokens = (segment.match(/[\p{L}][\p{L}\p{M}'’-]{1,62}/gu) ?? []).map(normalizePersonalTerm);
    for (let size = 2; size <= 3; size += 1) {
      for (let index = 0; index <= normalizedTokens.length - size; index += 1) {
        const parts = normalizedTokens.slice(index, index + size);
        if (parts.some((part) => !part) || parts.every((part) => STOP_WORDS.has(part))) continue;
        const phrase = parts.join(" ");
        phraseCounts.set(phrase, (phraseCounts.get(phrase) ?? 0) + 1);
      }
    }
  }
  const phrases = new Map(profile.phrases.map((phrase) => [phrase.phrase, phrase]));
  for (const [term, count] of counts) {
    const existing = words.get(term);
    if (existing) {
      words.set(term, { ...existing, count: Math.min(1_000_000, existing.count + count), sources: [...new Set([...existing.sources, source])], lastSeen: now });
    } else {
      words.set(term, { term, count, sources: [source], firstSeen: now, lastSeen: now, manual: false });
    }
  }
  for (const [phrase, count] of phraseCounts) {
    const existing = phrases.get(phrase);
    phrases.set(phrase, existing
      ? { ...existing, count: Math.min(1_000_000, existing.count + count), sources: [...new Set([...existing.sources, source])], lastSeen: now }
      : { phrase, count, sources: [source], firstSeen: now, lastSeen: now });
  }
  return { ...profile, words: [...words.values()].sort((a, b) => b.count - a.count || a.term.localeCompare(b.term, "es-MX")).slice(0, MAX_PERSONAL_WORDS), phrases: [...phrases.values()].sort((a, b) => b.count - a.count || a.phrase.localeCompare(b.phrase, "es-MX")).slice(0, MAX_PERSONAL_PHRASES), updatedAt: now };
}
export function definePersonalWord(
  current: InstintoLearningProfile,
  termValue: string,
  meaningValue: string,
  now = new Date().toISOString(),
): InstintoLearningProfile {
  const profile = parseInstintoLearningProfile(current);
  const term = normalizePersonalTerm(termValue);
  const meaning = meaningValue.trim().slice(0, 500);
  if (!term || !meaning) return profile;
  const words = new Map(profile.words.map((word) => [word.term, word]));
  const existing = words.get(term);
  words.set(term, existing
    ? { ...existing, meaning, manual: true, lastSeen: now }
    : { term, meaning, count: 1, sources: ["typed"], firstSeen: now, lastSeen: now, manual: true });
  return { ...profile, words: [...words.values()].sort((a, b) => b.count - a.count || a.term.localeCompare(b.term, "es-MX")).slice(0, MAX_PERSONAL_WORDS), updatedAt: now };
}
export function addSpeechCorrection(
  current: InstintoLearningProfile,
  heardAsValue: string,
  preferredValue: string,
  now = new Date().toISOString(),
): InstintoLearningProfile {
  const profile = parseInstintoLearningProfile(current);
  const heardAs = normalizeCorrectionPhrase(heardAsValue);
  const preferred = normalizeCorrectionPhrase(preferredValue);
  if (!heardAs || !preferred || heardAs.toLocaleLowerCase("es-MX") === preferred.toLocaleLowerCase("es-MX")) return profile;
  const corrections = profile.speechCorrections.filter((item) => item.heardAs.toLocaleLowerCase("es-MX") !== heardAs.toLocaleLowerCase("es-MX"));
  corrections.unshift({ heardAs, preferred, updatedAt: now });
  return { ...profile, speechCorrections: corrections.slice(0, MAX_SPEECH_CORRECTIONS), updatedAt: now };
}
export function applySpeechCorrections(text: string, profileValue: InstintoLearningProfile): string {
  const profile = parseInstintoLearningProfile(profileValue);
  if (!profile.enabled || !profile.voiceLearningEnabled || !text) return text;
  return [...profile.speechCorrections]
    .sort((a, b) => b.heardAs.length - a.heardAs.length)
    .reduce((result, correction) => {
      const escaped = correction.heardAs.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pattern = new RegExp("(^|[^\\p{L}\\p{N}])(" + escaped + ")(?=$|[^\\p{L}\\p{N}])", "giu");
      return result.replace(pattern, (_match, prefix: string, captured: string) => {
        const replacement = /^[A-ZÁÉÍÓÚÑ]/u.test(captured)
          ? correction.preferred.charAt(0).toLocaleUpperCase("es-MX") + correction.preferred.slice(1)
          : correction.preferred;
        return prefix + replacement;
      });
    }, text);
}
export function setLearningEnabled(current: InstintoLearningProfile, enabled: boolean): InstintoLearningProfile {
  return { ...parseInstintoLearningProfile(current), enabled, updatedAt: new Date().toISOString() };
}
export function setVoiceLearningEnabled(current: InstintoLearningProfile, enabled: boolean): InstintoLearningProfile {
  return { ...parseInstintoLearningProfile(current), voiceLearningEnabled: enabled, updatedAt: new Date().toISOString() };
}
export function removePersonalWord(current: InstintoLearningProfile, term: string): InstintoLearningProfile {
  const profile = parseInstintoLearningProfile(current);
  return { ...profile, words: profile.words.filter((word) => word.term !== normalizePersonalTerm(term)), updatedAt: new Date().toISOString() };
}
export function removeSpeechCorrection(current: InstintoLearningProfile, heardAs: string): InstintoLearningProfile {
  const profile = parseInstintoLearningProfile(current);
  return { ...profile, speechCorrections: profile.speechCorrections.filter((item) => item.heardAs !== heardAs), updatedAt: new Date().toISOString() };
}


const LEARNABLE_INTENTS = new Set<LearnableVoiceIntent>(["PLAY", "PAUSE", "RESUME", "NEXT", "PREVIOUS", "STOP", "SET_DIRECTION"]);
function normalizeIntentPhrase(value: string): string {
  return normalizeCorrectionPhrase(value).toLocaleLowerCase("es-MX")
    .normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}
const INTENT_TOKEN_ALIASES: Record<string, string> = {
  pon: "poner", ponme: "poner", ponle: "poner", ponlo: "poner", ponla: "poner",
  poner: "poner", ponga: "poner", reproduce: "poner", reproducir: "poner",
  escucha: "poner", escuchar: "poner", oir: "poner", suena: "poner", suene: "poner", sonar: "poner",
  rola: "musica", cancion: "musica", canciones: "musica", tema: "musica", pista: "musica",
  cantar: "cantar", cantable: "cantar", karaoke: "cantar", vocal: "cantar", voz: "cantar",
  movido: "energia", movida: "energia", animado: "energia", animada: "energia", alegre: "energia", bailable: "energia", bailar: "energia", intenso: "energia", intensa: "energia",
};
function intentTokens(value: string): Set<string> {
  return new Set(normalizeIntentPhrase(value).split(" ")
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word) && word !== "quiero" && word !== "quisiera")
    .map((word) => INTENT_TOKEN_ALIASES[word] ?? word));
}

/** Store only an explicitly confirmed or successfully completed, low-risk voice intent. */
export function recordConfirmedIntent(
  current: InstintoLearningProfile,
  phraseValue: string,
  intent: LearnableVoiceIntent,
  moduleIdValue: string,
  now = new Date().toISOString(),
): InstintoLearningProfile {
  const profile = parseInstintoLearningProfile(current);
  const phrase = normalizeIntentPhrase(phraseValue);
  const moduleId = moduleIdValue.trim().toLowerCase().slice(0, 64);
  if (!profile.enabled || !LEARNABLE_INTENTS.has(intent) || phrase.length < 2 ||
      !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(moduleId)) return profile;
  const existing = profile.learnedIntents.find((item) => item.phrase === phrase && item.intent === intent && item.moduleId === moduleId);
  const learnedIntents = [
    { phrase, intent, moduleId, count: Math.min(1_000_000, (existing?.count ?? 0) + 1), updatedAt: now },
    ...profile.learnedIntents.filter((item) => !(item.phrase === phrase && item.intent === intent && item.moduleId === moduleId)),
  ].slice(0, 200);
  const words = phrase.split(" ").filter((word) => word.length > 2 && !STOP_WORDS.has(word));
  const knowledge = profile.moduleKnowledge.filter((item) => item.moduleId !== moduleId);
  const previous = profile.moduleKnowledge.find((item) => item.moduleId === moduleId);
  knowledge.unshift({
    moduleId,
    terms: [...new Set([...(previous?.terms ?? []), ...words])].slice(-40),
    phrases: [...new Set([...(previous?.phrases ?? []), phrase])].slice(-20),
    updatedAt: now,
  });
  return { ...profile, learnedIntents, moduleKnowledge: knowledge.slice(0, 100), updatedAt: now };
}

/** Match only against the closed set of harmless playback intents learned from successful interactions. */
export function matchLearnedIntent(input: string, profileValue: InstintoLearningProfile): LearnableVoiceIntent | null {
  const profile = parseInstintoLearningProfile(profileValue);
  if (!profile.enabled || !profile.voiceLearningEnabled) return null;
  const normalized = normalizeIntentPhrase(input);
  const tokens = intentTokens(normalized);
  if (tokens.size < 2) return null;
  const candidates = profile.learnedIntents.map((item) => {
    const exampleTokens = intentTokens(item.phrase);
    if (exampleTokens.size < 2) return { intent: item.intent, score: 0 };
    const intersection = [...tokens].filter((token) => exampleTokens.has(token)).length;
    const score = intersection / new Set([...tokens, ...exampleTokens]).size;
    return { intent: item.intent, score };
  }).sort((a, b) => b.score - a.score);
  const best = candidates[0];
  const second = candidates.find((candidate) => candidate.intent !== best?.intent)?.score ?? 0;
  if (!best || best.score < 0.78 || best.score - second < 0.16) return null;
  return best.intent;
}

/** Record a module's explicitly confirmed vocabulary or preference without retaining raw conversations. */
export function recordModuleKnowledge(
  current: InstintoLearningProfile,
  moduleIdValue: string,
  text: string,
  now = new Date().toISOString(),
): InstintoLearningProfile {
  const profile = parseInstintoLearningProfile(current);
  const moduleId = moduleIdValue.trim().toLowerCase().slice(0, 64);
  if (!profile.enabled || !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(moduleId) || !text.trim()) return profile;
  const learned = learnFromText(profile, text, "typed", now);
  const tokens = (text.match(/[\p{L}][\p{L}\p{M}'’-]{1,62}/gu) ?? [])
    .map(normalizePersonalTerm).filter((term) => term.length > 2 && !STOP_WORDS.has(term));
  const entry = learned.moduleKnowledge.find((item) => item.moduleId === moduleId);
  const others = learned.moduleKnowledge.filter((item) => item.moduleId !== moduleId);
  others.unshift({
    moduleId,
    terms: [...new Set([...(entry?.terms ?? []), ...tokens])].slice(-40),
    phrases: [...new Set([...(entry?.phrases ?? []), ...text.split(/[.!?;\n]+/u).map(normalizeIntentPhrase).filter(Boolean)])].slice(-20),
    updatedAt: now,
  });
  return { ...learned, moduleKnowledge: others.slice(0, 100), updatedAt: now };
}
