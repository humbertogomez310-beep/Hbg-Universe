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
- Último commit oficial conocido tras PR #74: `a9484375ab005756d17ab5e862ed2a073ebeb463`.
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

## Trabajo en curso

**Rama:** `fix/global-voice-standby-volume-2026-12-01`

- «Apágate» en Android pasa a significar espera: se conserva el detector local para poder reactivar con «Oye HBG». En navegador, se detiene la captura porque no existe el mismo servicio nativo persistente.
- El detector Android usa resultados parciales cuando ya contienen frase de activación más comando y revisa alternativas finales para elegir la transcripción que contiene la frase de activación, evitando duplicar la ejecución.
- VIBRA permite consultar el volumen real sin modificarlo. El comando relativo consulta primero ese nivel, lo ajusta y actualiza el contexto HBG.
- Se agregan pruebas para el comando de volumen y el comportamiento de espera.

## Siguiente secuencia obligatoria

1. Revisar el diff completo y ejecutar pruebas de voz, TypeScript, PWA y Android.
2. Corregir cualquier fallo de CI antes de generar APK.
3. Abrir PR hacia `deploy/pwa-render`; no integrar cambios sin validación.
4. Generar APK solo desde el commit integrado y registrar su SHA-256.
5. Solicitar al propietario una prueba breve en el teléfono: «Oye HBG», «sube el volumen», «apágate», «Oye HBG» otra vez.
6. Actualizar este checkpoint con resultados reales y continuar la auditoría por los siguientes defectos.

## Alcance inmediato

Prioridad exclusiva: completar el despertar por voz local y estabilizar las funciones de voz ya acordadas. No iniciar nuevos módulos ni rediseñar el reproductor VIBRA durante este bloque.

La implementación de activación DSP/hardware queda como investigación posterior condicionada a compatibilidad y acceso real del dispositivo. No se promete a una APK normal el registro universal de una palabra personalizada en el DSP del fabricante.
