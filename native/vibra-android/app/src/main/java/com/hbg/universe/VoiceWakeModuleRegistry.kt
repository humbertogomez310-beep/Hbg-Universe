package com.hbg.universe

import java.text.Normalizer
import java.util.Locale

/** Explicit allowlist of public wake targets. Private OWNER infrastructure is never wakeable. */
internal object VoiceWakeModuleRegistry {
    data class Module(val id: String, val spokenName: String, val aliases: List<String>, val commandPrefix: String, val publicWakeEnabled: Boolean = true)
    data class Match(val module: Module, val remainder: String)

    private val modules = listOf(
        Module("hbg", "HBG", listOf("hbg"), "HBG"),
        Module("vibra", "VIBRA", listOf("vibra", "bibra"), "VIBRA"),
        Module("instinto", "INSTINTO", listOf("instinto"), "INSTINTO"),
    )
    private val orderedAliases = modules.filter { it.publicWakeEnabled }
        .flatMap { module -> module.aliases.map { alias -> alias to module } }
        .sortedByDescending { it.first.length }
    private val wakePrefixes = setOf("hola", "hey", "ei", "ey", "oye", "ok", "okay", "okey")

    fun findById(id: String): Module? = modules.firstOrNull { it.publicWakeEnabled && it.id == id }

    private fun canonicalizeSpeech(input: String): String =
        Normalizer.normalize(input.lowercase(Locale.ROOT), Normalizer.Form.NFD)
            .replace(Regex("\\p{M}+"), "")
            .replace(Regex("[^\\p{L}\\p{N}\\s]"), " ")
            .replace(Regex("(.)\\1{1,}"), "$1")
            .replace(Regex("\\s+"), " ")
            .trim()
            .replace(Regex("^ola(?=\\s)"), "hola")
            .replace(Regex("^(?:ei|ey)(?=\\s)"), "hey")

    /** Matches an approved greeting prefix followed by a public module name. */
    fun match(normalized: String): Match? {
        val value = canonicalizeSpeech(normalized)
        val firstSpace = value.indexOf(' ')
        if (firstSpace <= 0) return null
        val prefix = value.substring(0, firstSpace)
        if (prefix !in wakePrefixes) return null
        val afterPrefix = value.substring(firstSpace + 1).trim()
        for ((alias, module) in orderedAliases) {
            if (afterPrefix == alias) return Match(module, "")
            if (afterPrefix.startsWith("$alias ")) return Match(module, afterPrefix.removePrefix(alias).trim())
        }
        return null
    }

    fun notificationPhrases(): String =
        modules.filter { it.publicWakeEnabled }.joinToString(" · ") {
            "Hola " + it.spokenName + " / Hey " + it.spokenName + " / Ok " + it.spokenName
        }
}
