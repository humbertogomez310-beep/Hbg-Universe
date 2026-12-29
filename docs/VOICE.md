# Voz HBG — Manos Libres y canales

## Modo predeterminado

El modo predeterminado es **Wake word** con prefijo obligatorio. La alternativa **Pulsar para hablar (push-to-talk)** se puede elegir en el selector MODO DE VOZ del panel de voz. **Always (legacy)** está deprecado y no se recomienda.

## Prefijo y variantes reconocidas

Standby solo activa al reconocer un prefijo válido seguido por una variante HBG: no basta con escuchar “HBG” aislado.

| Prefijo | Variantes HBG aceptadas | Ejemplo |
|---|---|---|
| oye · hey · hola · okey · okay · ok | HBG · hache be ge / g / k · ache be ge / g / k · h b g · a b g | “hey hache be ge, pausa” |

“HBG, siguiente” sin prefijo y una canción que contenga “HBG siguiente” no despiertan el sistema.

## Sesión wake de 10 segundos

1. Standby escucha/transcribe para detectar exclusivamente wake word con prefijo.
2. Wake reconocido abre sesión, responde por TTS **“¿Dime?”** (configurable mediante la clave local hbg_voice_wake_ack; predeterminado “¿Dime?”) y activa ducking de VIBRA al 20%.
3. Dentro de la sesión, los comandos se dicen sin prefijo. Cada comando recibido reinicia el timeout de 10 segundos; se pueden encadenar “siguiente”, “sube volumen”, “pausa”.
4. Diez segundos sin comando cierran la sesión, liberan ducking y regresan a standby. “cancelar”, “olvídalo” o “adiós HBG” cierran explícitamente la sesión.

El ducking se mantiene durante la sesión, no mediante un timeout fijo de dos segundos.

## Canales separados

- **Chat de texto UNIVERSO → CORE IA:** thread persistente universo.chat.history (hasta 50 mensajes), con Gemini + LINGUA.
- **Wake-word / comandos de Manos Libres:** cada comando es efímero; usa LINGUA + executeVoiceAction, no añade entradas a universo.chat.history ni usa el thread del chat como contexto.
- **Micrófono del chat (voz dentro del chat):** permanece en el mismo thread que el texto del chat.

La tarjeta de interacción de voz es local y temporal; no es historial de chat.

## Push-to-talk

En navegador, abre el selector **MODO DE VOZ** bajo el control de micrófono y elige **Pulsar para hablar**. El botón autoriza una captura puntual sin prefijo; no crea una sesión wake persistente.

## Límites del navegador

Web Speech API puede transcribir música y sonidos ambientales. El filtro de prefijo reduce activaciones falsas, pero la continuidad del micrófono y el servicio ASR dependen del navegador, foco y proveedor. La PWA no dispone de detector permanente nativo garantizado.

## Android

El puente de reconocimiento nativo se mantiene separado. No se añade IA local, Vosk/Whisper, servicios externos nuevos ni costes.


## Control de escucha y pantalla bloqueada

- El botón Manos Libres activa o desactiva completamente el servicio local de palabra de activación.
- «Apágate» o «entra en espera» termina la interacción actual y conserva la detección local de «Oye HBG».
- «Deja de escuchar», «desactiva Manos Libres» o «apaga el micrófono» detiene por completo el servicio; para volver a activarlo se usa el botón con la aplicación visible.
- Mientras Manos Libres está activo, la notificación persistente de Android permite pausar o reanudar la escucha y desactivarla. Los controles pueden estar disponibles en la pantalla bloqueada según los ajustes de notificaciones del dispositivo.
- La pausa desde la notificación detiene la captura, pero conserva el servicio para poder reanudarlo desde esa misma notificación. El estado también se refleja en HBG CORE.
- Android exige iniciar el servicio de micrófono con la aplicación visible y el permiso concedido. No se promete iniciar el micrófono desde cero mediante una orden hablada con el teléfono bloqueado y la escucha desactivada. La PWA no ofrece escucha permanente en segundo plano.
