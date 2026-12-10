import type { TrackMeta } from "../core/vibraDB";
import { scoreHarmonicCompatibility, scoreTempoCompatibility } from "./djAudioAnalysis.ts";

export interface MusicDirection {
  goal: string;
  energy: "steady" | "up";
  /** Optional user intent; older saved directions remain compatible. */
  vocalFocus?: boolean;
  /** Active Mood Engine category used to rank locally classified tracks. */
  mood?: string;
}

const STOP_WORDS = new Set([
  "ahora", "algo", "baila", "bailable", "cancion", "canciones", "con",
  "de", "el", "en", "estilo", "la", "las", "lo", "los", "mas", "musica",
  "para", "pero", "pon", "quiero", "reproduce", "mantén", "manten", "un",
  "una", "este", "más", "brincar", "saltar", "tomar", "relajar", "relajarse",
  "tranquilo", "tranquila", "platicar", "entrenar", "correr",
  "ambiente", "ambientes", "adecuada", "adecuado", "adecuadas", "adecuados",
]);

const HIGH_ENERGY_HINTS = new Set([
  "dance", "club", "remix", "party", "bailable", "rock", "metal", "electro",
  "techno", "house", "upbeat", "energetic", "festival", "movida", "movido", "animada", "animado", "alegre", "rapido", "rapida", "intensa", "intenso",
]);
const LOW_ENERGY_HINTS = new Set([
  "acoustic", "acustico", "ambient", "slow", "chill", "relax", "balada",
  "suave", "lenta", "lento", "relajado", "relajada", "tranquilo", "tranquila", "piano", "instrumental",
]);
const VOCAL_HINTS = new Set([
  "karaoke", "sing", "cantar", "cantable", "live", "voz", "vocal", "balada",
  "acoustic", "acustico",
]);
const ACTIVITY_ENERGY_HINTS = {
  up: ["brincar", "saltar", "bailar", "bailable", "fiesta", "entrenar", "correr", "energia", "movida", "movido", "animada", "animado", "alegre", "intenso", "intensa", "rapido", "rapida", "arriba"],
  down: ["tomar", "relajar", "relajarse", "relajada", "relajado", "tranquilo", "tranquila", "platicar", "descansar", "suave", "lento", "lenta", "chill"],
} as const;

const ERA_ALIASES: Record<string, string[]> = {
  noventa: ["noventa", "noventas", "noventera", "noventero", "90s", "1990", "1990s"],
  fiesta: ["fiesta", "party", "dance", "club"],
  ochenta: ["ochenta", "ochentas", "ochentera", "ochentero", "80s", "1980", "1980s"],
  setenta: ["setenta", "setentas", "70s", "1970", "1970s"],
  vieja: ["vieja", "viejita", "clasica", "clasico", "clasicos", "oldies", "retro", "vintage", "setenta", "ochenta", "noventa", "70s", "80s", "90s"],
  viejita: ["vieja", "viejita", "clasica", "clasico", "clasicos", "oldies", "retro", "vintage", "setenta", "ochenta", "noventa", "70s", "80s", "90s"],
  clasicos: ["clasica", "clasico", "clasicos", "oldies", "retro", "vintage"],
};

export function normalizeMusicText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isExplicitMusicSessionRequest(text: string): boolean {
  const normalized = normalizeMusicText(text);
  return /\b(?:encargate|hazte cargo|ocupate|dirige|gestiona|toma el control)\s+(?:de\s+)?(?:la\s+)?sesion(?:\s+de\s+dj)?\b|\b(?:inicia|organiza|empieza|comienza|prepara)\s+(?:una\s+)?sesion(?:\s+automatica)?(?:\s+de\s+dj)?\b|\b(?:auto dj|modo dj)\b/.test(normalized);
}

