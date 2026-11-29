import { inspectUtterance, normalizeUtterance, parseIntent as parseLegacyIntent, type VoiceAction } from "./lingua.ts";

function stripAppAddress(text: string): string {
  return text
    .replace(/^(?:(?:por|para) )?(?:instinto|vibra|hbg)\s+/, "")
    .replace(/^(?:por favor|oye|hey)\s+/, "")
    .trim();
}

function classifySongCreation(input: string): VoiceAction | null {
  const normalized = stripAppAddress(normalizeUtterance(input));
  const patterns = [
    /^(?:quiero que me (?:compongas|crees|escribas|hagas)|quisiera que me (?:compongas|crees|escribas|hagas)|me gustaria que me (?:compongas|crees|escribas|hagas)) (?:una )?(?:nueva )?(?:cancion|letra)(?: (?:sobre|acerca de|llamada|titulada|de) (.+))?$/,
    /^(?:creame|crea|crear|hazme|haz|hacer|escribe|escribeme|escribir|compone|componme|componer|preparame|prepara|generame|genera) (?:una )?(?:nueva )?(?:cancion|letra)(?: (?:sobre|acerca de|llamada|titulada|de) (.+))?$/,
    /^(?:quiero|quisiera|me gustaria) (?:una )?(?:nueva )?(?:cancion|letra)(?: (?:sobre|acerca de|llamada|titulada|de) (.+))?$/,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(normalized);
    if (match) {
      const subject = match[1]?.trim();
      return { type: "CREATE_SONG", title: subject || "Nueva canción" };
    }
  }
  return null;
}

export function parseHbgIntent(input: string): VoiceAction {
  const songCreation = classifySongCreation(input);
  if (songCreation) return songCreation;
  return parseLegacyIntent(input);
}

export function interpretHbgUtterance(input: string) {
  const inspected = inspectUtterance(input);
  const action = parseHbgIntent(input);
  const isUnknown = action.type === "UNKNOWN";
  const isPersistent = action.type === "SET_VOLUME" || action.type === "ADJUST_VOLUME";
  return {
    rawText: input,
    normalizedText: inspected.text,
    wakePhrasePresent: inspected.wakePhrasePresent,
    wakeTarget: inspected.wakeTarget,
    action,
    effect: isUnknown ? "unknown" as const : isPersistent ? "persistent" as const : "command" as const,
    requiresClarification: isUnknown,
    engine: "HBG_LINGUA_RULES_V1" as const,
  };
}
