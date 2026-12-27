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

Estado histórico: PR #57 y su autorización anterior no constituyen permiso para fusionar la candidata actual. El estado vigente se determina exclusivamente por PR #219 y el checkpoint OWNER más reciente. No fusionar ni desplegar sin autorización explícita actual del OWNER.

## Estado vigente — revisión técnica 27-12-2026

**Fuente de trabajo:** `humbertogomez310-beep/Hbg-Universe`  
**Rama aislada:** `work/isolated-improvements-2026-12-25`  
**PR de validación:** #219 hacia `deploy/pwa-render`  
**Modo de trabajo:** GitHub (commits, Actions y PR); no se está editando ni ejecutando el proyecto en Replit.

Esta sección prevalece sobre los estados históricos anteriores de este documento.

- La aplicación Android nativa y el puente MediaStore están implementados. El importador Android copia secuencialmente audio autorizado a la biblioteca local; los originales del dispositivo no se mueven ni se borran.
- Se corrigió el filtrado indebido de pistas cortas, grabaciones y notas de voz en los importadores Android y local. Una duración desconocida ya no provoca que se descarte un archivo autorizado.
- El motor de dos decks conserva crossfade real de potencia constante y añade ajuste de tempo BPM acotado (±6%) solo cuando ambos análisis tienen confianza suficiente. La alineación de fase/beat-grid sigue pendiente; no se declara beatmatching completo.
- La cabina conserva un único Modo Fiesta, con Auto DJ como motor interno. Karaoke conserva su control separado. Se añadió protección responsive para que los indicadores de la cabina envuelvan en pantallas estrechas.
- Se detectó y cerró una brecha en la navegación asistida por IA: Terminador IA ya no es un destino permitido para las herramientas públicas de HBG Core. Se añadieron pruebas que impiden despachar esa navegación. La opción [b] y Terminador siguen siendo exclusivos del OWNER.
- El APK de depuración usa el identificador independiente `com.hbg.universe.debug` y la etiqueta `Universo HBG (Prueba)`, para instalarse al lado de la aplicación estable sin reemplazarla. No es APK de producción ni está firmado con la clave permanente.
- La PWA precarga el shell y los recursos iniciales; los chunks de módulos cargados bajo demanda se guardan en caché cuando se usan por primera vez con conexión. Por tanto, para probar esos módulos sin conexión, hay que abrirlos al menos una vez mientras haya red. API, autenticación y funciones de servidor no se convierten en offline por este mecanismo.
- La retrospectiva está guardada en `docs/RETROSPECTIVA_VIBRA_HBG_2026-12.md`.
- Revisión adicional de privacidad Android: se eliminó el fallback de TextToSpeech a voces de red. Solo se seleccionan voces instaladas que Android marca como offline; si no hay ninguna, la voz hablada se informa como no disponible. Hay pruebas unitarias para impedir regresiones. El reconocimiento continúa siendo on-device. INSTINTO no ha sido modificado en sus archivos de módulo durante este bloque.
- El CI y el APK deben aprobar sobre el SHA final de PR #219. Los resultados de commits anteriores no sustituyen esa comprobación. La revisión visual y de audio real en el teléfono corresponde al OWNER.
- PR #219 permanece en borrador, no fusionado y sin despliegue. No se ha cambiado la fuente de código a Replit ni se ha publicado a producción.

**Gate físico del OWNER:** instalar la candidata de pruebas; verificar permisos concedidos/denegados/revocados, importación, formatos, biblioteca grande, reproducción, Auto DJ, crossfade, ajuste BPM, ducking, Karaoke independiente, voz, pantalla apagada, batería y toda la revisión visual. Corregir los defectos reportados y repetir CI/APK antes de cualquier release.
  
**PR de validación:** [#219 — candidata VIBRA PRO / Universo HBG](https://github.com/humbertogomez310-beep/Hbg-Universe/pull/219). Está en borrador, no fusionado y sin despliegue. El flujo Android genera un APK debug para que el OWNER haga las pruebas físicas una vez que el workflow termine correctamente.
