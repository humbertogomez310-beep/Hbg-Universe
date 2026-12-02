package com.hbg.universe

/**
 * Explicit allowlist of public wake targets.
 *
 * Add a module here only after its application is implemented, registered as
 * public in HBG, and approved for voice entry. Private OWNER infrastructure
 * (including Terminador IA) must never be added to this public registry.
 */
internal object VoiceWakeModuleRegistry {
    data class Module(
        val id: String,
        val spokenName: String,
        val aliases: List<String>,
        val commandPrefix: String,
        val publicWakeEnabled: Boolean = true,
    )

    data class Match(
        val module: Module,
        val remainder: String,
    )

    // Extension point for future implemented public modules (for example QR).
    // Keep this list explicit: an unimplemented or private module is not wakeable.
    private val modules = listOf(
        Module(
            id = "chatgpt",
            spokenName = "ChatGPT",
            aliases = listOf("chatgpt", "chat gpt", "chat ge pe te"),
            commandPrefix = "HBG",
        ),
        Module(
            id = "hbg",
            spokenName = "HBG",
            aliases = listOf("hbg"),
            commandPrefix = "HBG",
        ),
        Module(
            id = "vibra",
            spokenName = "VIBRA",
            aliases = listOf("vibra"),
            commandPrefix = "VIBRA",
        ),
        Module(
            id = "instinto",
            spokenName = "INSTINTO",
            aliases = listOf("instinto"),
            commandPrefix = "INSTINTO",
        ),
    )

    private val orderedAliases = modules
        .filter { it.publicWakeEnabled }
        .flatMap { module -> module.aliases.map { alias -> alias to module } }
        .sortedByDescending { it.first.length }

    fun findById(id: String): Module? =
        modules.firstOrNull { it.publicWakeEnabled && it.id == id }

    /** Matches only a phrase at the beginning, never a name mentioned mid-sentence. */
    fun match(normalized: String): Match? {
        val value = normalized.trim()
        val withoutIntro = value.replace(
            Regex("^(?:(?:oye|hey|hola)\\s+)?(?:(?:por|para)\\s+)?"),
            "",
        )
        for ((alias, module) in orderedAliases) {
            if (withoutIntro == alias) return Match(module, "")
            if (withoutIntro.startsWith("$alias ")) {
                return Match(module, withoutIntro.removePrefix(alias).trim())
            }
        }
        return null
    }

    fun notificationPhrases(): String =
        modules.filter { it.publicWakeEnabled }
            .joinToString("», «") { "Oye ${it.spokenName}" }
}
