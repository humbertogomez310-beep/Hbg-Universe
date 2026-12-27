# VIBRA PRO — ocho puntos de cierre

Este documento fija el alcance final. No se agregan módulos nuevos fuera de estos ocho puntos sin una decisión posterior del OWNER.

## 1. Estabilidad del reproductor

- Mantener la biblioteca normal, la cola, las playlists, favoritos y posición de reproducción.
- Los análisis usan procesamiento offline/local y límites de memoria.
- Un archivo que no pueda analizarse sigue pudiendo reproducirse.
- Validar que análisis y permisos no interrumpan VIBRA ni el audio de otras aplicaciones.

Estado: correcciones de estabilidad y límites de análisis están integradas en la candidata de consolidación. La validación física Android sigue pendiente.

## 2. Permiso y descubrimiento de audio Android

- Pedir autorización explícita antes de consultar la biblioteca multimedia.
- En Android, usar MediaStore y los permisos de audio adecuados a la versión del sistema.
- Descubrir archivos de audio de distintos formatos; no filtrar por duración ni por nombres de notas de voz.
- No mover, borrar ni reorganizar archivos originales.
- Si el permiso se deniega/revoca, el reproductor normal sigue funcionando.
- La PWA no simula acceso global ni ofrece selector manual de carpetas como tarea de Auto DJ.

Estado: aplicación Android nativa y puente MediaStore integrados en la candidata. La PWA conserva el escaneo de carpetas autorizadas como alternativa; Android usa MediaStore para la biblioteca completa. Pruebas de permisos y bibliotecas reales pendientes.

## 3. Catálogo y análisis automático local

- Auto DJ crea un catálogo local de las canciones autorizadas.
- Al activarse Auto DJ, prioriza la siguiente candidata de transición y luego procesa el resto en tiempo ocioso.
- Reutiliza resultados persistidos y clasifica sin volver a decodificar audio ya analizado.
- No sube audio ni metadatos a servidores externos.

Estado: cola automática priorizada, análisis offline con límites de duración/memoria y pruebas unitarias integrados. La verificación completa de CI de la candidata está en curso.

## 4. Mood Engine funcional

- Cada canción puede tener varias clasificaciones simultáneas.
- Los ambientes principales son selecciones reales, no cambios de color.
- Los criterios medibles incluyen BPM, pulso, energía, impacto y tonalidad.
- Los escenarios como cumpleaños, niños, tomar y festejar requieren etiquetas o metadatos fiables.
- Las inferencias de ánimo son heurísticas locales con confianza; BPM y tonalidad por sí solos no demuestran una emoción humana.

Estado: clasificador local explicable, categorías y selección por voz/botones integrados. Requiere ajuste con biblioteca real y pruebas físicas.

## 5. Auto DJ y Modo Fiesta

- Auto DJ usa la clasificación Mood Engine para ordenar candidatas.
- Modo Fiesta puede combinar toda la biblioteca y variar la energía según instrucciones.
- Debe preservar reproducción, ducking y restauración de volumen durante las órdenes habladas.
- No debe pausar la canción por analizar o escuchar.

Estado: selección por Mood Engine y escenarios integrada en el flujo de selección; transición, continuidad, ducking y reproducción prolongada requieren pruebas reales.

## 6. Manos Libres y activación por voz del Universo HBG

- Frases objetivo: «Oye, VIBRA», «Oye, INSTINTO» y «Oye, HBG».
- El reconocimiento de cada frase debe enrutar al módulo correcto.
- El motor final debe ser local, sin enviar audio a servicios externos.
- La escucha en segundo plano requiere servicio Android nativo, permiso explícito, notificación visible y controles para activar/desactivar.
- Android usa un servicio foreground con SpeechRecognizer en dispositivo, permiso explícito de micrófono, notificación visible y control de detener.
- El servicio mantiene un PARTIAL_WAKE_LOCK mientras Manos Libres está activado para permitir escucha con pantalla apagada; esto consume batería y se libera al detener el servicio o retirar la tarea de la aplicación.
- Si el equipo no ofrece reconocimiento offline, Manos Libres informa que no está disponible y no envía audio a la nube.
- La PWA conserva captura de voz del navegador, pero no promete escucha permanente ni activación con pantalla apagada. El motor Web Speech depende del navegador/sistema y puede usar servicios remotos; no se presenta como procesamiento local.

Estado: servicio nativo, frases objetivo, enrutamiento y fallback de voz del navegador integrados en la candidata. El funcionamiento real en segundo plano depende del dispositivo y del paquete de idioma offline; falta validación física.

## 7. Validación técnica y física

