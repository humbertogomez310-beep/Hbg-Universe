import type { VoiceAction } from "../voice/lingua.ts";
import type { HBGActionName } from "./types.ts";

export interface HBGVoiceActionRequest {
  name: HBGActionName;
  payload?: Record<string, unknown>;
}

/**
 * Canonical translation from LINGUA's music intents to HBG CORE actions.
 * This module only describes the request; it never authorizes or executes it.
 */
export function mapVoiceActionToHBGRequest(
  action: VoiceAction,
): HBGVoiceActionRequest | null {
  switch (action.type) {
    case "PLAY":
    case "RESUME":
      return { name: "music.play" };
    case "PAUSE":
    case "STOP":
      return { name: "music.pause" };
    case "NEXT":
      return { name: "music.next" };
    case "PREVIOUS":
      return { name: "music.previous" };
    case "SET_SHUFFLE":
      return { name: "music.shuffle", payload: { enabled: action.value } };
    case "SET_REPEAT":
      return { name: "music.repeat", payload: { mode: action.value ? "all" : "off" } };
    case "SET_MOOD":
      return { name: "music.mood", payload: { mode: action.mood } };
    case "SET_DIRECTION":
      return { name: "music.direct", payload: { text: action.text } };
    case "SET_AUTO_DJ":
      return { name: "music.autoDj", payload: { enabled: action.enabled } };
    case "SET_PARTY":
      return { name: "music.party", payload: { enabled: action.enabled } };
    case "SET_VOLUME":
      return { name: "music.volume", payload: { volume: action.volume } };
    case "PLAYLIST_CREATE":
      return {
        name: "music.playlist",
        payload: { mode: "create", name: action.name, ...(action.query ? { query: action.query } : {}) },
      };
    case "PLAYLIST_ADD":
    case "PLAYLIST_REMOVE":
    case "PLAYLIST_PLAY":
      return {
        name: "music.playlist",
        payload: {
          mode: action.type === "PLAYLIST_ADD" ? "add" : action.type === "PLAYLIST_REMOVE" ? "remove" : "play",
          name: action.name,
        },
      };
    case "PLAY_TRACK":
    case "SEARCH_MUSIC":
      return { name: "music.search", payload: { query: action.query } };
    case "SEARCH_FREE_MUSIC":
      return { name: "music.search", payload: { query: action.query?.trim() ?? "" } };
    case "SCAN_MUSIC_LIBRARY":
      return { name: "music.scanLibrary" };
    default:
      return null;
  }
}

/** Stable target label for diagnostics and Terminador plan descriptions. */
export function getVoiceActionTargetName(action: VoiceAction): string | undefined {
  return mapVoiceActionToHBGRequest(action)?.name ??
    (action.type === "NOW_PLAYING" ? "music.currentTrack" : undefined);
}
