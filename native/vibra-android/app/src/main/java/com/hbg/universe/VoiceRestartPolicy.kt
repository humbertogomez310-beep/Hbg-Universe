package com.hbg.universe

/** Bounded retry delays for transient Android speech-recognizer failures. */
internal object VoiceRestartPolicy {
    const val NORMAL_RESTART_DELAY_MS = 450L
    const val NO_SPEECH_RESTART_DELAY_MS = 350L
    const val MAX_CONSECUTIVE_ERRORS = 8
    const val MAX_WATCHDOG_RECOVERIES = 3
    const val STARTUP_WATCHDOG_MS = 15_000L
    const val READY_WATCHDOG_MS = 30_000L
    const val SPEECH_WATCHDOG_MS = 45_000L
    const val FINAL_RESULT_WATCHDOG_MS = 10_000L

    fun watchdogRecoveryDelayMs(attempt: Int): Long =
        (attempt.coerceAtLeast(1) * 1_000L).coerceAtMost(3_000L)

    /** Gradually lengthens idle no-speech recovery while keeping wake gaps bounded. */
    fun noSpeechRestartDelayMs(consecutiveTimeouts: Int): Long = when (consecutiveTimeouts.coerceAtLeast(1)) {
        1 -> NO_SPEECH_RESTART_DELAY_MS
        2 -> 500L
        3 -> 750L
        else -> 1_000L
    }

    fun errorDelayMs(consecutiveErrors: Int, recognizerBusy: Boolean = false): Long {
        val attempt = consecutiveErrors.coerceAtLeast(1)
        val exponent = (attempt - 1).coerceAtMost(3)
        val baseDelay = if (recognizerBusy) 1_000L else 500L
        val maximumDelay = if (recognizerBusy) 8_000L else 4_000L
        return (baseDelay * (1L shl exponent)).coerceAtMost(maximumDelay)
    }
}
