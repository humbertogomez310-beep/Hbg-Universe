export type VoiceMode = "wake-word" | "push-to-talk" | "always";
export function readVoiceMode(storage?: Pick<Storage, "getItem">): VoiceMode {
  try {
    const value = storage?.getItem("hbg_voice_mode") ?? (typeof localStorage !== "undefined" ? localStorage.getItem("hbg_voice_mode") : null);
    if (value === "push-to-talk" || value === "always" || value === "wake-word") return value;
  } catch {}
  return "wake-word";
}
export function shouldAcceptBrowserVoiceResult(input: { voiceMode: VoiceMode; buttonAuthorized: boolean; wakePhrasePresent: boolean; sessionActive?: boolean }): boolean {
  if (input.buttonAuthorized) return true;
  if (input.voiceMode === "push-to-talk") return false;
  if (input.voiceMode === "always") return true;
  return input.wakePhrasePresent || input.sessionActive === true;
}

export function isWakeOnlyUtterance(input: { wakePhrasePresent: boolean; commandText: string }): boolean {
  return input.wakePhrasePresent && input.commandText.trim().length === 0;
}
