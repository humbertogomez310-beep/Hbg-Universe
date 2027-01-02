package com.hbg.universe

/**
 * Owns one temporary Android audio-focus lease for an active voice interaction.
 * A denied request is non-fatal: in-app audio ducking continues independently.
 */
internal class VoiceAudioFocusLease(
    private val requestFocus: () -> Boolean,
    private val abandonFocus: () -> Unit,
) {
    private var acquired = false

    @Synchronized
    fun acquire(): Boolean {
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
        if (!acquired) return
        acquired = false
        try {
            abandonFocus()
        } catch (_: Exception) {
            // Focus cleanup must never interrupt voice or media lifecycle cleanup.
        }
    }
}
