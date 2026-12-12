package com.hbg.universe

import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SpeechLocaleSelectorTest {
    @Test
    fun selectsExactInstalledDeviceLocale() {
        assertEquals(
            "es-MX",
            SpeechLocaleSelector.selectInstalledLanguage("es-MX", listOf("en-US", "es-ES", "es-MX")),
        )
    }

    @Test
    fun fallsBackToSameLanguageWhenExactRegionIsUnavailable() {
        assertEquals(
            "es-ES",
            SpeechLocaleSelector.selectInstalledLanguage("es-MX", listOf("en-US", "es-ES")),
        )
    }

    @Test
    fun prefersSupportedSpanishModelBeforeAnInstalledEnglishFallback() {
        assertEquals(
            "es-ES",
            SpeechLocaleSelector.selectPreferredLanguage(listOf("es-MX"), listOf("en-US", "es-ES")),
        )
    }

    @Test
    fun doesNotTreatAnUnrelatedInstalledLanguageAsThePreferredModel() {
        assertNull(SpeechLocaleSelector.selectPreferredLanguage(listOf("es-MX"), listOf("en-US", "fr-FR")))
    }

    @Test
    fun preservesDeviceLocaleForDownloadWhenProviderSupportListIsEmpty() {
        assertEquals(
            "es-MX",
            SpeechLocaleSelector.selectModelDownloadLanguage(listOf("es-MX"), emptyList()),
        )
    }

    @Test
    fun prefersProviderSupportedSpanishVariantForModelDownload() {
        assertEquals(
            "es-ES",
            SpeechLocaleSelector.selectModelDownloadLanguage(listOf("es-MX"), listOf("en-US", "es-ES")),
        )
    }

    @Test
    fun usesAnInstalledLanguageWhenDeviceLanguageIsUnavailable() {
        assertEquals(
            "fr-FR",
            SpeechLocaleSelector.selectInstalledLanguage("es-MX", listOf("fr-FR", "en-US")),
        )
    }

    @Test
    fun respectsOrderedDeviceLanguagePreferencesBeforeArbitraryFallback() {
        assertEquals(
            "fr-FR",
            SpeechLocaleSelector.selectInstalledLanguage(
                listOf("de-DE", "fr-CA"),
                listOf("fr-FR", "en-US"),
            ),
        )
    }

    @Test
    fun honorsPrimaryLanguageBeforeAnExactMatchInASecondaryLanguage() {
        assertEquals(
            "en-GB",
            SpeechLocaleSelector.selectInstalledLanguage(
                listOf("en-US", "es-MX"),
                listOf("en-GB", "es-MX"),
            ),
        )
    }

    @Test
    fun returnsNullWhenNoInstalledLanguageIsReported() {
        assertNull(SpeechLocaleSelector.selectInstalledLanguage("es-MX", emptyList()))
    }

    @Test
    fun normalizesUnderscoreLocaleTags() {
        assertEquals("pt-BR", SpeechLocaleSelector.normalizeLanguageTag("pt_BR"))
    }

    @Test
    fun selectsMatchingVoicesInSystemPreferenceOrder() {
        val voices = listOf(
            TestVoice(Locale.US, "English"),
            TestVoice(Locale("es", "ES"), "Spanish"),
            TestVoice(Locale.FRANCE, "French"),
        )
        assertEquals("Spanish", SpeechLocaleSelector.selectBestVoice(voices, Locale("es", "ES")) { it.locale }?.name)
        assertEquals("Spanish", SpeechLocaleSelector.selectBestVoice(voices, Locale("es", "MX")) { it.locale }?.name)
        assertEquals("English", SpeechLocaleSelector.selectBestVoice(voices, Locale.UK) { it.locale }?.name)
        assertNull(SpeechLocaleSelector.selectBestVoice(emptyList<TestVoice>(), Locale.US) { it.locale })
        assertNull(SpeechLocaleSelector.selectBestVoice(voices, Locale.JAPAN) { it.locale })
        assertEquals("English", SpeechLocaleSelector.selectBestVoice(voices, listOf(Locale.UK, Locale("es", "ES"))) { it.locale }?.name)
    }

    private data class TestVoice(val locale: Locale, val name: String)
}
