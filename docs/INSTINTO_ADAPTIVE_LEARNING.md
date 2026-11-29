# INSTINTO — Aprendizaje personal adaptativo

## Alcance de la primera versión

INSTINTO mantiene un perfil lingüístico personal en IndexedDB local. El perfil evoluciona a partir de:
- Texto de notas que el usuario guarda explícitamente.
- Ideas y conceptos que el usuario envía al compositor.
- Transcripciones de voz recibidas por VoiceCommandBar, si el aprendizaje personal y el aprendizaje de voz están activados.
- Palabras, significados y correcciones de transcripción que el usuario agrega manualmente.

El motor agrega palabras normalizadas, frecuencia, origen (texto, voz o creatividad), primera/última observación y significado manual opcional. No conserva el texto de origen ni el historial completo de conversaciones.

## Reconocimiento de voz

El perfil admite correcciones explícitas «reconoció X / debe decir Y». VoiceCommandBar aplica estas sustituciones locales antes de interpretar una orden y aprende vocabulario de la transcripción corregida.

Esto es adaptación léxica del texto reconocido. No es un modelo acústico entrenado, no crea una huella vocal, no guarda grabaciones y no clona ni sintetiza la voz del usuario. La captura de navegador conserva las limitaciones de privacidad y procesamiento del navegador ya documentadas. En Android, el reconocimiento offline depende del motor y del paquete de idioma instalados en el dispositivo.

## Privacidad y control

- El perfil permanece en el dispositivo y no se envía a HBG Core.
- Aprendizaje general y aprendizaje de transcripciones de voz pueden desactivarse por separado.
- El usuario puede agregar, corregir y eliminar entradas.
- «Borrar todo el aprendizaje» elimina el perfil local, sin tocar notas, letras ni proyectos.
- Los respaldos completos de INSTINTO pueden incluir el perfil; respaldos anteriores sin perfil siguen siendo válidos.
- El perfil está limitado a 500 palabras personales, 200 expresiones recurrentes y 100 correcciones de voz.

## Evolución futura

La adaptación de pronunciación acústica y la síntesis de una voz personalizada requieren modelos de voz específicos, muestras aportadas voluntariamente, consentimiento explícito y almacenamiento/ejecución local compatible. No deben activarse ni recopilarse automáticamente en esta versión.
