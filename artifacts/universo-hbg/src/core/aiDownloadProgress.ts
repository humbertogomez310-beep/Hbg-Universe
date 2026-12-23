export interface DownloadProgressSnapshot {
  loadedMB: number;
  totalMB: number;
  speedMBps: number;
  etaSeconds: number | null;
  paused: boolean;
  progress: number;
  text: string;
}

interface DownloadSample { loadedBytes: number; at: number; }

const MB = 1024 * 1024;
const WINDOW_MS = 5_000;
const PAUSED_MS = 10_000;

function formatEta(seconds: number): string {
  if (seconds <= 0) return "ETA 0";
  if (seconds < 60) return "ETA menos de 1 min";
  if (seconds > 60 * 60) return "ETA > 1 hora";
  return `ETA ${Math.ceil(seconds / 60)} min`;
}

/** Tracks byte-level download progress using a rolling five-second speed window. */
export function createDownloadProgressTracker(totalBytes: number) {
  const safeTotal = Math.max(0, totalBytes);
  let loadedBytes = 0;
  let lastByteAt: number | null = null;
  const samples: DownloadSample[] = [];

  function snapshot(now = Date.now()): DownloadProgressSnapshot {
    const cutoff = now - WINDOW_MS;
    while (samples.length > 2 && samples[1].at < cutoff) samples.shift();
    const baseline = samples.find((sample) => sample.at <= cutoff) ?? samples[0];
    const elapsedMs = baseline ? now - baseline.at : 0;
    const deltaBytes = baseline ? Math.max(0, loadedBytes - baseline.loadedBytes) : 0;
    const speedMBps = elapsedMs > 0 ? deltaBytes / MB / (elapsedMs / 1000) : 0;
    const complete = safeTotal > 0 && loadedBytes >= safeTotal;
    const paused = !complete && lastByteAt !== null && now - lastByteAt > PAUSED_MS;
    const etaSeconds = complete ? 0 : speedMBps > 0 ? Math.max(0, safeTotal - loadedBytes) / MB / speedMBps : null;
    const loadedMB = loadedBytes / MB;
    const totalMB = safeTotal / MB;
    const sizeText = `${loadedMB.toFixed(1)} / ${totalMB.toFixed(1)} MB`;
    const speedText = speedMBps > 0 ? `${speedMBps.toFixed(1)} MB/s` : "— MB/s";
    const etaText = paused
      ? "Conexión pausada. Reintentando..."
      : etaSeconds === null
        ? "ETA calculándose…"
        : formatEta(etaSeconds);
    return {
      loadedMB,
      totalMB,
      speedMBps,
      etaSeconds,
      paused,
      progress: safeTotal > 0 ? Math.min(1, loadedBytes / safeTotal) : 0,
      text: `${sizeText} · ${speedText} · ${etaText}`,
    };
  }

  function update(nextLoadedBytes: number, now = Date.now()): DownloadProgressSnapshot {
    const next = Math.max(loadedBytes, Math.max(0, nextLoadedBytes));
    if (next > loadedBytes) lastByteAt = now;
    loadedBytes = next;
    if (!samples.length || samples[samples.length - 1].loadedBytes !== loadedBytes) {
      samples.push({ loadedBytes, at: now });
    }
    return snapshot(now);
  }

  return { update, snapshot };
}
