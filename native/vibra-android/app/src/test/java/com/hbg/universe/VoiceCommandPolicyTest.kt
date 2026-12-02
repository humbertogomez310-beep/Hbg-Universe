package com.hbg.universe

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VoiceCommandPolicyTest {
    @Test
    fun recognizesExplicitCancellationPhrasesWithoutWakeWord() {
        listOf(
            "Cancela",
            "cancelar",
            "Cancela la orden",
            "Cancela la tarea",
            "Cancela eso",
            "Cancela todo",
            "Detente",
            "Detén la orden",
            "Detén la tarea",
            "Interrumpe la tarea",
            "Cancela por favor",
        ).forEach { assertTrue("Expected cancellation phrase: $it", VoiceCommandPolicy.isCancellationPhrase(it)) }
    }

    @Test
    fun doesNotConfusePauseOrShutdownWithCancellation() {
        listOf("Pausa", "Detén la música", "Apágate", "Sube el volumen", "Oye HBG").forEach {
            assertFalse("Must not classify as cancellation: $it", VoiceCommandPolicy.isCancellationPhrase(it))
        }
    }
}
