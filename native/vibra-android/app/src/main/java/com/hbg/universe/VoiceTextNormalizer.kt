package com.hbg.universe

import java.text.Normalizer
import java.util.Locale

/** Shared, allocation-conscious normalization for local voice transcripts. */
internal object VoiceTextNormalizer {
    private val combiningMarks = Regex("\\p{M}+")
    private val nonWordCharacters = Regex("[^\\p{L}\\p{N}\\s]")
    private val repeatedWhitespace = Regex("\\s+")
    private val spelledHbg = Regex("\\bhache\\s+(?:be|ve)\\s+ge\\b")
    private val spacedHbg = Regex("\\bh\\s+[bv]\\s+g\\b")
    private val hvg = Regex("\\bhvg\\b")

    fun normalize(value: String): String {
        var normalized = Normalizer.normalize(value.lowercase(Locale.ROOT), Normalizer.Form.NFD)
        normalized = combiningMarks.replace(normalized, "")
        normalized = nonWordCharacters.replace(normalized, " ")
        normalized = repeatedWhitespace.replace(normalized, " ").trim()
        normalized = spelledHbg.replace(normalized, "hbg")
        normalized = spacedHbg.replace(normalized, "hbg")
        return hvg.replace(normalized, "hbg")
    }
}
