# Universo HBG — checkpoint de cierre VIBRA y pruebas del OWNER
**Fecha:** 26 de diciembre de 2026 (hora local del OWNER)  
**Repositorio de trabajo:** `humbertogomez310-beep/Hbg-Universe`  
**Rama aislada:** `work/isolated-improvements-2026-12-25`  
**PR de validación:** #219 → `deploy/pwa-render`  
**Fuente de verdad:** GitHub; no se están haciendo cambios de código en Replit.

## Modo de trabajo obligatorio
1. INSPECT
2. IMPLEMENT
3. TEST
4. FIX
5. CLOSE
6. ADVANCE

Los cambios se realizan directamente sobre la rama aislada del repositorio GitHub. Render staging (`https://hbg-universe-pwa-test.onrender.com`) es un entorno de verificación, no la fuente del código. No fusionar PR, no desplegar producción, no cambiar dominios ni ejecutar operaciones irreversibles sin autorización explícita del OWNER. No incurrir en costos externos.

El OWNER hará la ronda final de pruebas técnicas y visuales en su teléfono cuando la candidata esté lista. Debemos entregar un APK debug del mismo SHA que pasó CI y registrar sus observaciones. No se necesita que el OWNER redacte informes técnicos: puede describir los fallos de manera natural y se corregirá la causa raíz.

## Trabajo VIBRA realizado en esta rama
- Una sola cabina DJ VIBRA y un único Modo Fiesta; Auto DJ es el motor interno, no un modo o pantalla aparte.
- Karaoke se controla con un botón separado y persistente.
- Cabina con decks A/B, visualizador basado en el analizador de audio cuando está disponible, estado de mezcla y controles de transporte.
- Motor de dos decks con crossfade real de potencia constante.
- Ajuste de tempo BPM del deck entrante hasta ±6% cuando ambos análisis tienen confianza suficiente; normaliza lecturas de medio/doble tiempo y solicita preservar tono cuando la plataforma lo soporta. La alineación de fase/beat-grid sigue pendiente.
- Importación Android MediaStore y escaneo local ya no descartan archivos por durar menos de 60 segundos ni por nombres de grabaciones/notas de voz. Metadatos de duración desconocidos no impiden conservar el archivo autorizado.
- Pruebas de regresión añadidas para el único Modo Fiesta, Karaoke separado, filtros de importación y ajuste BPM.
- Se guardó la retrospectiva en `docs/RETROSPECTIVA_VIBRA_HBG_2026-12.md`.
- En la revisión del PR se detectó que la herramienta pública de navegación por IA admitía `terminador`; se cerró esa ruta en el despachador y en el esquema de herramientas, con pruebas que rechazan el destino OWNER antes de ejecutar. Terminador y la opción [b] permanecen exclusivos del OWNER.
- El APK debug se separó mediante `applicationIdSuffix = ".debug"` y etiqueta `Universo HBG (Prueba)` para no sustituir el paquete estable.

## Integridad de alcance
El diff del PR #219 no modifica `instinto.tsx` ni archivos del módulo INSTINTO. INSTINTO debe permanecer intacto durante el cierre de VIBRA. No se deben mezclar trabajos del prototipo separado `Vibra` con el módulo integrado, que es la fuente de verdad.

## Estado de automatización y distribución
- El CI del commit anterior `3af392b59ecb46fbaa1c88fb1130474fdaa6ca45` terminó en verde.
- El candidato actual está en el PR borrador #219. Los workflows HBG Universe CI y Universo HBG Android APK deben pasar sobre el SHA final del PR.
- El APK es debug/test, no release firmado.
- El PR no está fusionado; no se ha desplegado a producción.
- No declarar VIBRA cerrada para distribución antes de las pruebas físicas del OWNER y la corrección de cualquier regresión reportada.

## Pruebas físicas pendientes del OWNER
- Instalación y arranque del APK.
- Permisos MediaStore concedidos, denegados y revocados.
- Importación de pistas cortas, grabaciones/notas de voz y biblioteca extensa; originales intactos.
- Reproducción normal, playlists, cola, cambios de canción y recuperación tras interrupciones.
- Auto DJ, decks A/B, crossfade, ajuste BPM, ducking, voz del DJ y reproducción prolongada.
- Karaoke independiente, voz global, pantalla apagada y consumo de batería.
- Revisión visual en teléfono: navegación, cabina, botones, tipografía, desbordamientos, estados vacíos y pantallas pequeñas.

## Siguiente secuencia
1. Esperar CI y APK del SHA final del PR #219.
2. Revisar logs si falla; corregir, actualizar rama y repetir CI/APK.
3. Entregar APK y checklist al OWNER.
4. Recibir sus observaciones y corregir los defectos confirmados.
5. Cerrar VIBRA después de pruebas y regresiones.
6. Entonces iniciar la auditoría integral y el pulido global de Universo HBG, preservando los módulos funcionales existentes.


## Resultado automatizado — candidato listo para instalar y probar

- SHA final automatizado: `d87f32a260fe6d19b82f93bafee98f9ac8f316fc`.
- HBG Universe CI: **success** — https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52052599110
- Android APK debug: **success** — https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/52052599126
- Artefacto GitHub: `universo-hbg-android-debug-d87f32a260fe6d19b82f93bafee98f9ac8f316fc`, ID `17953595822`, retención hasta 10-01-2027.
- SHA-256: `5fc720df359edac6f4e8370515dacf04c5b9f54577e97385b96fe6968bb93d0b`.
- El paquete debug es `com.hbg.universe.debug` con etiqueta de prueba; puede instalarse al lado de la aplicación estable.
- CI incluye pruebas API/Universo, typecheck, build producción y PWA. El workflow Android completó pruebas unitarias y empaquetado del APK.
- La rama y PR siguen aislados, en borrador, sin merge ni despliegue. La siguiente acción es la validación del OWNER en el teléfono; después se corregirá lo que reporte y se repetirá CI/APK sobre cada nuevo SHA.


## Revisión de privacidad de voz — 27-12-2026

Se detectó que TextToSpeech podía recurrir a voces de red si no encontraba una voz offline compatible con el idioma preferido. Se corrigió para seleccionar exclusivamente voces instaladas offline y desactivar la respuesta hablada cuando el dispositivo no tenga ninguna. Se añadieron pruebas de selección offline y rechazo del fallback de red. La revisión física debe confirmar el estado de voz disponible/no disponible según los paquetes del teléfono.

El workflow Android ahora también se ejecuta al hacer push a la rama aislada de trabajo, de modo que cada corrección que se integre allí puede producir un APK debug del mismo SHA sin tener que marcar el PR como listo para revisión.
