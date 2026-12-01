export interface SpeechVoiceLike {
  lang?: string;
  default?: boolean;
}

/** Returns a canonical BCP-47 tag, rejecting empty and undefined locale values. */
export function normalizeSpeechLocale(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const candidate = value.trim().replace(/_/g, "-");
  try {
    const canonical = Intl.getCanonicalLocales(candidate)[0];
    return canonical && canonical.toLowerCase() !== "und" ? canonical : null;
  } catch {
    return null;
  }
}

/** Uses the device/browser language first, then its preferred language list. */
export function resolveSpeechLocale(
  primaryLocale?: string | null,
  preferredLocales: readonly string[] = [],
): string {
  const candidates = [primaryLocale, ...preferredLocales];
  for (const candidate of candidates) {
    const normalized = normalizeSpeechLocale(candidate);
    if (normalized) return normalized;
  }
  return "en";
}

export function resolveSpeechLocaleCandidates(
  primaryLocale?: string | null,
  preferredLocales: readonly string[] = [],
): string[] {
  const normalized = [primaryLocale, ...preferredLocales]
    .map(normalizeSpeechLocale)
    .filter((locale): locale is string => locale !== null);
  const uniqueRegional = [...new Set(normalized)];
  const baseLanguages = uniqueRegional
    .map((locale) => locale.split("-")[0])
    .filter((locale) => Boolean(locale));
  const candidates = [...new Set([...uniqueRegional, ...baseLanguages])];
  return candidates.length > 0 ? candidates : ["en"];
}

export function getDeviceSpeechLocaleCandidates(primaryLocale?: string | null): string[] {
  if (typeof navigator === "undefined") return resolveSpeechLocaleCandidates(primaryLocale);
  return resolveSpeechLocaleCandidates(primaryLocale ?? navigator.language, navigator.languages ?? []);
}

export function getDeviceSpeechLocale(): string {
  return getDeviceSpeechLocaleCandidates()[0] ?? "en";
}

/** Selects the closest voice supplied by the current speech engine. */
export function selectSpeechSynthesisVoice<T extends SpeechVoiceLike>(
  voices: readonly T[],
  preferredLocale: string,
): T | null {
  if (voices.length === 0) return null;
  const preferred = normalizeSpeechLocale(preferredLocale);
  const preferredLanguage = preferred?.split("-")[0]?.toLowerCase();
  if (preferred) {
    const exact = voices.find((voice) =>
      normalizeSpeechLocale(voice.lang)?.toLowerCase() === preferred.toLowerCase()
    );
    if (exact) return exact;
    const sameLanguage = voices.find((voice) =>
      normalizeSpeechLocale(voice.lang)?.split("-")[0]?.toLowerCase() === preferredLanguage
    );
    if (sameLanguage) return sameLanguage;
  }
  return voices.find((voice) => voice.default) ?? voices[0] ?? null;
}
