# VIBRA PRO — biblioteca local y Auto DJ

## Principios obligatorios

- La biblioteca normal del reproductor permanece intacta: no se mueve, reemplaza ni reorganiza por Auto DJ.
- El usuario autoriza expresamente el acceso a audio del dispositivo antes del descubrimiento.
- Auto DJ mantiene un catálogo y análisis locales. No se suben canciones, blobs, huellas ni metadatos musicales a servidores externos.
- Los Mood Engine son clasificaciones y selecciones virtuales: una misma canción puede pertenecer a varias categorías sin duplicar el archivo.
- Rechazar o revocar el permiso no bloquea el reproductor ni la biblioteca normal.
- La revisión de duplicados es independiente y nunca elimina archivos sin confirmación.

## Estado web/PWA

La PWA no dispone de un permiso universal para recorrer todo el almacenamiento de Android. El selector de carpetas del navegador tampoco equivale al permiso global de audio. Por ello, la interfaz de selección manual de carpetas/escaneo se retiró del flujo de Auto DJ. La importación manual que ya existe en la biblioteca normal sigue siendo una función distinta.

La PWA puede analizar únicamente archivos que ya estén incorporados a su biblioteca local y que el navegador permita leer. No debe anunciar acceso completo al dispositivo ni análisis garantizado cuando la aplicación está cerrada.

## Requisito Android nativo pendiente

El repositorio aún no contiene un proyecto Android empaquetado ni un puente nativo MediaStore. Para cumplir el acceso autorizado a toda la biblioteca multimedia:

1. Añadir una capa Android mantenible y versionada, integrada con el mismo producto VIBRA.
2. Solicitar permiso explícito para audio: `READ_MEDIA_AUDIO` en Android 13+ y el permiso heredado correspondiente en versiones anteriores compatibles.
3. Consultar `MediaStore.Audio` solo después de la concesión del permiso.
4. Descubrir los tipos de audio disponibles sin filtrar por duración ni por el nombre del archivo. La compatibilidad real de reproducción/decodificación se valida por formato.
5. Importar o exponer archivos al almacenamiento privado de la app de forma segura y progresiva, sin convertir canciones completas a Base64 ni enviar contenido a la nube.
6. Registrar referencias/metadatos locales y evitar duplicar los archivos ya importados en la biblioteca normal.
7. Si el usuario deniega o revoca el permiso, detener el descubrimiento y mantener intacto el reproductor.
8. Probar en dispositivo Android real: permisos concedidos/denegados/revocados, archivos de varios formatos, almacenamiento grande, consumo, reproducción simultánea e interrupciones.

## Análisis local de Auto DJ

- Al activar Auto DJ o Modo Fiesta, el motor prioriza el análisis de la siguiente canción candidata.
- Después continúa con el resto de canciones pendientes cuando el hilo principal esté disponible.
- Reutiliza resultados guardados y evita volver a analizar pistas completas.
- El análisis usa procesamiento local y límites de memoria/tiempo; canciones no compatibles o demasiado largas pueden reproducirse normalmente aunque su análisis se omita.
- La reproducción normal no depende del análisis y no debe detenerse por una tarea de análisis.

## Despertar por voz — requisito de cierre

«Oye, VIBRA» debe activar el asistente de VIBRA sin pulsar la pantalla. La escucha en segundo plano requiere una implementación Android nativa explícita, permiso de micrófono, controles visibles de privacidad y pruebas de pantalla apagada/batería. No se debe fingir escucha permanente desde una PWA ni grabar audio continuamente sin autorización.

Se retiró `SpeechRecognition` / `webkitSpeechRecognition` del flujo activo porque no garantiza procesamiento local. La captura y la activación finales usan el servicio Android de reconocimiento en el dispositivo, sin fallback a servicios cloud. Si Android no dispone de un modelo offline, Manos Libres informa que no está disponible en vez de enviar audio a un tercero. La respuesta hablada también utiliza una voz española instalada localmente; no usa voces de red.

La activación común de «Oye, VIBRA», «Oye, INSTINTO» y «Oye, HBG» comparte el servicio nativo de Universo HBG y enruta al módulo correcto. El servicio solo se inicia tras permiso explícito del micrófono, se muestra mediante una notificación persistente y puede detenerse desde esa notificación o desde la aplicación.

## Criterios de aceptación

- La biblioteca normal y sus playlists sobreviven intactas a autorización, análisis y clasificación.
- No hay botón de «Escanear biblioteca» ni selector manual de carpetas como operación de Auto DJ.
- Mood Engine contiene referencias a canciones reales clasificadas localmente.
- Manos Libres responde a órdenes musicales sin pausar la canción; se aplica ducking temporal y se restaura el volumen.
- Auto DJ y Modo Fiesta no necesitan red ni servicios de terceros para seleccionar y reproducir música local.
- Duplicados permanece como herramienta separada.
- No se declara cierre Android hasta completar pruebas físicas en el teléfono objetivo.

## Estado vigente — 26-12-2026

La implementación actual está en `humbertogomez310-beep/Hbg-Universe`, rama `work/isolated-improvements-2026-12-25`. No se está editando el proyecto desde Replit.

- El puente nativo Android MediaStore ya está implementado en el repositorio; el requisito de implementación que figuraba en la sección histórica anterior se considera atendido en código, no en validación física.
- MediaStore consulta la colección de audio sin filtrar por duración ni por nombre. El permiso sigue siendo explícito.
- Se corrigieron también los dos importadores de la interfaz: Android y el escaneo local de carpetas conservan pistas cortas y grabaciones/notas de voz. La duración desconocida ya no provoca que se descarte el archivo.
- Se añadió una prueba de regresión para impedir que se reintroduzcan los filtros por duración o nombre.
- Los formatos que el dispositivo o navegador no pueda decodificar pueden importarse, pero eso no garantiza que se puedan reproducir. La compatibilidad de decodificación se valida con archivos reales.
- Los originales del dispositivo permanecen intactos; la importación es secuencial y local.
- La implementación nativa y los permisos no se consideran cerrados para el usuario hasta probar en Android real permiso concedido/denegado/revocado, variedad de formatos, biblioteca extensa, almacenamiento, interrupciones y reproducción.
- El CI de la corrección debe terminar correctamente antes de marcar el cierre técnico automatizado.

Esta sección es la referencia vigente y reemplaza el estado anterior que decía que MediaStore todavía no existía.

## Revisión adicional de privacidad de voz — 27-12-2026

La revisión del código nativo detectó que TextToSpeech prefería voces offline, pero podía recurrir a una voz de red cuando no encontraba una voz local coincidente. Eso contradecía el requisito de no enviar voz a terceros. Se corrigió: HBG selecciona exclusivamente voces instaladas que Android marca como offline; si no existe ninguna, informa que la voz hablada no está disponible y no usa una voz de red. Se añadieron pruebas para comprobar ambos casos. El reconocimiento de voz ya utilizaba el reconocedor on-device y mantiene ese comportamiento. La disponibilidad real depende de los paquetes de idioma instalados en el teléfono y debe verificarse en la prueba física.

