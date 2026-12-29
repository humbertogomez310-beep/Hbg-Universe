# Retrospectiva técnica — VIBRA PRO y Universo HBG
**Fecha:** 26 de diciembre de 2026  
**Repositorio:** `humbertogomez310-beep/Hbg-Universe`  
**Rama de revisión:** `work/isolated-improvements-2026-12-25`

## Propósito
Registrar las causas de retrasos y regresiones observadas durante la evolución de VIBRA y fijar controles concretos antes de seguir ampliando Universo HBG. Este documento no declara que el producto esté listo para distribución; separa el cierre de código/CI de la validación real en el teléfono del propietario.

## Qué falló o quedó incompleto

1. **Se avanzó con integración funcional sin cerrar la verificación en el dispositivo.** Los tests, el typecheck y los builds pueden confirmar coherencia de código, pero no garantizan reproducción continua, permisos Android, MediaStore, escucha de voz en segundo plano, consumo de batería ni presentación móvil.
2. **Los criterios de producto y el comportamiento real del importador se desalinearon.** La especificación exigía descubrir audio sin filtrar por duración o por nombres de notas de voz, pero ambos caminos de importación descartaban esos archivos. La suite incluso contenía una aserción que consolidaba ese comportamiento contrario al requisito.
3. **La cobertura de UI se apoyaba parcialmente en aserciones estáticas de fuente.** Son útiles para impedir duplicados estructurales, pero no sustituyen pruebas de interacción, audio real, estados de error ni renderizado en el dispositivo.
4. **La documentación acumuló estados históricos sin una actualización única de autoridad.** Algunos documentos aún describían como inexistente el puente Android o como pendiente un CI ya terminado. Esto podía inducir a decisiones basadas en un estado obsoleto.
5. **La cabina DJ ya tiene dos decks y crossfade.** Se añadió ajuste de tempo BPM acotado (±6%) con umbral de confianza y conservación de tono cuando está soportada. La alineación exacta de fase/beat-grid sigue pendiente y no debe confundirse con el ajuste BPM.
6. **La estética premium y el responsive se pueden revisar en CSS, pero no se pueden certificar sin observar la aplicación en el teléfono real.** El usuario debe hacer esa validación final y reportar las diferencias.

## Por qué se priorizó la integración con cautela insuficiente
La secuencia de trabajo favoreció completar piezas de arquitectura y conectar módulos antes de cerrar una matriz de aceptación por comportamiento. Se tomó el verde de CI y la presencia de implementación como evidencia más amplia de lo que realmente demuestran. Faltó mantener una frontera estricta entre: (a) implementado, (b) cubierto por tests automatizados, (c) compilado, (d) probado en Android real y (e) publicado.

## Verificaciones que faltaron

- Revisar los requisitos funcionales junto al código y sus tests, no solo verificar que los tests existentes pasaran.
- Tener pruebas de comportamiento para importación de archivos cortos, grabaciones y metadatos ausentes.
- Ejecutar build de APK desde el commit exacto que contiene las correcciones y guardar el SHA del artefacto.
- Probar la aplicación en el teléfono con permisos concedidos, denegados y revocados.
- Probar biblioteca real grande, formatos variados, reproducción, cola, Auto DJ, crossfade, ducking, Karaoke, voz y pantalla apagada.
- Hacer una revisión visual real de todas las pantallas relevantes, incluyendo tamaños pequeños y navegación inferior.
- Actualizar el checkpoint y los documentos de cierre en el mismo bloque que modifica el comportamiento.

## Medidas preventivas obligatorias

1. Mantener la secuencia **INSPECT → IMPLEMENT → TEST → FIX → CLOSE → ADVANCE**.
2. Convertir cada requisito del propietario en criterios de aceptación comprobables antes de implementar.
3. Añadir pruebas de comportamiento para reglas de negocio; las pruebas de regex/estructura solo son complementarias.
4. Ejecutar CI completo en el SHA exacto que se pretende entregar; no reutilizar el verde de un commit anterior.
5. Generar APK de depuración desde el mismo SHA y registrar commit, workflow y SHA-256 del artefacto.
6. Mantener un estado explícito por capacidad: implementada, automatizada, compilada, validada en dispositivo o publicada.
7. No marcar beatmatching, reproducción continua, permisos, voz de fondo ni responsive como terminados sin prueba que corresponda.
8. Mantener una sola cabina DJ VIBRA, un solo Modo Fiesta y Auto DJ como motor interno. Karaoke conserva su control separado. INSTINTO permanece intacto durante las correcciones de VIBRA.
9. Actualizar los documentos de estado al cerrar cada bloque y señalar qué registro reemplaza a cuál.
10. No fusionar ni desplegar automáticamente por tener CI verde. La integración y la publicación requieren revisión del OWNER; las pruebas del teléfono son el gate final del producto.

## Estado al crear esta retrospectiva

- Se corrigió el filtrado indebido de pistas cortas y grabaciones/notas de voz en importación Android y escaneo local.
- Se añadió una prueba de regresión para esa regla.
- El CI de la corrección debe finalizar en verde antes de cerrar la validación automatizada.
- El crossfade de dos decks está implementado y se añadió ajuste automático de tempo BPM acotado; la alineación exacta de fase/beat-grid sigue pendiente.
- La revisión visual y funcional en el teléfono del propietario está pendiente.
- No se ha fusionado la rama ni se ha publicado a producción.

