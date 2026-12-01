# Universo HBG — Fase 1: estabilidad, APK e instalación

## Objetivo de la fase

Entregar una primera versión instalable y verificable de Universo HBG para pruebas reales en Android. La meta no es completar la visión final de VIBRA ni de las demás aplicaciones; es asegurar que la base actual se pueda abrir, utilizar, probar y corregir sin regresiones.

## Criterios de aceptación

### 1. Compilación y distribución
- La rama de integración oficial es `deploy/pwa-render`.
- El flujo CI instala dependencias bloqueadas, compila la PWA local-first y ejecuta las pruebas.
- El proyecto Android compila con Java 17, Android SDK 35 y Gradle 8.9.
- Se ejecutan las pruebas unitarias Android antes de empaquetar.
- El APK debug se genera desde el commit integrado más reciente, se valida que no esté vacío y se publica como artefacto con SHA-256 e información de compilación.
- No se considera entregado un APK hasta comprobar que el flujo terminó correctamente y que el artefacto existe.

### 2. Aplicación y navegación
- La aplicación abre en Universo HBG sin depender de cargar la interfaz desde un servidor remoto.
- La navegación entre Universo y los módulos funciona.
- La flecha superior de regreso aparece en los módulos y devuelve a la pantalla inicial de Universo.
- El botón físico/gestual Atrás de Android conserva su comportamiento existente.
- La interfaz respeta los espacios del sistema en Android 15 y no queda debajo de la barra de estado, recorte de pantalla o navegación.

### 3. VIBRA: reproductor funcional
- Se conserva el reproductor actual; no se reemplaza por la futura experiencia emocional.
- El usuario puede conceder o denegar el permiso de biblioteca musical.
- VIBRA puede enumerar los archivos de audio accesibles mediante MediaStore.
- Reproducción, pausa, pista siguiente/anterior, posición, volumen, cola, aleatorio y repetición deben funcionar sin errores.
- Los archivos originales permanecen en el dispositivo y no se cargan a servidores.
- Si un formato o archivo no es compatible con el motor multimedia del dispositivo, la aplicación debe manejar el error sin bloquearse ni detener el resto de la interfaz.
- Las interrupciones de voz no deben perder la pista, posición o estado de reproducción; una pausa explícita del usuario no debe revertirse automáticamente.

### 4. Voz: adaptación al dispositivo
- No se fija `es-MX` ni ninguna otra variante regional como idioma obligatorio.
- El reconocimiento nativo utiliza el reconocedor local de Android y consulta los idiomas instalados que el dispositivo declara disponibles.
- La selección respeta el orden de idiomas preferidos del sistema: coincidencia regional exacta, misma lengua y, si no existe coincidencia, otro modelo local instalado.
- No se descargan modelos automáticamente ni se cambia silenciosamente a reconocimiento remoto.
- Si el dispositivo no ofrece reconocimiento local o no tiene un modelo utilizable, se informa con claridad y se mantiene desactivada la escucha; no se finge que funciona.
- La captura de voz del navegador utiliza el idioma preferido del dispositivo/navegador, no un locale regional fijo; si el motor informa que no admite ese idioma, prueba las demás preferencias del dispositivo y después el código base de cada idioma.
- La respuesta hablada usa las voces que expone el motor TTS del dispositivo: primero intenta una voz sin requisito de red y coincidente con el idioma del sistema; si no existe, puede utilizar la voz que el propio motor del dispositivo ofrece, indicando si requiere red.
- El micrófono solo se activa por acción del usuario, con permiso y notificación de servicio cuando corresponde. Debe poder detenerse desde la aplicación o la notificación. La reproducción iniciada por comandos de voz se permite solo mientras Manos Libres está activado y la política vuelve a exigir gesto del usuario al detenerlo.
- El reconocimiento local y la síntesis de voz se validan por separado: que el dispositivo pueda hablar no garantiza que tenga un modelo local de reconocimiento, y viceversa.

### 5. Seguridad y privacidad
- La aplicación conserva el acceso local a archivos de audio y la navegación WebView limitada a los recursos empaquetados.
- Los permisos de audio y micrófono se solicitan cuando se necesitan y se explican.
- No se exponen secretos ni credenciales en la aplicación, el APK, el repositorio o los registros.
- Los errores de servicios del dispositivo se informan sin enviar audio a servicios externos como sustituto silencioso del reconocimiento local.

