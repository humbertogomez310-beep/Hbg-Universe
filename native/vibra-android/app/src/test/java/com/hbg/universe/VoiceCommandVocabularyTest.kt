package com.hbg.universe

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class VoiceCommandVocabularyTest {
    @Test
    fun biasingPhrasesAreUniqueAndNonBlank() {
        assertTrue(VoiceCommandVocabulary.biasingPhrases.isNotEmpty())
        assertTrue(VoiceCommandVocabulary.biasingPhrases.all { it.isNotBlank() })
        assertEquals(
            VoiceCommandVocabulary.biasingPhrases.size,
            VoiceCommandVocabulary.biasingPhrases.distinctBy { it.lowercase() }.size,
        )
    }

    @Test
    fun vocabularyCoversThePublicWakeTargetsAndCorePlaybackCommands() {
        val phrases = VoiceCommandVocabulary.biasingPhrases.map { it.lowercase() }.toSet()
        listOf(
            "oye hbg", "oye vibra", "oye instinto",
            "pon música", "pausa", "reanuda",
            "siguiente canción", "canción anterior",
            "activa auto dj", "cancela la orden", "corridos", "corridos tumbados", "regional mexicano",
            "abre auto dj", "abre perfil", "abre adn digital", "abre qr restaurant",
        ).forEach { assertTrue("Missing HBG phrase: $it", it in phrases) }
    }

    @Test
    fun vocabularyDoesNotExposePrivateOwnerOrDevelopmentCommands() {
        val phrases = VoiceCommandVocabulary.biasingPhrases.joinToString(" ").lowercase()
        assertTrue(!phrases.contains("terminador"))
        assertTrue(!phrases.contains("modifica código"))
        assertTrue(!phrases.contains("desarrollo"))
    }
}
