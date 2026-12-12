package com.hbg.universe

import org.junit.Assert.assertEquals
import org.junit.Test

class VoiceTextNormalizerTest {
    @Test
    fun removesAccentsAndPunctuationAndCollapsesWhitespace() {
        assertEquals(
            "oye hbg pon la cancion siguiente",
            VoiceTextNormalizer.normalize("  ¡Oye HBG, pon la canción   siguiente!  "),
        )
    }

    @Test
    fun normalizesSpelledHbgVariants() {
        assertEquals("oye hbg", VoiceTextNormalizer.normalize("Oye Hache Be Ge"))
        assertEquals("oye hbg", VoiceTextNormalizer.normalize("Oye H B G"))
        assertEquals("oye hbg", VoiceTextNormalizer.normalize("Oye HVG"))
    }

    @Test
    fun keepsOriginalWordsAndDigitsAvailableForCommandMatching() {
        assertEquals(
            "sube el volumen 10",
            VoiceTextNormalizer.normalize("SUBE el volumen 10"),
        )
    }
}
