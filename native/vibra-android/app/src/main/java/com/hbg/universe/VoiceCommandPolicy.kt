package com.hbg.universe

import java.text.Normalizer
import java.util.Locale

/** Explicit global cancellation phrases accepted by Android wake standby. */
internal object VoiceCommandPolicy {
    private val cancellationPhrase = Regex(
        "^(?:cancela|cancelar|cancela la orden|cancela la tarea|cancela eso|cancela todo|detente|deten la orden|deten la tarea|deten eso|interrumpe la orden|interrumpe la tarea)(?: por favor)?$",
    )

    fun isCancellationAllowed(value: String, taskActive: Boolean): Boolean =
        taskActive && isCancellationPhrase(value)

    fun isCancellationPhrase(value: String): Boolean {
        val normalized = Normalizer.normalize(value.lowercase(Locale.ROOT), Normalizer.Form.NFD)
            .replace(Regex("\\p{M}+"), "")
            .replace(Regex("[^\\p{L}\\p{N}\\s]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
        return cancellationPhrase.matches(normalized)
    }
}
