# HBG LINGUA GLOBAL 1.0

## Propósito

HBG LINGUA es el único motor local de normalización y clasificación de órdenes habladas para Universo HBG. El micrófono global captura la voz; LINGUA interpreta la frase; el ejecutor central la enruta a HBG Core; y la aplicación propietaria ejecuta la capacidad que haya registrado.

## Flujo

1. VoiceCommandBar captura la transcripción desde el micrófono global existente.
2. El aprendizaje léxico local de INSTINTO puede corregir palabras reconocidas, si el usuario lo habilitó.
3. `lingua.ts` normaliza la frase, reconoce la palabra de activación y clasifica una intención conocida.
4. `actionExecutor.ts` convierte la intención en una acción tipada de HBG Core.
5. HBG Core despacha la acción al handler registrado por la aplicación activa o a la cola temporal de acciones.
6. Si la acción abre una aplicación móvil, Shell cierra el menú superpuesto y muestra el módulo seleccionado.
7. La aplicación responde con el resultado real de la operación y VoiceCommandBar lo presenta/habla.

Las aplicaciones no deben crear parsers de voz paralelos. Pueden registrar capacidades en HBG Core, pero la comprensión del lenguaje pertenece al Universo.

## Activación inicial

La captura reconoce las formas `HBG`, `Oye HBG`, `Hey HBG` y `Hola HBG`; en Android también admite la palabra de activación sola y sus variantes fonéticas normalizadas. También permite dirigirse directamente a `VIBRA` o `INSTINTO`. La palabra de activación puede ir sola o antes de una orden en la misma transcripción.

Ejemplos:
- `HBG`
- `HBG, abre INSTINTO`
- `HBG, sube el volumen`
- `INSTINTO, créame una canción`
- `Oye VIBRA, pausa`

Cuando la palabra HBG se captura sola, el asistente confirma que está listo y, dentro de esa sesión iniciada por el usuario, abre automáticamente una segunda captura breve para recibir la orden. Si no se dice HBG, el micrófono conserva su comportamiento normal de una orden por pulsación. Esto no es escucha permanente: al terminar la orden se cierra la captura. La escucha continua en segundo plano depende de la integración nativa Android y de las capacidades/permisos del dispositivo; no se simula ni se promete en navegador.

## Alcance de esta versión

- Normalización local de acentos, puntuación y espacios.
- Reconocimiento de palabra de activación y direccionamiento por aplicación.
- Comprensión determinista de comandos ya implementados para navegación, INSTINTO y VIBRA.
- Variantes naturales de creación de canción, separadas de órdenes de reproducción.
- La orden de crear canción debe invocar el compositor real de INSTINTO, generar secciones y guardar el borrador; una confirmación verbal por sí sola no cuenta como ejecución.
- En Android, el reconocimiento se pausa mientras HBG habla y se reanuda al terminar para evitar que el micrófono procese la propia respuesta como una nueva orden.
- Despacho a handlers reales mediante HBG Core.
- Respuestas de aclaración cuando una frase no coincide con una intención conocida.

## Seguridad y límites

LINGUA clasifica texto; no otorga permisos. Una intención reconocida no autoriza desarrollo, cambios de código, despliegues ni operaciones protegidas. Las operaciones sensibles deben continuar pasando por HBG Authority y sus guards independientes.

Esta versión no incorpora servicios externos de reconocimiento ni APIs de pago. El reconocimiento de voz del navegador depende del motor que provea el navegador y no garantiza procesamiento offline. Android puede ofrecer reconocimiento local cuando el dispositivo y su paquete de idioma lo soporten.

## Evolución

La escucha en segundo plano, la activación continua de bajo consumo y un registro formal de capacidades con metadatos de permisos/disponibilidad se abordarán como fases posteriores, sin duplicar el motor de comprensión.
