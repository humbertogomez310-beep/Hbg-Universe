package com.hbg.universe

/**
 * Small, domain-specific phrase bias for the existing on-device command recognizer.
 * This improves HBG vocabulary recognition; it is not an ASR model.
 * Keep aligned with artifacts/universo-hbg/src/voice/voiceCommandCatalog.ts.
 */
internal object VoiceCommandVocabulary {
    val biasingPhrases: List<String> = listOf(
        "Hola HBG", "Hey HBG", "Oye HBG", "Ok HBG",
        "Hola VIBRA", "Hey VIBRA", "Oye VIBRA", "Ok VIBRA",
        "Hola INSTINTO", "Hey INSTINTO", "Oye INSTINTO", "Ok INSTINTO",
        "abre Universo", "abre HBG Core", "abre VIBRA", "abre INSTINTO", "abre Auto DJ", "abre Perfil", "abre ADN Digital", "abre QR Restaurant",
        "pon música", "ponme música", "reproduce música", "pausa", "pon pausa",
        "reanuda", "sigue reproduciendo", "siguiente canción", "canción anterior",
        "qué canción está sonando", "por qué esta canción",
        "sube el volumen", "baja el volumen", "ajusta el volumen",
        "Auto DJ", "activa Auto DJ", "desactiva Auto DJ",
        "modo fiesta", "modo fiesta PRO", "activa modo fiesta",
        "más bailable", "más para cantar", "más energía", "música tranquila",
        "música romántica", "música para bailar", "música para cantar",
        "música de antes", "música viejita", "playlist", "lista de reproducción",
        "crea playlist", "reproduce mi playlist", "busca una canción",
        "escanea mi música", "importa mi biblioteca musical",
        "crea una canción", "escribe una letra", "genera una idea",
        "cancela la orden", "cancela la tarea", "detente",
        "desactiva Manos Libres", "deja de escuchar", "entra en espera",
        "salsa", "bachata", "merengue", "cumbia", "reggaetón", "corridos", "corridos tumbados", "regional mexicano", "norteño", "banda", "ranchera", "mariachi",
        "rock", "pop", "jazz", "karaoke",
    )
}
