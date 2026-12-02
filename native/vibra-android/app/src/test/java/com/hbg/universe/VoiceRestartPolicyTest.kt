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
