package com.hbg.universe

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VoiceWakeModuleRegistryTest {
    @Test
    fun recognizesHolaHeyAndOkForEveryPublicModule() {
        val cases = listOf(
            "hola hbg" to "hbg", "hey hbg" to "hbg", "ok hbg" to "hbg",
            "okay hbg" to "hbg", "okey hbg" to "hbg", "oye hbg" to "hbg",
            "ola hbg" to "hbg", "holaaaa hbg" to "hbg", "heyyyy hbg" to "hbg",
            "okkk hbg" to "hbg", "hola vibra" to "vibra", "hey vibra" to "vibra",
            "ok vibra" to "vibra", "oye vibra" to "vibra", "hola bibra" to "vibra",
            "hey instinto" to "instinto", "hola instintooo" to "instinto",
            "ok instinto" to "instinto", "oye instinto" to "instinto",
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
        val match = VoiceWakeModuleRegistry.match("hey vibra pon musica")
        assertNotNull(match)
        assertEquals("vibra", match?.module?.id)
        assertEquals("pon musica", match?.remainder)
    }

    @Test
    fun acceptsPausesAndPunctuationBetweenPrefixModuleAndCommand() {
        val match = VoiceWakeModuleRegistry.match("Hola,   VIBRA... pon música")
        assertNotNull(match)
        assertEquals("vibra", match?.module?.id)
        assertEquals("pon musica", match?.remainder)
    }

    @Test
    fun rejectsModuleNamesMentionedInsideOrdinaryConversationOrWithoutPrefix() {
        assertNull(VoiceWakeModuleRegistry.match("ayer dije oye vibra"))
        assertNull(VoiceWakeModuleRegistry.match("estoy hablando de instinto"))
        assertNull(VoiceWakeModuleRegistry.match("vibra pon musica"))
        assertNull(VoiceWakeModuleRegistry.match("instinto"))
        assertNull(VoiceWakeModuleRegistry.match("abre qr"))
        assertNull(VoiceWakeModuleRegistry.match("hola qr"))
        assertNull(VoiceWakeModuleRegistry.match("hey chatgpt"))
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
        assertTrue(phrases.contains("Hola HBG"))
        assertTrue(phrases.contains("Hey VIBRA"))
        assertTrue(phrases.contains("Ok INSTINTO"))
        assertFalse(phrases.contains("Oye QR"))
    }
}
