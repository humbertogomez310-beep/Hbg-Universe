export interface HBGProfileProgress {
  visits: number;
  xp: number;
  avatarColor: string;
}

const PROFILE_KEY = "hbg_profile_progress_v1";
const DEFAULT_PROFILE: HBGProfileProgress = { visits: 0, xp: 1250, avatarColor: "#8b5cf6" };
const XP_PER_LEVEL = 2000;

export function getProfileLevel(totalXp: number) {
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, Math.floor(totalXp)) : 0;
  return { level: Math.floor(safeXp / XP_PER_LEVEL) + 1, currentXp: safeXp % XP_PER_LEVEL, xpForNextLevel: XP_PER_LEVEL, totalXp: safeXp };
}
const AVATAR_COLORS = new Set(["#8b5cf6", "#22d3ee", "#d946ef"]);

export function readProfileProgress(): HBGProfileProgress {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return { ...DEFAULT_PROFILE };
    const record = parsed as Record<string, unknown>;
    return {
      visits: typeof record.visits === "number" && Number.isFinite(record.visits) ? Math.max(0, Math.floor(record.visits)) : 0,
      xp: typeof record.xp === "number" && Number.isFinite(record.xp) ? Math.max(0, Math.min(1_000_000_000, Math.floor(record.xp))) : DEFAULT_PROFILE.xp,
      avatarColor: typeof record.avatarColor === "string" && AVATAR_COLORS.has(record.avatarColor) ? record.avatarColor : DEFAULT_PROFILE.avatarColor,
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfileProgress(progress: HBGProfileProgress): void {
  window.localStorage.setItem(PROFILE_KEY, JSON.stringify(progress));
}

export function recordProfileVisit(): HBGProfileProgress {
  const previous = readProfileProgress();
  const progress = {
    ...previous,
    visits: previous.visits + 1,
    xp: previous.visits === 0 ? previous.xp : Math.min(1_000_000_000, previous.xp + 25),
  };
  saveProfileProgress(progress);
  return progress;
}
