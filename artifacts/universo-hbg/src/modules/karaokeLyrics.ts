export interface KaraokeLyricLine {
  timeMs: number;
  text: string;
}

/**
 * Parse local LRC lyrics. Multiple timestamps on one line are expanded into
 * separate entries; metadata tags and malformed timestamps are ignored.
 */
export function parseLrcLyrics(source: string): KaraokeLyricLine[] {
  const lines: KaraokeLyricLine[] = [];
  for (const rawLine of source.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const timestamps: number[] = [];
    const timestampPattern = /\[(\d{1,3}):([0-5]?\d)(?:[.:](\d{1,3}))?\]/g;
    let match: RegExpExecArray | null;
    while ((match = timestampPattern.exec(rawLine)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fraction = match[3] ?? "";
      const milliseconds = fraction ? Number(fraction.padEnd(3, "0").slice(0, 3)) : 0;
      timestamps.push((minutes * 60 + seconds) * 1000 + milliseconds);
    }
    if (!timestamps.length) continue;
    const text = rawLine.replace(timestampPattern, "").trim();
    if (!text) continue;
    for (const timeMs of timestamps) lines.push({ timeMs, text });
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

/** Find the last lyric line whose timestamp is not later than playback time. */
export function findActiveLyricIndex(
  lines: readonly KaraokeLyricLine[],
  currentTimeSeconds: number,
): number {
  if (!lines.length || !Number.isFinite(currentTimeSeconds) || currentTimeSeconds < 0) return -1;
  const targetMs = currentTimeSeconds * 1000;
  let low = 0;
  let high = lines.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (lines[middle].timeMs <= targetMs) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
}
