# Universo HBG — Checkpoint de continuidad
**Fecha:** 1 de diciembre de 2026  
**Repositorio:** `humbertogomez310-beep/Hbg-Universe`  
**Rama oficial de integración:** `deploy/pwa-render`

## Forma de trabajo acordada

- El responsable técnico dirige de forma proactiva la auditoría, planificación, implementación, pruebas automatizadas, diagnóstico y preparación de versiones.
- El propietario prueba la aplicación en su dispositivo y comunica lo que observa; no necesita redactar informes técnicos.
- Cada reporte se conserva como parte de una auditoría continua de experiencia real. Se corrige la causa raíz y se buscan regresiones o problemas relacionados.
- Las decisiones técnicas reversibles dentro del alcance se ejecutan sin pedir aprobación rutinaria. El propietario conserva la autoridad sobre cambios irreversibles, decisiones de producto, privacidad, permisos sensibles y publicación.
- Cada bloque termina con un checkpoint breve que permite continuar desde otro chat sin reconstruir el contexto.
- No se eliminan archivos o dependencias solo por intuición. Primero se mide y se demuestra que están obsoletos, duplicados o sin uso.

## Estado de la base

- PR #72: navegación superior y adaptación del idioma de reconocimiento Android.
- PR #73: flujo CI para generar APK Android debug.
- PR #74: adaptación de reconocimiento/TTS al dispositivo y pruebas asociadas.
- PR #75 integró las correcciones de voz; commit oficial actual: `0a6f1cc0f6d0970a6b97c553654daf3314150e39`.
- PR #72, #73, #74 y #75 están integrados en `deploy/pwa-render`.
- Se preservan la flecha superior de regreso y el comportamiento físico/gestual Atrás de Android.
- La voz global se mantiene en el componente compartido de la barra superior; no se crearán controles de voz independientes por módulo.

## Auditoría de experiencia real — reportes del propietario

1. «Oye HBG» requiere repetirse muchas veces para activar en ciertas ocasiones.
2. «Oye HBG, sube el volumen» fue reconocido, pero HBG pidió aclaración y no ejecutó el ajuste.
3. Tras «apágate», el propietario dijo «No, espera» y no pudo interrumpir el cierre.

## Diagnóstico confirmado en el código

- Android solo procesaba la primera alternativa final de SpeechRecognizer e ignoraba resultados parciales.
- La orden de apagado detenía el servicio nativo completo; por tanto, no podía quedar en espera escuchando la frase de activación.
- El ajuste relativo de volumen dependía exclusivamente de un valor de contexto HBG que podía no existir o estar desactualizado.
- El detector actual usa ciclos de SpeechRecognizer local. No equivale a un detector DSP de bajo consumo y no garantiza escucha permanente después de que el usuario fuerce el cierre, el sistema detenga la app o Android/OEM restrinja el micrófono.

## Correcciones integradas — PR #75

**Commit oficial:** `0a6f1cc0f6d0970a6b97c553654daf3314150e39`

- «Apágate» en Android significa espera: el servicio de detección local permanece activo y puede volver a responder a «Oye HBG». En navegador se detiene la captura porque no existe el mismo servicio nativo persistente.
- Android procesa resultados parciales para reconocer una activación sola y una activación acompañada de un comando; además, selecciona alternativas finales que contengan la frase de activación y evita ejecutar dos veces un mismo comando.
- Una frase de activación nueva tiene prioridad sobre el contexto conversacional anterior y puede cambiar directamente entre HBG, VIBRA e INSTINTO.
- VIBRA permite consultar su volumen actual sin modificarlo. Los comandos relativos consultan ese valor, aplican el ajuste y actualizan el contexto HBG.
- Se añadieron pruebas para «Oye HBG, sube el volumen», el estado de espera y la consulta del volumen real.
- CI general, pruebas de la aplicación, TypeScript, build de producción, pruebas unitarias Android y compilación del APK: **todo correcto**.

## APK de validación generado

- Artefacto GitHub Actions: `15535492683`
- Build ref: `refs/pull/75/merge`
- Commit de build: `bb9fbbf16649f45af794f3cf1205412f2af1972c`
- Comparación del árbol del build con el commit oficial integrado: sin diferencias de archivos.
- SHA-256: `54d71088be49e480a2adcb6f69402fd003d286104f5e22ba176fc746704fd3e6`
- APK debug instalable; requiere validación física del propietario.

## Siguiente paso

1. Instalar el APK generado y probar en el teléfono: «Oye HBG», «sube el volumen», «apágate» y después «Oye HBG» otra vez.
2. Informar qué frases se reconocen a la primera, cuáles fallan y si el volumen cambia correctamente.
3. Registrar cada observación nueva y corregir la causa raíz.
4. Continuar la auditoría de estabilidad sin iniciar módulos nuevos hasta cerrar los defectos prioritarios.

## Alcance inmediato

Prioridad exclusiva: completar el despertar por voz local y estabilizar las funciones de voz ya acordadas. No iniciar nuevos módulos ni rediseñar el reproductor VIBRA durante este bloque.

La implementación de activación DSP/hardware queda como investigación posterior condicionada a compatibilidad y acceso real del dispositivo. No se promete a una APK normal el registro universal de una palabra personalizada en el DSP del fabricante.
