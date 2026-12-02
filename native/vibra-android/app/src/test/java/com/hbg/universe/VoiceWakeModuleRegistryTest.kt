package com.hbg.universe

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VoiceWakeModuleRegistryTest {
    @Test
    fun recognizesCurrentPublicWakePhrasesAndAliases() {
        val cases = listOf(
            "oye hbg" to "hbg",
            "oye vibra" to "vibra",
            "oye instinto" to "instinto",
        )
        cases.forEach { (phrase, expectedId) ->
            val match = VoiceWakeModuleRegistry.match(phrase)
            assertNotNull("Expected wake phrase: $phrase", match)
            assertEquals(expectedId, match?.module?.id)
            assertEquals("", match?.remainder)
        }
    }

    @Test
    fun keepsCommandAfterWakePhraseForSingleUtteranceExecution() {
        val match = VoiceWakeModuleRegistry.match("oye vibra pon musica")
        assertNotNull(match)
        assertEquals("vibra", match?.module?.id)
        assertEquals("pon musica", match?.remainder)
    }

    @Test
    fun rejectsModuleNamesMentionedInsideOrdinaryConversation() {
        assertNull(VoiceWakeModuleRegistry.match("ayer dije oye vibra"))
        assertNull(VoiceWakeModuleRegistry.match("estoy hablando de instinto"))
        assertNull(VoiceWakeModuleRegistry.match("abre qr"))
        assertNull(VoiceWakeModuleRegistry.match("oye qr"))
        assertNull(VoiceWakeModuleRegistry.match("oye chatgpt"))
    }

    @Test
    fun requiresTheExplicitApprovedOyePrefix() {
        assertNull(VoiceWakeModuleRegistry.match("vibra pon musica"))
        assertNull(VoiceWakeModuleRegistry.match("hola vibra"))
        assertNull(VoiceWakeModuleRegistry.match("para instinto"))
        assertNull(VoiceWakeModuleRegistry.match("hey hbg"))
    }

    @Test
    fun privateOrUnimplementedModulesAreNotExposedByThePublicWakeRegistry() {
        assertNull(VoiceWakeModuleRegistry.findById("chatgpt"))
        assertNull(VoiceWakeModuleRegistry.findById("terminador"))
        assertNull(VoiceWakeModuleRegistry.findById("qr"))
        assertFalse(VoiceWakeModuleRegistry.notificationPhrases().contains("Terminador"))
    }

    @Test
    fun notificationListsOnlyCurrentPublicWakeTargets() {
        val phrases = VoiceWakeModuleRegistry.notificationPhrases()
        assertTrue(phrases.contains("Oye VIBRA"))
        assertTrue(phrases.contains("Oye INSTINTO"))
        assertFalse(phrases.contains("Oye QR"))
    }
}