## Pruebas obligatorias en el teléfono Android
1. Instalar el APK de la compilación verificada y abrir Universo HBG.
2. Entrar a VIBRA y regresar mediante la flecha superior.
3. Probar Atrás físico/gestual de Android.
4. Conceder permiso de música y comprobar que aparecen los archivos locales.
5. Reproducir, pausar, avanzar, retroceder y cambiar volumen.
6. Probar cola, aleatorio y repetición.
7. Bloquear/desbloquear pantalla durante reproducción y verificar recuperación.
8. Probar micrófono con permiso concedido y denegado.
9. Probar manos libres, frase de activación, comando, respuesta hablada, comando de voz para reproducir música y reanudación de escucha.
10. Confirmar qué idioma local se seleccionó y si la voz TTS funciona sin conexión o requiere la red del motor del dispositivo.
11. Registrar cualquier demora de audio, cierre, congelamiento, permiso inesperado o pérdida de estado.
12. Medir por separado la demora antes de que empiece la respuesta hablada, la velocidad de locución y las pausas entre respuestas; no ajustar la velocidad para corregir una demora de inicio.

## Fuera del alcance de esta fase
- Detección emocional completa de VIBRA, inferencia de tristeza/alegría/enojo o adaptación musical emocional avanzada.
- Sustituir o rediseñar el reproductor actual.
- Completar todos los Mood Engines o convertirlos en una experiencia emocional final.
- Backend permanente, sincronización multi-dispositivo, infraestructura de escala y equipo de soporte.
- Monetización completa, suscripciones y lanzamiento público.
- Construcción de nuevas aplicaciones o modalidades de QR Restaurant.

## Auditoría viva de experiencia real — 1 de diciembre de 2026

### Reportes confirmados por el propietario

- **Espera por voz:** comprobado en el teléfono; después de «apágate», decir «HBG» vuelve a activar el sistema.
- **Reproducción por voz:** «pon música» no inicia la reproducción; algunas formas naturales de dar órdenes no se reconocen consistentemente.
- **Respuesta de activación:** al decir «Oye HBG» no llega una confirmación hablada inmediata; el usuario repite la frase y aparecen activaciones repetidas.
- **Latencia:** la respuesta después de una orden tarda más de lo aceptable.
- **Interfaz:** el historial persistente de voz ocupa espacio como si fuera un chat; se requiere mostrar solo la última transcripción y respuesta por unos segundos.

### Causas técnicas encontradas

- HBG LINGUA ya reconocía la orden básica «pon música», pero VIBRA solo intentaba reanudar una pista seleccionada. No iniciaba la primera pista local cuando aún no había una selección.
- VIBRA lee la biblioteca desde IndexedDB al montarse; la orden podía llegar antes de finalizar la lectura.
- El procesamiento de voz esperaba la lectura y escritura del perfil de aprendizaje de INSTINTO antes de interpretar el texto.
- Android ejecutaba resultados parciales con fragmentos de órdenes como «pon» y podía descartar el resultado final completo; además, no siempre enviaba una señal final de confirmación hablada para la frase de activación sola.
- La interfaz guardaba hasta 50 mensajes de voz en localStorage y los mostraba permanentemente.

### Correcciones en la rama `feat/voice-fast-response-natural-commands-2026-12-01`

- Ampliación de variantes naturales de reproducción en HBG LINGUA y pruebas de regresión, conservando el clasificador global y las búsquedas de canciones por nombre.
- `music.play` reanuda la pista seleccionada o inicia la primera pista local disponible. Si la lectura inicial aún no terminó, consulta IndexedDB bajo demanda.
- Los resultados parciales solo preparan la activación; las acciones se ejecutan con la transcripción final completa, para no disparar «pon» antes de que llegue «música».
- Android envía una confirmación cuando el resultado final contiene solo la frase de activación. No habla durante resultados parciales para no cortar «Oye HBG, pon música» dicho de corrido.
- El perfil personal de aprendizaje se carga en segundo plano. HBG LINGUA clasifica primero y las correcciones personales solo se aplican cuando el texto original no se reconoce. La persistencia del aprendizaje no bloquea el comando.
- Las acciones que tardan más de 350 ms reciben una confirmación breve mientras continúan; las acciones rápidas no agregan locución innecesaria.
- El historial permanente se sustituye por una tarjeta temporal con transcripción reconocida y respuesta HBG; desaparece a los 8 segundos. Los errores de ejecución de una orden también son temporales; solo los problemas de micrófono/servicio que requieren intervención permanecen visibles. Se limpian las claves antiguas del historial local.

### Validación pendiente

- Ejecutar pruebas HBG LINGUA, executor, TypeScript, PWA y Android.
- Integrar únicamente con CI verde y generar APK desde el commit integrado.
- En el teléfono: decir «Oye HBG» y comprobar «Sí, dime»; probar «pon música» sin pista seleccionada y con una pista ya seleccionada; probar otras formulaciones; medir la demora de respuesta y comprobar que la tarjeta desaparece a los 8 segundos.
- La prueba física solo se considera superada cuando el propietario confirma el resultado.

## Regla de cierre

La fase 1 se cierra únicamente cuando la compilación Android pasa, el APK verificable se instala en un dispositivo real, se completan las pruebas obligatorias y los defectos críticos encontrados se corrigen y vuelven a probar. Una compilación exitosa por sí sola no demuestra que la aplicación esté estable en un teléfono.
