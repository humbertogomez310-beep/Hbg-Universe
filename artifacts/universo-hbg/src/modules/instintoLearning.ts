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
export interface InstintoLearningProfile {
  version: 1;
  enabled: boolean;
  voiceLearningEnabled: boolean;
  words: InstintoPersonalWord[];
  phrases: InstintoPersonalPhrase[];
  speechCorrections: InstintoSpeechCorrection[];
  updatedAt: string;
}
export const MAX_PERSONAL_WORDS = 500;
export const MAX_SPEECH_CORRECTIONS = 100;
export const MAX_PERSONAL_PHRASES = 200;
const MAX_INPUT_LENGTH = 12_000;
const STOP_WORDS = new Set(("a al algo algunas algunos ante antes como con contra cual cuando de del desde donde durante e el ella ellas ellos en entre era erais eran eras eres es esa esas ese eso esos esta estaba estaban estado estamos están estar estas este esto estos fue fueron ha había han hasta hay la las le les lo los mas más me mi mis mucha muchas mucho muchos muy nada ni no nos o os otra otras otro otros para pero poco por porque que quien se sea según ser si sin sobre son su sus te tiene tienen toda todas todo todos tu tus un una unas uno unos y ya también oye hbg instinto vibra").split(/\s+/));

export function createInstintoLearningProfile(now = new Date().toISOString()): InstintoLearningProfile {
  return { version: 1, enabled: true, voiceLearningEnabled: true, words: [], phrases: [], speechCorrections: [], updatedAt: now };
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
  return {
    version: 1,
    enabled: input.enabled !== false,
    voiceLearningEnabled: input.voiceLearningEnabled !== false,
    words,
    phrases,
    speechCorrections,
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
  for (const segment of bounded.split(/[.!?;\\n]+/u)) {
    const normalizedTokens = (segment.match(/[\\p{L}][\\p{L}\\p{M}'’-]{1,62}/gu) ?? []).map(normalizePersonalTerm);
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
