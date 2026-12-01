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

## Estado de experiencia real — 1 de diciembre de 2026

Observaciones reportadas durante pruebas en el teléfono Android 15:

- La frase de activación «Oye HBG» requiere varios intentos en algunas ocasiones.
- «Oye HBG, sube el volumen» fue reconocido, pero el asistente pidió una aclaración y no cambió el volumen.
- Después de «apágate», el usuario intentó interrumpir con «No, espera» y no pudo cancelar el apagado.

Diagnóstico de código confirmado antes de corregir:

- El servicio Android usaba únicamente la primera alternativa final de SpeechRecognizer e ignoraba los resultados parciales.
- El cierre de voz detenía el servicio nativo completo, impidiendo que la frase de activación pudiera volver a despertarlo.
- El ajuste relativo de volumen dependía de un valor en caché de HBG, que podía no estar inicializado o estar desactualizado.

Correcciones integradas mediante PR #75 en el commit `0a6f1cc0f6d0970a6b97c553654daf3314150e39`:

- «Apágate» pasa a significar espera/standby en Android: el detector local se conserva para responder de nuevo a «Oye HBG». En navegador, donde no existe un detector nativo persistente, se detiene la captura.
- El reconocimiento Android aprovecha resultados parciales para activar con la frase sola o para despachar una frase seguida de un comando; también busca entre alternativas finales la que contiene la frase de activación. Se evita ejecutar dos veces el mismo comando.
- Una frase de activación explícita nueva puede cambiar de destino aunque existiera un contexto conversacional anterior.
- VIBRA expone su volumen actual a una consulta de solo lectura. Los comandos relativos consultan ese valor real antes de modificarlo y activan VIBRA si la acción no está registrada.
- Se agregan pruebas para los reportes concretos.

Validación automatizada completada:

- CI general, pruebas de la aplicación, TypeScript, build de producción, pruebas unitarias Android y compilación del APK: correctos.
- APK debug generado desde `refs/pull/75/merge`; el árbol de archivos coincide con el commit oficial integrado.
- SHA-256: `54d71088be49e480a2adcb6f69402fd003d286104f5e22ba176fc746704fd3e6`.

Pendiente de validación física:

- Instalar el APK en el teléfono y probar activación, comando de volumen desde Universo y desde otros módulos, «apágate», espera y reactivación.
- La prueba en hardware real solo se considera superada cuando el propietario confirma el resultado.

## Regla de cierre

La fase 1 se cierra únicamente cuando la compilación Android pasa, el APK verificable se instala en un dispositivo real, se completan las pruebas obligatorias y los defectos críticos encontrados se corrigen y vuelven a probar. Una compilación exitosa por sí sola no demuestra que la aplicación esté estable en un teléfono.
