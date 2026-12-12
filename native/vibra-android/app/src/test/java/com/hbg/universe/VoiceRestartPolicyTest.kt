package com.hbg.universe

import org.junit.Assert.assertEquals
import org.junit.Test

class VoiceRestartPolicyTest {
    @Test
    fun normalAndNoSpeechRestartsUseShortBoundedIntervals() {
        assertEquals(450L, VoiceRestartPolicy.NORMAL_RESTART_DELAY_MS)
        assertEquals(350L, VoiceRestartPolicy.NO_SPEECH_RESTART_DELAY_MS)
    }

    @Test
    fun repeatedIdleTimeoutsIncreaseRestartDelayWithinOneSecond() {
        assertEquals(350L, VoiceRestartPolicy.noSpeechRestartDelayMs(1))
        assertEquals(500L, VoiceRestartPolicy.noSpeechRestartDelayMs(2))
        assertEquals(750L, VoiceRestartPolicy.noSpeechRestartDelayMs(3))
        assertEquals(1_000L, VoiceRestartPolicy.noSpeechRestartDelayMs(4))
        assertEquals(1_000L, VoiceRestartPolicy.noSpeechRestartDelayMs(20))
    }

    @Test
    fun watchdogHasStageTimeoutsAndLimitedRecovery() {
        assertEquals(15_000L, VoiceRestartPolicy.STARTUP_WATCHDOG_MS)
        assertEquals(30_000L, VoiceRestartPolicy.READY_WATCHDOG_MS)
        assertEquals(45_000L, VoiceRestartPolicy.SPEECH_WATCHDOG_MS)
        assertEquals(10_000L, VoiceRestartPolicy.FINAL_RESULT_WATCHDOG_MS)
        assertEquals(3, VoiceRestartPolicy.MAX_WATCHDOG_RECOVERIES)
        assertEquals(1_000L, VoiceRestartPolicy.watchdogRecoveryDelayMs(1))
        assertEquals(2_000L, VoiceRestartPolicy.watchdogRecoveryDelayMs(2))
        assertEquals(3_000L, VoiceRestartPolicy.watchdogRecoveryDelayMs(3))
        assertEquals(3_000L, VoiceRestartPolicy.watchdogRecoveryDelayMs(10))
    }

    @Test
    fun transientErrorsUseBoundedExponentialBackoff() {
        assertEquals(500L, VoiceRestartPolicy.errorDelayMs(1))
        assertEquals(1_000L, VoiceRestartPolicy.errorDelayMs(2))
        assertEquals(2_000L, VoiceRestartPolicy.errorDelayMs(3))
        assertEquals(4_000L, VoiceRestartPolicy.errorDelayMs(4))
        assertEquals(4_000L, VoiceRestartPolicy.errorDelayMs(8))
    }

    @Test
    fun recognizerBusyGetsLongerRecoveryWindow() {
        assertEquals(1_000L, VoiceRestartPolicy.errorDelayMs(1, recognizerBusy = true))
        assertEquals(2_000L, VoiceRestartPolicy.errorDelayMs(2, recognizerBusy = true))
        assertEquals(4_000L, VoiceRestartPolicy.errorDelayMs(3, recognizerBusy = true))
        assertEquals(8_000L, VoiceRestartPolicy.errorDelayMs(4, recognizerBusy = true))
        assertEquals(8_000L, VoiceRestartPolicy.errorDelayMs(8, recognizerBusy = true))
    }
}
