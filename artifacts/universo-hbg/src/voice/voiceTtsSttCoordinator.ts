/** Small state coordinator for avoiding browser speech synthesis echo in STT. */
export class VoiceTtsSttCoordinator {
  private sessionActive = false;
  private ttsActive = false;

  setSessionActive(active: boolean): void {
    this.sessionActive = active;
    if (!active) this.ttsActive = false;
  }

  beginTts(speechSynthesisAvailable: boolean): boolean {
    if (!speechSynthesisAvailable || !this.sessionActive) return false;
    this.ttsActive = true;
    return true;
  }

  finishTts(): boolean {
    const shouldResume = this.ttsActive && this.sessionActive;
    this.ttsActive = false;
    return shouldResume;
  }

  acceptsRecognitionResult(): boolean {
    return !this.ttsActive;
  }

  isTtsActive(): boolean {
    return this.ttsActive;
  }

  isSessionActive(): boolean {
    return this.sessionActive;
  }
}
