package com.hbg.universe

import java.util.Locale

/** Chooses only language tags and voices that the current Android engine reports. */
internal object SpeechLocaleSelector {
    fun normalizeLanguageTag(value: String): String? {
        val candidate = value.trim().replace('_', '-')
        if (candidate.isEmpty()) return null
        val locale = Locale.forLanguageTag(candidate)
        if (locale.language.isBlank() || locale.language.equals("und", ignoreCase = true)) return null
        return locale.toLanguageTag()
    }

    fun selectInstalledLanguage(deviceLocaleTag: String, installedLanguageTags: List<String>): String? =
        selectInstalledLanguage(listOf(deviceLocaleTag), installedLanguageTags)

    fun selectInstalledLanguage(deviceLocaleTags: List<String>, installedLanguageTags: List<String>): String? {
        val installed = installedLanguageTags.mapNotNull(::normalizeLanguageTag)
        if (installed.isEmpty()) return null
        val preferred = deviceLocaleTags.mapNotNull(::normalizeLanguageTag)

        for (deviceTag in preferred) {
            installed.firstOrNull { it.equals(deviceTag, ignoreCase = true) }?.let { return it }
            val deviceLanguage = Locale.forLanguageTag(deviceTag).language
            if (deviceLanguage.isNotBlank()) {
                installed.firstOrNull {
                    Locale.forLanguageTag(it).language.equals(deviceLanguage, ignoreCase = true)
                }?.let { return it }
            }
        }
        return installed.first()
    }

    fun selectPreferredLanguage(deviceLocaleTags: List<String>, availableLanguageTags: List<String>): String? {
        val available = availableLanguageTags.mapNotNull(::normalizeLanguageTag)
        if (available.isEmpty()) return null
        val preferred = deviceLocaleTags.mapNotNull(::normalizeLanguageTag)
        for (deviceTag in preferred) {
            available.firstOrNull { it.equals(deviceTag, ignoreCase = true) }?.let { return it }
            val deviceLanguage = Locale.forLanguageTag(deviceTag).language
            if (deviceLanguage.isNotBlank()) {
                available.firstOrNull {
                    Locale.forLanguageTag(it).language.equals(deviceLanguage, ignoreCase = true)
                }?.let { return it }
            }
        }
        return null
    }

    /**
     * Selects an installed offline voice only. If no offline voice matches the
     * device language preferences, use another offline voice rather than
     * silently sending speech to a network-backed TTS provider.
     */
    fun <T> selectOfflineVoice(
        voices: List<T>,
        preferredLocales: List<Locale>,
        isOffline: (T) -> Boolean,
        localeOf: (T) -> Locale,
    ): T? {
        val offlineVoices = voices.filter(isOffline)
        return selectBestVoice(offlineVoices, preferredLocales, localeOf)
            ?: offlineVoices.firstOrNull()
    }

    fun <T> selectBestVoice(
        voices: List<T>,
        preferredLocale: Locale,
        localeOf: (T) -> Locale,
    ): T? = selectBestVoice(voices, listOf(preferredLocale), localeOf)

    fun <T> selectBestVoice(
        voices: List<T>,
        preferredLocales: List<Locale>,
        localeOf: (T) -> Locale,
    ): T? {
        if (voices.isEmpty()) return null
        for (preferredLocale in preferredLocales) {
            val preferredTag = normalizeLanguageTag(preferredLocale.toLanguageTag())
            if (preferredTag != null) {
                voices.firstOrNull {
                    normalizeLanguageTag(localeOf(it).toLanguageTag())
                        ?.equals(preferredTag, ignoreCase = true) == true
                }?.let { return it }
            }
            val preferredLanguage = preferredLocale.language
            if (preferredLanguage.isNotBlank()) {
                voices.firstOrNull {
                    localeOf(it).language.equals(preferredLanguage, ignoreCase = true)
                }?.let { return it }
            }
        }
        return if (preferredLocales.isEmpty()) voices.first() else null
    }
}
