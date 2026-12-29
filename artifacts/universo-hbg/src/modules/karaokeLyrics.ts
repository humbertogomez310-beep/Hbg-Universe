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

export function parsePlainTextLyrics(source:string,durationSeconds:number):KaraokeLyricLine[]{const lines=source.replace(/^\uFEFF/,"").split(/\r?\n/).map(l=>l.trim()).filter(Boolean);if(!lines.length)return [];const total=Number.isFinite(durationSeconds)&&durationSeconds>0?durationSeconds*1000:lines.length*4000;return lines.map((text,index)=>({timeMs:Math.round(index/lines.length*total),text}));}
export function parseSrtLyrics(source:string):KaraokeLyricLine[]{const result:KaraokeLyricLine[]=[];const blocks=source.replace(/^\uFEFF/,"").split(/\r?\n\s*\r?\n/);const re=/(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/;for(const block of blocks){const parts=block.split(/\r?\n/),cue=parts.find(l=>re.test(l));if(!cue)continue;const m=re.exec(cue);if(!m)continue;const timeMs=((+m[1]*3600+ +m[2]*60+ +m[3])*1000)+ +m[4],text=parts.slice(parts.indexOf(cue)+1).join(" ").replace(/<[^>]+>/g,"").trim();if(text)result.push({timeMs,text});}return result.sort((a,b)=>a.timeMs-b.timeMs);}
export function parseLyricsFile(source:string,filename:string,durationSeconds:number):KaraokeLyricLine[]{const ext=filename.toLowerCase().split(".").pop();if(ext==="lrc")return parseLrcLyrics(source);if(ext==="srt")return parseSrtLyrics(source);return parsePlainTextLyrics(source,durationSeconds);}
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
