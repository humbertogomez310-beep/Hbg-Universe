package com.hbg.universe

/** Bounded retry delays for transient Android speech-recognizer failures. */
internal object VoiceRestartPolicy {
    const val NORMAL_RESTART_DELAY_MS = 450L
    const val NO_SPEECH_RESTART_DELAY_MS = 350L
    const val MAX_CONSECUTIVE_ERRORS = 8

    fun errorDelayMs(consecutiveErrors: Int, recognizerBusy: Boolean = false): Long {
        val attempt = consecutiveErrors.coerceAtLeast(1)
        val exponent = (attempt - 1).coerceAtMost(3)
        val baseDelay = if (recognizerBusy) 1_000L else 500L
        val maximumDelay = if (recognizerBusy) 8_000L else 4_000L
        return (baseDelay * (1L shl exponent)).coerceAtMost(maximumDelay)
    }
}
