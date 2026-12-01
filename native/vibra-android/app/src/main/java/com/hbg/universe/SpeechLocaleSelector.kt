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

    fun selectInstalledLanguage(deviceLocaleTag: String, installedLanguageTags: List<String>): String? {
        val installed = installedLanguageTags.mapNotNull(::normalizeLanguageTag)
        if (installed.isEmpty()) return null

        val deviceTag = normalizeLanguageTag(deviceLocaleTag)
        val deviceLanguage = deviceTag?.let { Locale.forLanguageTag(it).language }
        if (deviceTag != null) {
            installed.firstOrNull { it.equals(deviceTag, ignoreCase = true) }?.let { return it }
        }
        if (!deviceLanguage.isNullOrBlank()) {
            installed.firstOrNull {
                Locale.forLanguageTag(it).language.equals(deviceLanguage, ignoreCase = true)
            }?.let { return it }
        }
        return installed.first()
    }

    fun <T> selectBestVoice(
        voices: List<T>,
        preferredLocale: Locale,
        localeOf: (T) -> Locale,
    ): T? {
        if (voices.isEmpty()) return null
        val preferredTag = normalizeLanguageTag(preferredLocale.toLanguageTag())
        val preferredLanguage = preferredLocale.language
        if (preferredTag != null) {
            voices.firstOrNull {
                normalizeLanguageTag(localeOf(it).toLanguageTag())
                    ?.equals(preferredTag, ignoreCase = true) == true
            }?.let { return it }
        }
        if (preferredLanguage.isNotBlank()) {
            voices.firstOrNull {
                localeOf(it).language.equals(preferredLanguage, ignoreCase = true)
            }?.let { return it }
        }
        return voices.first()
    }
}