**Criterio de cierre real:** el trabajo de VIBRA solo puede pasar a distribución cuando el CI del candidato, el APK de ese mismo commit, la revisión del OWNER en su teléfono y la corrección de los defectos reportados estén completados.

## Actualización posterior — mezcla BPM

Se añadió al motor de dos decks un ajuste de tempo de hasta ±6% cuando el BPM actual y el entrante superan el umbral de confianza. Se normalizan lecturas de mitad/doble tiempo y se solicita conservación de tono cuando la plataforma lo soporta. Se añadieron pruebas unitarias para la función de cálculo, el deck entrante y el reinicio del ajuste. Esto no acredita sincronización de fase real; esa capacidad continúa pendiente de una implementación basada en beat-grid/transitorios y de validación auditiva en el teléfono.


## Preparación de candidata para validación del OWNER

Se abrió el PR borrador #219 desde `work/isolated-improvements-2026-12-25` hacia `deploy/pwa-render`. El PR no está fusionado ni desplegado; su propósito es ejecutar CI y compilar el APK debug sobre el commit exacto. La validación final en el teléfono pertenece al OWNER y es condición previa a cualquier release.


## Revisión de seguridad complementaria — HBG Core

Durante la revisión del PR completo se detectó que la herramienta de navegación expuesta a la IA aceptaba `terminador` como destino. Aunque el enrutador ya bloqueaba capacidades que declararan permisos de desarrollo o autenticación, esa ruta de navegación podía abrir el módulo privado sin pasar por una autorización explícita. Se corrigió la lista de destinos permitidos en el despachador y en el esquema de herramientas: la IA solo puede navegar entre Universo, INSTINTO y VIBRA. Se añadieron pruebas que rechazan Terminador antes de despachar la acción y permiten la navegación pública. Esta corrección protege la frontera OWNER; no cambia el panel secreto ni habilita acceso público a Terminador.

## Ajustes adicionales de la candidata

- La cabina DJ mantiene una sola entrada de Modo Fiesta y el Auto DJ como motor interno. Se añadió protección CSS y prueba para que los indicadores de la cabina puedan envolver en móvil sin desbordar.
- Se corrigió el escape de una expresión regular en la prueba del escaneo/importación; el requisito de conservar audios cortos y notas de voz sigue cubierto.
- El APK de depuración usa ahora el identificador independiente `com.hbg.universe.debug` y la etiqueta `Universo HBG (Prueba)`, para poder instalarse junto a una futura versión estable `com.hbg.universe` sin reemplazarla. El manifiesto resuelve la etiqueta por variante. El APK de depuración no es una versión firmada de producción.
- El trabajo de código se realiza en GitHub, en la rama aislada indicada y mediante PR #219 hacia `deploy/pwa-render`; no se está editando el proyecto en Replit.
- La ejecución automatizada debe volver a pasar sobre el SHA final que incluya estas correcciones de seguridad y del paquete Android. Hasta entonces no se declara el candidato automatizado cerrado.


## Resultado de cierre automatizado — candidata para pruebas del OWNER

- **SHA exacto:** `d87f32a260fe6d19b82f93bafee98f9ac8f316fc`.
- **CI HBG Universe:** aprobado, incluyendo pruebas de API, pruebas de aplicación, typecheck, build de producción y build PWA. Run: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52052599110
- **Android debug APK:** aprobado; compilación del APK y pruebas unitarias Android correctas. Run: https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52052599126
- **Artefacto GitHub:** `universo-hbg-android-debug-d87f32a260fe6d19b82f93bafee98f9ac8f316fc`, artifact ID `17953595822`, disponible hasta 10-01-2027.
- **SHA-256 del APK:** `5fc720df359edac6f4e8370515dacf04c5b9f54577e97385b96fe6968bb93d0b`.
- El APK es de depuración y está separado del paquete estable mediante `com.hbg.universe.debug`. No es release firmado.
- El trabajo permanece en GitHub, rama aislada y PR borrador #219. No se modificó el proyecto en Replit, no se fusionó y no se desplegó.
- **Pendiente únicamente para cerrar la aceptación del producto:** instalación y pruebas técnicas/visuales reales del OWNER en su teléfono, con correcciones posteriores si reporta defectos. No declarar distribución estable antes de ese gate.


## Privacidad de voz — revisión posterior

Al revisar la integración nativa antes de entregar el APK, se encontró que TextToSpeech elegía primero voces offline, pero conservaba un fallback a voces que requieren conexión de red. Ese comportamiento no cumplía el principio de procesamiento local documentado para Manos Libres. Se retiró el fallback remoto: ahora se seleccionan únicamente voces offline instaladas y, si el dispositivo no tiene ninguna, se informa que la voz hablada no está disponible. Se añadieron pruebas que verifican que una voz de red nunca se elige, incluso si coincide con el idioma del dispositivo. Esta corrección se añadió antes de la validación física del OWNER.
