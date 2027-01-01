export interface VoiceCommandExample {
  label: string;
  phrases: string[];
}

export interface VoiceCommandGroup {
  id: "general" | "vibra" | "instinto";
  label: string;
  description: string;
  commands: VoiceCommandExample[];
}

/**
 * Reference catalog for commands currently classified by HBG LINGUA and
 * routed through existing HBG Core actions. Keep examples aligned with tests.
 */
export const VOICE_COMMAND_CATALOG: readonly VoiceCommandGroup[] = [
  {
    id: "general",
    label: "UNIVERSO",
    description: "Ayuda y navegación entre aplicaciones.",
    commands: [
      { label: "Despertar y abrir una aplicación", phrases: ["Oye HBG", "Hey HBG", "Hola HBG", "OK HBG", "Oye HBG, abre INSTINTO", "Oye HBG, abre VIBRA", "Oye HBG, abre AUTO DJ", "Oye HBG, abre PERFIL", "Oye HBG, abre ADN DIGITAL", "Oye HBG, abre QR RESTAURANT", "Abre VIBRA", "Abre INSTINTO", "Llévame a INSTINTO", "Entra a VIBRA", "Cambia a INSTINTO"] },
      { label: "Volver al menú principal", phrases: ["Regresa al menú principal", "Vuelve al inicio", "Llévame a HBG Core", "Abre el centro de control"] },
      { label: "Cancelar una orden en curso", phrases: ["Cancela", "Cancela la orden", "Cancela la tarea", "Detente"] },
      { label: "Entrar en espera (mantiene la palabra de activación)", phrases: ["Apágate", "Duerme", "Entra en espera"] },
      { label: "Desactivar completamente la escucha", phrases: ["Deja de escuchar", "Desactiva Manos Libres", "Desactiva la escucha", "Ya no escuches"] },
      { label: "Pedir ayuda", phrases: ["Qué puedo hacer", "Qué puedes hacer en VIBRA", "Qué hace INSTINTO"] },
    ],
  },
  {
    id: "vibra",
    label: "VIBRA",
    description: "Control de música y reproducción.",
    commands: [
      { label: "Reproducir", phrases: ["Pon música", "Ponme música", "Ponme algo de música", "Quiero música", "Quiero escuchar música", "Me puedes poner música", "Quiero que pongas música", "Reproduce música", "Haz sonar la música", "Pon al play"] },
      { label: "Pausar", phrases: ["Pausa", "Páusalo", "Pon pausa", "Ponlo en pausa", "Detén la música"] },
      { label: "Continuar", phrases: ["Continúa", "Sigue reproduciendo", "Reanúdalo", "Quita la pausa"] },
      { label: "Cambiar canción", phrases: ["Siguiente canción", "Canción anterior", "Qué canción está sonando"] },
      { label: "Explicar selección DJ", phrases: ["Por qué esta canción", "Por qué puso esa canción", "Por qué eligió esta pista"] },
      { label: "Controlar volumen", phrases: ["Sube el volumen", "Bájale un poquito", "Pon el volumen al 50%"] },
      { label: "Dirección musical", phrases: ["Pon música para brincar", "Pon música para tomar", "Ponme corridos", "Pon corridos tumbados", "Pon regional mexicano", "Más bailable", "Más para cantar"] },
      { label: "DJ y ambiente", phrases: ["Activa Auto DJ", "Activa modo fiesta", "Activa modo fiesta PRO"] },
      { label: "Playlists", phrases: ["Crea playlist rock", "Reproduce mi playlist favoritos"] },
      { label: "Biblioteca y búsqueda", phrases: ["Escanea mi música", "Importa mi biblioteca musical", "Busca música gratuita", "Búscame una canción", "Encuentra canciones de jazz", "Busca música gratuita para bailar", "Pon música para bailar"] },
    ],
  },
  {
    id: "instinto",
    label: "INSTINTO",
    description: "Acceso e información de la aplicación.",
    commands: [
      { label: "Abrir INSTINTO", phrases: ["Abre INSTINTO", "Llévame a INSTINTO"] },
      { label: "Consultar funciones", phrases: ["Qué hace INSTINTO", "Qué puedo hacer en INSTINTO"] },
      { label: "Crear contenido", phrases: ["INSTINTO, créame una canción", "Quiero que me compongas una canción", "Escribe una letra sobre mi vida"] },
    ],
  },
] as const;
