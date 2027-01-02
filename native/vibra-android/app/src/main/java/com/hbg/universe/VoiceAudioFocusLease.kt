package com.hbg.universe

/**
 * Owns temporary Android audio-focus leases for active voice interaction and TTS.
 * A denied request is non-fatal: in-app audio ducking continues independently.
 */
internal class VoiceAudioFocusLease(
    private val requestFocus: () -> Boolean,
    private val abandonFocus: () -> Unit,
) {
    private var references = 0
    private var acquired = false

    @Synchronized
    fun acquire(): Boolean {
        references += 1
        if (acquired) return true
        val granted = try {
            requestFocus()
        } catch (_: Exception) {
            false
        }
        acquired = granted
        return granted
    }

    @Synchronized
    fun release() {
        if (references == 0) return
        references -= 1
        if (references > 0 || !acquired) return
        acquired = false
        try {
            abandonFocus()
        } catch (_: Exception) {
            // Focus cleanup must never interrupt voice or media lifecycle cleanup.
        }
    }

    /** Force-clears every outstanding lease when the owning Activity is destroyed. */
    @Synchronized
    fun releaseAll() {
        references = 0
        if (!acquired) return
        acquired = false
        try {
            abandonFocus()
        } catch (_: Exception) {
            // Activity teardown must continue even if the platform rejects cleanup.
        }
    }
}
