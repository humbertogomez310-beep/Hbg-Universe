export type VoiceErrorCategory =
  | "permission-denied"
  | "microphone-unavailable"
  | "browser-unsupported"
  | "recognition-service-blocked"
  | "other";

export type VoicePlatform = "android-chrome" | "ios-safari" | "desktop" | "other";

export function classifyVoiceError(code: string): VoiceErrorCategory {
  if (code === "not-allowed" || code === "permission-denied") return "permission-denied";
  if (code === "audio-capture") return "microphone-unavailable";
  if (code === "service-not-allowed") return "recognition-service-blocked";
  if (code === "unsupported") return "browser-unsupported";
  return "other";
}

export function detectVoicePlatform(userAgent: string): VoicePlatform {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua) && /safari/.test(ua) && !/crios|fxios/.test(ua)) return "ios-safari";
  if (/android/.test(ua) && /chrome|chromium/.test(ua)) return "android-chrome";
  if (/windows|macintosh|mac os|linux/.test(ua)) return "desktop";
  return "other";
}

/** Gives actionable microphone/recognition instructions without requesting permission itself. */
export function getVoiceErrorGuidance(code: string, platform: VoicePlatform): string {
  const category = classifyVoiceError(code);
  if (category === "permission-denied") {
    if (platform === "android-chrome") {
      return "Permiso de micrófono denegado. En Android Chrome: toca el icono de controles junto a la dirección del sitio → Permisos → Micrófono → Permitir; recarga la página.";
    }
    if (platform === "ios-safari") {
      return "Permiso de micrófono denegado. En iPhone: Ajustes → Apps → Safari → Micrófono → Permitir; vuelve a abrir la app web.";
    }
    return "Permiso de micrófono denegado. En escritorio: abre el candado/controles junto a la dirección del sitio → Micrófono → Permitir; recarga la página.";
  }
  if (category === "microphone-unavailable") {
    return "Micrófono no disponible. Comprueba que esté conectado, sin silenciar y permitido en los ajustes del sistema y del navegador.";
  }
  if (category === "browser-unsupported") {
    if (platform === "ios-safari") {
      return "Navegador no compatible con reconocimiento Web Speech en esta versión de Safari. Actualiza iOS/Safari; la disponibilidad puede variar por versión.";
    }
    if (platform === "android-chrome") {
      return "Navegador no compatible. Actualiza Chrome para Android y comprueba que el sitio se abra mediante HTTPS.";
    }
    return "Navegador no compatible. Prueba una versión actual de Chrome o Edge y abre el sitio mediante HTTPS.";
  }
  if (category === "recognition-service-blocked") {
    if (platform === "android-chrome") {
      return "Servicio de reconocimiento bloqueado. Revisa los permisos de Chrome y el servicio de voz de Google/Android; vuelve a habilitar el reconocimiento y recarga.";
    }
    if (platform === "ios-safari") {
      return "Servicio de reconocimiento bloqueado por Safari o el sistema. Revisa permisos de Safari y Dictado en Ajustes; la función puede no estar disponible en esta versión.";
    }
    return "Servicio de reconocimiento bloqueado. Revisa los permisos del navegador, la política del dispositivo y que el servicio de voz esté habilitado.";
  }
  return "No se pudo iniciar el reconocimiento. Revisa la conexión, permisos y disponibilidad del servicio de voz.";
}

export interface VoiceAvailability {
  speechRecognition: boolean;
  speechSynthesis: boolean;
  availableSynthesisVoices: number;
}

export function detectVoiceAvailability(
  speechRecognition: boolean,
  speechSynthesis: boolean,
  availableSynthesisVoices: number,
): VoiceAvailability {
  return {
    speechRecognition,
    speechSynthesis,
    availableSynthesisVoices: Math.max(0, Math.floor(availableSynthesisVoices)),
  };
}
