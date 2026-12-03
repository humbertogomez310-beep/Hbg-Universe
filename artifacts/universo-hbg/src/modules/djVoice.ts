export type DjVoiceEnergy = "up" | "steady";

export interface DjVoiceTrack {
  title: string;
  artist: string;
}

const HIGH_ENERGY_LINES = [
  "¡Seguimos con toda la energía! Ahora suena {title}, de {artist}. ¡Que no pare la fiesta!",
  "¡Arriba esa energía! Recibimos {title}, de {artist}. ¡Vamos!",
  "Esto sigue encendido: {title}, de {artist}. ¡Disfrútala!",
];

const STEADY_LINES = [
  "Seguimos disfrutando la música. Ahora suena {title}, de {artist}.",
  "La siguiente en la mezcla es {title}, de {artist}. Quédate en la pista.",
  "VIBRA sigue contigo. Disfruta {title}, de {artist}.",
];

function cleanSpeechText(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function createDjAnnouncement(
  track: DjVoiceTrack,
  energy: DjVoiceEnergy,
  sequence = 0,
): string | null {
  const title = cleanSpeechText(track.title, 90);
  if (!title) return null;
  const artist = cleanSpeechText(track.artist, 70) || "un gran artista";
  const lines = energy === "up" ? HIGH_ENERGY_LINES : STEADY_LINES;
  const safeSequence = Number.isFinite(sequence) ? Math.abs(Math.trunc(sequence)) : 0;
  const template = lines[safeSequence % lines.length];
  return template.replace("{title}", title).replace("{artist}", artist);
}

export function canStartDjAnnouncement(speaking: boolean, pending: boolean): boolean {
  return !speaking && !pending;
}
