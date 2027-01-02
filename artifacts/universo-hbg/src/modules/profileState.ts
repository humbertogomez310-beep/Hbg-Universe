export interface HBGProfileProgress {
  visits: number;
  xp: number;
  avatarColor: string;
}

const PROFILE_KEY = "hbg_profile_progress_v3";
const LEGACY_PROFILE_KEY = "hbg_profile_progress_v2";
const VISIT_SESSION_KEY = "hbg_universe_visit_recorded_v1";
const DEFAULT_PROFILE: HBGProfileProgress = { visits: 0, xp: 0, avatarColor: "#8b5cf6" };
const XP_PER_LEVEL = 2000;
const XP_PER_UNIVERSE_VISIT = 100;

export function getProfileLevel(totalXp: number) {
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, Math.floor(totalXp)) : 0;
  return { level: 12 + Math.floor(safeXp / XP_PER_LEVEL), currentXp: safeXp % XP_PER_LEVEL, xpForNextLevel: XP_PER_LEVEL, totalXp: safeXp };
}
const AVATAR_COLORS = new Set(["#8b5cf6", "#22d3ee", "#d946ef"]);

export function readProfileProgress(): HBGProfileProgress {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) {
      // One-time migration: the OWNER requested a fresh XP bar. Preserve visit
      // history and avatar choice, but never carry the old accumulated XP forward.
      const legacyV2Raw = window.localStorage.getItem(LEGACY_PROFILE_KEY);
      if (legacyV2Raw) {
        const legacy: unknown = JSON.parse(legacyV2Raw);
        const record = typeof legacy === "object" && legacy !== null && !Array.isArray(legacy)
          ? legacy as Record<string, unknown>
          : {};
        const migrated = {
          visits: typeof record.visits === "number" && Number.isFinite(record.visits) ? Math.max(0, Math.floor(record.visits)) : 0,
          xp: 0,
          avatarColor: typeof record.avatarColor === "string" && AVATAR_COLORS.has(record.avatarColor) ? record.avatarColor : DEFAULT_PROFILE.avatarColor,
        };
        window.localStorage.setItem(PROFILE_KEY, JSON.stringify(migrated));
        return migrated;
      }
      const legacyV1Raw = window.localStorage.getItem("hbg_profile_progress_v1");
      if (!legacyV1Raw) return { ...DEFAULT_PROFILE };
      const legacy: unknown = JSON.parse(legacyV1Raw);
      const legacyColor = typeof legacy === "object" && legacy !== null && !Array.isArray(legacy)
        ? (legacy as Record<string, unknown>).avatarColor
        : undefined;
      const migrated = {
        ...DEFAULT_PROFILE,
        avatarColor: typeof legacyColor === "string" && AVATAR_COLORS.has(legacyColor) ? legacyColor : DEFAULT_PROFILE.avatarColor,
      };
      window.localStorage.setItem(PROFILE_KEY, JSON.stringify(migrated));
      return migrated;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return { ...DEFAULT_PROFILE };
    const record = parsed as Record<string, unknown>;
    return {
      visits: typeof record.visits === "number" && Number.isFinite(record.visits) ? Math.max(0, Math.floor(record.visits)) : 0,
      xp: typeof record.xp === "number" && Number.isFinite(record.xp) ? Math.max(0, Math.min(1_000_000_000, Math.floor(record.xp))) : 0,
      avatarColor: typeof record.avatarColor === "string" && AVATAR_COLORS.has(record.avatarColor) ? record.avatarColor : DEFAULT_PROFILE.avatarColor,
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}
export function saveProfileProgress(progress: HBGProfileProgress): void {
  window.localStorage.setItem(PROFILE_KEY, JSON.stringify(progress));
}

/** Counts one real application entry per browser tab session, never a Profile screen visit. */
export function recordUniverseVisit(): HBGProfileProgress {
  const previous = readProfileProgress();
  try {
    if (window.sessionStorage.getItem(VISIT_SESSION_KEY) === "1") return previous;
    window.sessionStorage.setItem(VISIT_SESSION_KEY, "1");
  } catch {
    // If session storage is blocked, count this app boot once; callers mount this once.
  }
  const isFirstRecordedVisit = previous.visits === 0;
  const progress = {
    ...previous,
    visits: previous.visits + 1,
    xp: isFirstRecordedVisit ? previous.xp : Math.min(1_000_000_000, previous.xp + XP_PER_UNIVERSE_VISIT),
  };
  saveProfileProgress(progress);
  return progress;
}