- Ejecutar tests, typecheck, build de producción y validación PWA.
- Probar formatos, biblioteca grande, permisos concedidos/denegados/revocados, consumo de batería, audio externo, ducking, reproducción con pantalla apagada y reanudación.
- Validar en Android real; los tests web no sustituyen pruebas del sistema operativo.

Estado: CI aprobó pruebas API/aplicación, typecheck, build de producción, build PWA y build APK debug (runs 46200192781 y 46200192799). Las pruebas físicas siguen pendientes.

## 8. Cierre y distribución

- Consolidar las ramas históricas en una sola PR de publicación; no fusionar por separado ramas solapadas.
- No fusionar si falla cualquier prueba, build, revisión de seguridad o comprobación de regresiones.
- La fusión a deploy/pwa-render activa los dos sitios públicos de Render desde el mismo commit.
- Entregar el APK de pruebas y la PWA desplegada para validación directa en Android.

Estado: PR #57 reúne INSTINTO, VIBRA, escaneo local y comandos de voz. CI web y APK aprobados; fusión a deploy/pwa-render autorizada. Render publicará ambos sitios desde el mismo commit. Las pruebas físicas serán el gate final de distribución estable.

## Estado vigente — revisión técnica 26-12-2026

**Fuente de trabajo:** `humbertogomez310-beep/Hbg-Universe`  
**Rama aislada:** `work/isolated-improvements-2026-12-25`  
**Commit de referencia del candidato:** `70b10088cbb8493f5b4fd823c3dbda3b95b6e8dd`

Esta actualización sustituye cualquier estado anterior que describa como pendiente la integración del puente Android o que indique que el CI de la candidata sigue en curso.

- La aplicación Android nativa y el puente MediaStore están presentes en el repositorio. Solicitan permiso de audio y consultan `MediaStore.Audio`; el propietario todavía debe verificar permisos concedidos, denegados y revocados en su teléfono.
- El importador Android copia secuencialmente audio autorizado a la biblioteca local de VIBRA. Los archivos originales no se mueven ni se borran.
- Se corrigió una regresión: el escaneo Android y el escaneo local de carpetas ya no descartan audio por durar menos de 60 segundos ni por llamarse nota de voz/grabación. Si no se pueden leer metadatos de duración, el archivo autorizado se conserva y se registra con duración desconocida para limitar únicamente la comparación de duplicados.
- Se añadió una prueba de regresión que exige conservar pistas cortas y grabaciones independientemente del nombre o duración.
- El crossfade de dos decks existe como mezcla real con curvas de potencia constante. Se añadió corrección automática de tempo BPM de hasta ±6% cuando ambos análisis tienen confianza suficiente, con conservación de tono cuando el navegador la soporta. La alineación de fase/transitorios (beat-grid) y el análisis ambiental siguen pendientes; no debe presentarse el beatmatching completo como terminado.
- El visualizador de frecuencias utiliza el analizador de audio cuando está disponible. La comprobación visual y de comportamiento en el teléfono real sigue siendo del propietario.
- El CI del commit anterior `3af392b59ecb46fbaa1c88fb1130474fdaa6ca45` pasó todas sus etapas. El candidato actual está en el PR borrador #219 (`work/isolated-improvements-2026-12-25` → `deploy/pwa-render`); su CI y su build APK deben terminar en verde para el SHA exacto del PR antes de cerrar la validación automatizada.
- No se ha fusionado esta rama ni se ha desplegado a producción. No se debe declarar VIBRA cerrada para distribución hasta completar las pruebas físicas y resolver los defectos que reporte el propietario.

**Gate físico del propietario:** instalar la candidata Android; probar importación con pistas cortas y grabaciones, biblioteca grande, permisos, reproducción, Auto DJ, continuidad, crossfade, ducking, Karaoke independiente, voz, pantalla apagada y estabilidad térmica/batería. Registrar los resultados y corregir cualquier regresión antes del release.


### Actualización de mezcla — BPM sync

La candidata incorpora ajuste de velocidad del deck entrante con un límite de ±6%, normalización de lecturas de medio/doble tiempo y activación solo cuando los dos BPM superan el umbral de confianza. El motor intenta conservar el tono mediante la capacidad del navegador/WebView. Esto mejora la compatibilidad de tempo, pero no alinea la fase exacta de los golpes ni sustituye un beat-grid basado en transitorios. La validación auditiva en el teléfono sigue pendiente.


**PR de validación:** [#219 — candidata VIBRA PRO / Universo HBG](https://github.com/humbertogomez310-beep/Hbg-Universe/pull/219). Está en borrador, no fusionado y sin despliegue. El flujo Android genera un APK debug para que el OWNER haga las pruebas físicas una vez que el workflow termine correctamente.