export function interpretMusicDirection(
  text: string,
  current: MusicDirection,
): MusicDirection | null {
  const normalized = normalizeMusicText(text);
  if (!normalized) return null;

  const wantsMoreEnergy = /\b(mas energia|mas bailable|hazlo mas bailable|sube la energia|mas movida|mas movido|mas animada|mas animado|mas intenso|mas intensa|pon algo movido|algo movido|pon algo animado|mas para bailar|pon musica para bailar)\b/.test(normalized);
  const wantsVocals = /\b(mas para cantar|para cantar|mas cantable|cantable|canciones para cantar|karaoke)\b/.test(normalized);
  const wantsLessEnergy = /\b(mas suave|mas tranquilo|mas tranquila|mas relajado|mas relajada|menos energia|baja la energia|mas lento|mas lenta)\b/.test(normalized);

  if (wantsMoreEnergy || wantsVocals || wantsLessEnergy) {
    if (!current.goal.trim() && wantsMoreEnergy && !wantsVocals && current.energy !== "up") {
      return { ...current, energy: "up" };
    }
    return {
      ...current,
      ...(wantsMoreEnergy ? { energy: "up" as const, goal: current.goal } : {}),
      ...(wantsLessEnergy ? { energy: "steady" as const, goal: [current.goal, /tranquil|relajad/.test(normalized) ? "tranquilo" : /lento/.test(normalized) ? "lento" : "suave"].filter(Boolean).join(" ") } : {}),
      ...(wantsVocals ? { vocalFocus: true } : {}),
    };
  }

  const directionText = normalized
    .replace(/\b(?:y\s+)?(?:encargate|ocupate)\s+de\s+(?:la\s+)?sesion\b/g, " ")
    .replace(/\b(?:y\s+)?hazte\s+cargo\s+de\s+(?:la\s+)?sesion\b/g, " ")
    .replace(/\b(?:y\s+)?(?:dirige|gestiona)\s+(?:la\s+)?sesion\b/g, " ")
    .replace(/\b(?:y\s+)?(?:inicia|organiza|empieza|comienza|prepara)\s+(?:una\s+)?sesion(?:\s+automatica)?(?:\s+de\s+dj)?\b/g, " ")
    .replace(/\b(?:auto dj|modo dj)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const goal = directionText
    .replace(/^(?:pon|quiero|reproduce|ponme|ahora quiero|ahora|hazlo|manten|mantén)\s+/, "")
    .replace(/^musica\s+/, "")
    .replace(/^(?:el|la|los|las|un|una)\s+/, "")
    .replace(/\bmas para cantar\b/g, "")
    .replace(/\bpara cantar\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const vocalFocus = /\b(cantar|cantable|karaoke|voz|vocal)\b/.test(normalized);
  const cleanedGoal = goal.replace(/\b(cantar|cantable|karaoke)\b/g, "").replace(/\s+/g, " ").trim();
  if (!cleanedGoal && !vocalFocus) return isExplicitMusicSessionRequest(normalized) ? { ...current } : null;

  return {
    goal: cleanedGoal,
    energy: "steady",
    ...(vocalFocus ? { vocalFocus: true } : {}),
  };
}

function goalTerms(goal: string): string[] {
  const terms = normalizeMusicText(goal)
    .split(" ")
    .filter((term) => term.length > 1 && !STOP_WORDS.has(term));
  return [...new Set(terms.flatMap((term) => ERA_ALIASES[term] ?? [term]))];
}

function metadataTerms(track: TrackMeta): Set<string> {
  return new Set(normalizeMusicText(`${track.title} ${track.artist} ${track.album}`).split(" "));
}

function requestedScenario(goal: string): string | null {
  const value = normalizeMusicText(goal);
  if (/\b(cumpleanos|birthday)\b/.test(value)) return "birthday";
  if (/\b(ninos|ninas|infantil|kids|children)\b/.test(value)) return "kids";
  if (/\b(tomar|cantina|bar|bebida|bebidas|brindis|drinking)\b/.test(value)) return "drinking";
  if (/\b(cantar|cantable|karaoke|vocal)\b/.test(value)) return "sing";
  if (/\b(ambiental|ambient|instrumental)\b/.test(value)) return "ambient";
  if (/\b(bailar|bailable|dance)\b/.test(value)) return "dance";
  if (/\b(fiesta|festejar|festejo|celebrar|celebracion)\b/.test(value)) return "celebration";
  return null;
}

function scoreTrack(
  track: TrackMeta,
  terms: string[],
  direction: MusicDirection,
): number | null {
  const metadata = metadataTerms(track);
  const matchedTerms = terms.filter((term) => metadata.has(term)).length;
  const scenario = requestedScenario(direction.goal);
  const scenarioScore = scenario ? track.moodScores?.[scenario] ?? 0 : 0;
  if (terms.length > 0 && matchedTerms === 0 && scenarioScore < 0.3) return null;

  let score = matchedTerms * 10 + scenarioScore * 40;
  if (direction.energy === "up") {
    if ([...HIGH_ENERGY_HINTS].some((hint) => metadata.has(hint))) score += 4;
    if ([...LOW_ENERGY_HINTS].some((hint) => metadata.has(hint))) score -= 2;
  }
  const vocalHintCount = [...VOCAL_HINTS].filter((hint) => metadata.has(hint)).length;
  if (direction.vocalFocus && vocalHintCount === 0) return null;
  if (direction.vocalFocus) score += vocalHintCount * 4;
  return score;
}

/**
 * Selects only from the user's local library. It ranks textual metadata hints
 * and avoids recent tracks when alternatives exist; it does not infer BPM,
 * inspect audio waveforms, or claim genre/emotion detection.
 */
export function selectTracksForDirection(
  tracks: TrackMeta[],
  direction: MusicDirection,
  limit = 50,
): TrackMeta[] {
  const terms = goalTerms(direction.goal);
  if (!terms.length && !direction.vocalFocus && direction.energy !== "up") return [];
  if (
    !terms.length &&
    direction.energy === "up" &&
    !tracks.some((track) => [...HIGH_ENERGY_HINTS].some((hint) => metadataTerms(track).has(hint)))
  ) return [];
  return tracks
    .map((track, index) => ({ track, index, score: scoreTrack(track, terms, direction) }))
    .filter((item): item is { track: TrackMeta; index: number; score: number } => item.score !== null)
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, Math.max(0, limit))
    .map(({ track }) => track);
}

export function selectNextTrack(
  tracks: TrackMeta[],
  currentId: string | null,
  recentTrackIds: string[],
  direction: MusicDirection,
): TrackMeta | null {
  const candidates = selectTracksForDirection(
    tracks.filter((track) => track.id !== currentId),
    direction,
    tracks.length,
  );
  const notRecentlyPlayed = candidates.filter((track) => !recentTrackIds.includes(track.id));
  return notRecentlyPlayed[0] ?? candidates[0] ?? null;
}

/**
 * Auto DJ always considers the complete local library. Text, mood and vocal
 * hints are soft preferences; when metadata has no literal match, rhythm is
 * still used to find the closest available alternative instead of stopping.
 */
export function selectAutoDjCandidates(
  tracks: TrackMeta[],
  _direction: MusicDirection,
): TrackMeta[] {
  return tracks;
}

function requestedEnergy(direction: MusicDirection): "up" | "down" | "steady" {
  if (direction.energy === "up") return "up";
  const goal = normalizeMusicText(direction.goal);
  if (ACTIVITY_ENERGY_HINTS.up.some((hint) => goal.includes(hint))) return "up";
  if (ACTIVITY_ENERGY_HINTS.down.some((hint) => goal.includes(hint))) return "down";
  return "steady";
}

function scoreAutoDjTrack(track: TrackMeta, currentTrack: TrackMeta | null, direction: MusicDirection, terms: string[]): number {
  const metadata = metadataTerms(track);
  const matchedTerms = terms.filter((term) => metadata.has(term)).length;
  const textAffinity = terms.length ? matchedTerms / terms.length : 0;
  const vocalHintCount = [...VOCAL_HINTS].filter((hint) => metadata.has(hint)).length;
  const targetEnergy = requestedEnergy(direction);
  let score = textAffinity * 8;
  if (direction.mood && direction.mood !== "normal") {
    score += Math.max(0, Math.min(1, track.moodScores?.[direction.mood] ?? 0)) * 36;
  }
  const scenario = requestedScenario(direction.goal);
  if (scenario) score += Math.max(0, Math.min(1, track.moodScores?.[scenario] ?? 0)) * 40;

  // Rhythm and beat compatibility are the main selection criteria.
  const hasReliableTempo = Boolean(track.bpm && (track.bpmConfidence ?? 0) >= 0.25);
  if (currentTrack?.bpm && hasReliableTempo && (currentTrack.bpmConfidence ?? 0) >= 0.25) {
    score += scoreTempoCompatibility(currentTrack.bpm, track.bpm) * 48;
  } else if (hasReliableTempo) {
    score += 7 + (track.bpmConfidence ?? 0) * 5;
  }
  score += Math.max(0, Math.min(1, track.beatStrength ?? 0)) * 16;

  if (track.energyLevel !== undefined) {
    const target = targetEnergy === "up" ? 0.78 : targetEnergy === "down" ? 0.3 : 0.53;
    score += (1 - Math.min(1, Math.abs(track.energyLevel - target))) * 10;
  }
  if (targetEnergy === "up") {
    score += Math.max(0, Math.min(1, track.impactStrength ?? 0)) * 6;
    if ([...HIGH_ENERGY_HINTS].some((hint) => metadata.has(hint))) score += 2;
  } else if (targetEnergy === "down" && [...LOW_ENERGY_HINTS].some((hint) => metadata.has(hint))) {
    score += 2;
  }
  if (direction.vocalFocus && vocalHintCount > 0) score += Math.min(4, vocalHintCount);
  if (currentTrack?.musicalKey && track.musicalKey &&
      (currentTrack.keyConfidence ?? 0) >= 0.25 && (track.keyConfidence ?? 0) >= 0.25) {
    score += scoreHarmonicCompatibility(currentTrack.musicalKey, track.musicalKey) * 8;
  }
  return score;
}

/**
 * Explains the actual measurable signals used for an Auto DJ choice.
 * It never claims to detect a genre, emotion or musical drop from filenames.
 */
export function explainAutoDjSelection(
  currentTrack: TrackMeta | null,
  selectedTrack: TrackMeta,
  direction: MusicDirection,
): string {
  const reasons: string[] = [];
  if (direction.mood && direction.mood !== "normal" && (selectedTrack.moodScores?.[direction.mood] ?? 0) >= 0.3) {
    reasons.push("está clasificada localmente en el ambiente " + direction.mood);
  }
  if (
    currentTrack?.bpm && selectedTrack.bpm &&
    (currentTrack.bpmConfidence ?? 0) >= 0.25 &&
    (selectedTrack.bpmConfidence ?? 0) >= 0.25
  ) {
    reasons.push(`su pulso de ${Math.round(selectedTrack.bpm)} BPM es compatible con los ${Math.round(currentTrack.bpm)} BPM de la canción anterior`);
  }
  if ((selectedTrack.beatStrength ?? 0) >= 0.35) reasons.push("tiene un pulso rítmico bien marcado");
  if (requestedEnergy(direction) === "up" && (selectedTrack.impactStrength ?? 0) >= 0.35) {
    reasons.push("su energía e impacto son adecuados para mantener la sesión arriba");
  }
  if (direction.goal.trim()) {
    return reasons.length
      ? `La elegí porque ${reasons.join(" y ")}. También tomé “${direction.goal}” como guía; si no había coincidencia literal, prioricé una alternativa cercana por ritmo y energía dentro de tu biblioteca.`
      : `Tomé “${direction.goal}” como guía y elegí una alternativa de tu biblioteca. Esta pista no tenía suficientes datos de BPM o pulso para afirmar una compatibilidad más precisa.`;
  }
  if (reasons.length) return `La elegí porque ${reasons.join(" y ")}.`;
  return "La elegí al azar entre las canciones disponibles que todavía no habías escuchado en esta vuelta de la biblioteca.";
}

/**
 * Avoids current/recent tracks while unplayed alternatives remain. Once a
 * full library cycle is complete, it starts a new randomized cycle, never
 * choosing the current track as its own successor.
 */
export function selectNextAutoDjTrack(
  tracks: TrackMeta[],
  currentId: string | null,
  recentTrackIds: string[],
  direction: MusicDirection,
  random: () => number = Math.random,
): TrackMeta | null {
  const available = tracks.filter((track) => track.id !== currentId);
  if (!available.length) return null;
  const unseen = available.filter((track) => !recentTrackIds.includes(track.id));
  const cycle = unseen.length ? unseen : available;
  const currentTrack = tracks.find((track) => track.id === currentId) ?? null;
  const terms = goalTerms(direction.goal);
  const ranked = cycle.map((track) => ({
    track,
    score: scoreAutoDjTrack(track, currentTrack, direction, terms),
  })).sort((left, right) => right.score - left.score);
  const bestScore = ranked[0]?.score ?? 0;
  const tolerance = Math.max(4, Math.abs(bestScore) * 0.12);
  const shortlist = ranked.filter((item) => item.score >= bestScore - tolerance);
  if (!shortlist.length) return ranked[0]?.track ?? null;
  const value = random();
  const safe = Number.isFinite(value) ? Math.max(0, Math.min(0.999999, value)) : 0;
  return shortlist[Math.floor(safe * shortlist.length)]?.track ?? ranked[0]?.track ?? null;
}

export interface MusicSessionPlan {
  queueIds: string[];
  firstTrack: TrackMeta;
}

/** Builds a session from existing local tracks and the existing Auto DJ ranking engine. */
export function buildMusicSessionPlan(
  tracks: readonly TrackMeta[],
  currentId: string | null,
  recentTrackIds: readonly string[],
  direction: MusicDirection,
  random: () => number = Math.random,
): MusicSessionPlan | null {
  const seen = new Set<string>();
  const uniqueTracks = tracks.filter((track) => {
    if (!track.id || seen.has(track.id)) return false;
    seen.add(track.id);
    return true;
  });
  if (uniqueTracks.length < 2) return null;
  const firstTrack = selectNextAutoDjTrack(
    [...uniqueTracks],
    currentId,
    [...recentTrackIds],
    direction,
    random,
  );
  if (!firstTrack) return null;
  return { queueIds: uniqueTracks.map((track) => track.id), firstTrack };
}

export function readMusicDirection(storage: Storage): MusicDirection {
  try {
    const value: unknown = JSON.parse(storage.getItem("hbg_vibra_music_direction") ?? "null");
    if (
      value &&
      typeof value === "object" &&
      "goal" in value &&
      typeof value.goal === "string" &&
      "energy" in value &&
      (value.energy === "steady" || value.energy === "up")
    ) {
      return {
        goal: value.goal,
        energy: value.energy,
        ...("vocalFocus" in value && value.vocalFocus === true ? { vocalFocus: true } : {}),
        ...("mood" in value && typeof value.mood === "string" && /^[a-z_]{2,24}$/.test(value.mood) ? { mood: value.mood } : {}),
      };
    }
  } catch {
    // Ignore malformed stored session state and start with an empty direction.
  }
  return { goal: "", energy: "steady" };
}
