# Arquitectura del Motor de Voz HBG
**Documento maestro de diseño — v1.0**  
**Estado:** diseño inicial; no autoriza publicación ni despliegue.  
**Repositorio:** `humbertogomez310-beep/Hbg-Universe`  
**Rama de trabajo:** `hbg/ui-rebuild-real`  
**PR:** #240 (Draft; no merge / no producción).

---

## 1. Propósito

Diseñar e integrar un motor de reconocimiento de voz propio de HBG para Android que sea **mucho más ligero y rápido que un modelo generativo generalista**, funcione sin conexión, procese el audio en el dispositivo y no dependa del reconocedor de voz de Samsung, Google ni de otro servicio del sistema.

El objetivo no es reducir el tamaño a cero ni prometer la misma capacidad universal de un modelo grande con unos pocos megabytes. El objetivo es conseguir la capacidad necesaria para las tareas reales de HBG con el menor coste posible de almacenamiento, RAM, CPU, batería y latencia.

## 2. Objetivos obligatorios

1. Reconocimiento de voz 100 % local durante la operación: el audio no se envía a servidores.
2. Funcionamiento sin conexión después de instalar la aplicación.
3. Motor y modelos incluidos en el paquete instalable de HBG; no pedir al usuario que descargue modelos o paquetes de idioma manualmente.
4. No delegar el reconocimiento a `SpeechRecognizer.createSpeechRecognizer()`, servicios Samsung/Google ni APIs cloud.
5. Activación expresa de Manos Libres; no mantener el micrófono escuchando desde el arranque de la aplicación.
6. Soporte multilingüe con detección automática entre los idiomas que HBG haya validado.
7. Ejecución viable en equipos modestos, tomando como dispositivo de referencia de pruebas el Samsung Galaxy A05s (SM-A057M, Android 15).
8. Separación estricta entre idioma de entrada (STT) e idioma de salida (TTS).
9. Presupuesto de software y operación: 0 USD; sin APIs pagadas, trials ni servicios cloud.
10. Permisos y controles claros: si falta permiso de micrófono o el interruptor global de privacidad del micrófono está desactivado, explicar el bloqueo y dirigir al ajuste Android pertinente cuando el sistema permita abrirlo.

## 3. Fuera de alcance / decisiones que no se deben tomar

- No usar Whisper ni otro modelo generativo como motor principal de reconocimiento.
- No afirmar que `EXTRA_PREFER_OFFLINE=true` garantiza procesamiento local: es solo una preferencia del reconocedor del sistema.
- No descargar modelos después de instalar la aplicación.
- No forzar `es-MX` ni inferir que el idioma del teléfono es necesariamente el idioma hablado.
- No activar escucha permanente o grabación oculta.
- No mezclar STT con TTS: son subsistemas independientes.
- No añadir dependencias, binarios nativos ni modelos al APK hasta revisar licencia, ABI, tamaño, compatibilidad y pruebas.
- No cambiar permisos, guards, roles, autenticación, HBG Authority, Neon compartido ni Render como parte de este trabajo.
- No fusionar PR ni desplegar a producción sin aprobación expresa del OWNER.

## 4. Principio de diseño: dos niveles de reconocimiento

La expresión «misma potencia» debe traducirse en cobertura funcional medible, no en intentar replicar un modelo generativo completo con un modelo diminuto.

### Nivel A — Comandos HBG (prioridad y ruta ligera)

Reconoce acciones y expresiones relacionadas con las aplicaciones y funciones reales de Universo HBG: abrir módulos, navegar, controlar reproducción, iniciar/detener funciones y ejecutar operaciones permitidas.

- Vocabulario y gramática de dominio HBG.
- Diccionario de nombres de aplicaciones, módulos y acciones, con variantes pronunciadas.
- Normalización de frases equivalentes y resolución de intención separada del reconocimiento acústico.
- Un resultado de voz nunca debe ejecutar una acción sensible sin pasar por los permisos, confirmaciones y guards existentes.
- Evaluar keyword spotting (KWS) para palabras/frases de activación y un ASR compacto para interpretar el comando completo.

### Nivel B — Dictado libre (capacidad ampliada)

Transcribe lenguaje natural no limitado al catálogo de comandos. Es un requisito distinto y más exigente en tamaño, memoria y precisión.

- Se carga solo cuando una función solicita dictado o entrada de texto por voz.
- No debe permanecer ejecutándose en segundo plano.
- Puede usar un modelo distinto al de comandos.
- Su tamaño y calidad se medirán de forma independiente; no se sacrificará la respuesta de comandos para mantener un modelo grande siempre residente.

**Regla de producto:** comandos HBG rápidos y ligeros son la primera entrega. El dictado libre se habilita cuando exista un modelo que supere los criterios de tamaño, calidad y rendimiento en los dispositivos objetivo.

## 5. Arquitectura lógica propuesta

```text
Usuario activa Manos Libres / Dictado
                |
        Permiso + privacidad
                |
       Captura PCM local (16 kHz)
                |
       VAD: ¿hay voz útil?
          /           \
        no             sí
        |               |
     esperar       KWS / contexto
                        |
              Identificación de idioma
                        |
             Selección del modelo local
                        |
             ASR compacto CTC / RNN-T
                        |
             Texto + confianza + idioma
                        |
             Normalización lingüística
                        |
            Intérprete de intención HBG
                        |
           Guards / permisos / confirmación
                        |
              Acción autorizada o texto
```

### Componentes

| Componente | Responsabilidad | Requisito |
|---|---|---|
| AudioCapture | Captura PCM del micrófono | Local; ciclo de vida ligado a la sesión |
| VAD | Detectar segmentos con voz | Ligero; evita ejecutar ASR sobre silencio |
| KWS | Detectar palabras o frases relevantes | Modelo pequeño o reglas acústicas verificadas |
| LID | Estimar idioma hablado | Ligero; solo declarar idiomas realmente probados |
| ModelRouter | Elegir el modelo disponible | Sin descargas; modelos empaquetados |
| ASR Engine | Convertir voz en texto | CTC o Transducer/RNN-T; preferencia INT8 |
| HBG NLU | Interpretar el texto como intención | Reglas/gramática y contexto del producto |
| PermissionGate | Validar permisos y acciones | Reutilizar guards actuales; nunca saltárselos |
| VoiceSessionManager | Controlar escucha, pausa y parada | Activación expresa y cierre fiable |

## 6. Tecnología candidata: evaluación, no selección definitiva

### Primera línea de investigación: sherpa-onnx

Se evaluará sherpa-onnx como runtime local Android, por ofrecer ejecución offline, interfaces Android/ARM y componentes de ASR, VAD y KWS. Permite probar arquitecturas CTC y Transducer/Zipformer, incluyendo modelos cuantizados.

Documentación consultada:
- Repositorio y capacidades/plataformas: https://github.com/k2-fsa/sherpa-onnx
- Modelos CTC offline: https://k2-fsa.github.io/sherpa/onnx/pretrained_models/offline-ctc/index.html
- Ejemplos Android/Flutter y paquetes de modelos: https://github.com/k2-fsa/sherpa-onnx/tree/master/flutter/sherpa_onnx

La existencia del runtime no demuestra que ya exista un modelo pequeño que cumpla todos los idiomas requeridos. La lista pública consultada muestra modelos especializados por idioma y algunos modelos multilingües con cobertura limitada; por tanto, la detección automática multilingüe sigue siendo un punto de investigación.

### Comparación que debe ejecutarse

| Candidato | Qué evaluar | Riesgo / limitación |
|---|---|---|
| Zipformer Transducer/RNN-T INT8 | Streaming, latencia, tamaño y precisión | Muchos modelos publicados son por idioma |
| Zipformer CTC INT8 | Simplicidad y coste de inferencia | Cobertura lingüística y calidad dependen del modelo |
| KWS + gramática HBG | Tamaño mínimo para comandos | No sirve por sí solo para dictado abierto |
| Vosk | Alternativa offline y gramática/vocabulario | Modelos por idioma y consumo deben medirse |
| Modelo LID compacto independiente | Detección automática de idioma | Debe probarse que sea realmente ligero y fiable |

No se seleccionará un candidato por marketing, número de parámetros o tamaño comprimido solamente. Se medirá el modelo real empaquetado y en ejecución.

## 7. Idiomas y detección automática

La meta de producto es que el usuario hable con naturalidad y HBG identifique el idioma sin pedirle que navegue por ajustes.

La implementación debe avanzar de forma verificable:

1. Crear un conjunto de pruebas de español con acentos y ruido cotidianos.
2. Identificar modelos adicionales y comprobar su licencia, calidad y tamaño.
3. Comparar detección de idioma independiente frente a selección contextual entre modelos.
4. Añadir un idioma solo cuando el conjunto de pruebas lo valide.
5. Cuando la confianza sea insuficiente, solicitar que se repita la frase; no inventar una transcripción ni cambiar silenciosamente de idioma.

La detección automática debe distinguir entre idiomas soportados. No se prometerá identificación universal de cualquier idioma hasta que exista evidencia técnica.

## 8. Presupuesto de recursos y criterios de aceptación

Los siguientes valores son **objetivos iniciales de ingeniería**, no resultados medidos ni promesas. Se ajustarán después de obtener una línea base en el Galaxy A05s y otros equipos modestos.

| Métrica | Objetivo de diseño |
|---|---|
| Red durante reconocimiento | 0 solicitudes; comprobable con prueba offline |
| Descargas posteriores | 0; modelos incluidos en instalación |
| Activación | Solo tras acción expresa del usuario |
| Modelo de comandos | Tan pequeño como permita la precisión; medir bytes reales |
| RAM | Medir pico y memoria sostenida; minimizar modelos residentes |
| Latencia | Medir desde fin de frase hasta texto/intención |
| CPU y batería | Medir en sesiones cortas y prolongadas |
| Precisión | Medir WER para dictado y tasa de acierto/error para comandos |
| Falsas activaciones | Medir falsos positivos por hora de audio no dirigido |
| Robustez | Ruido ambiente, pausas, acentos, nombres HBG y pronunciaciones alternativas |

Cada informe de benchmark registrará: modelo y versión, licencia, idioma, ABI, tamaño del archivo, tamaño instalado, RAM pico, tiempo de carga, latencia p50/p95, CPU, batería, WER/tasa de acierto y condiciones del ensayo.

## 9. Integración Android prevista

- Mantener la captura y el ciclo de vida del micrófono en Kotlin nativo.
- Sustituir gradualmente la dependencia del reconocedor del sistema por una interfaz propia `HbgSpeechEngine`.
- Implementar adaptadores para el runtime elegido, sin acoplar la lógica de producto a una librería concreta.
- Incluir modelos y bibliotecas nativas únicamente para las ABI realmente soportadas.
- Mantener los modelos como assets locales de solo lectura y verificar integridad/versionado.
- Evitar cargar todos los modelos simultáneamente; cargar bajo demanda y liberar recursos al finalizar.
- Respetar el foreground service y las restricciones Android vigentes para micrófono.
- La voz reconocida debe entrar al mismo enrutamiento y autorización de acciones HBG que la entrada táctil o textual.
- Los errores de permisos deben ser explicables y recuperables; Android puede limitar qué ajustes concretos se pueden abrir directamente.

### Contrato de interfaz sugerido

```kotlin
interface HbgSpeechEngine {
    suspend fun initialize(config: SpeechEngineConfig): EngineStatus
    fun startSession(mode: SpeechMode, languagePolicy: LanguagePolicy)
    fun stopSession()
    fun release()
}

enum class SpeechMode { HBG_COMMANDS, FREE_DICTATION }

sealed interface SpeechEvent {
    data class Partial(val text: String, val language: String?, val confidence: Float?) : SpeechEvent
    data class Final(val text: String, val language: String?, val confidence: Float?) : SpeechEvent
    data class Error(val code: String, val recoverable: Boolean) : SpeechEvent
}
```

Este contrato es una propuesta de diseño; todavía no está implementado en el código.

## 10. Seguridad, privacidad y comportamiento

- Indicador visible de sesión activa y control de parada inmediato.
- Ningún audio se almacena de forma persistente por defecto.
- No registrar audio, transcripciones sensibles ni datos personales en logs.
- No enviar audio, muestras, transcripciones ni telemetría a servicios externos.
- La falta de red no debe degradar ni bloquear el reconocimiento.
- El modelo solo produce texto/intenciones candidatas; la autorización pertenece a HBG.
- Acciones sensibles requieren el mismo nivel de autorización y confirmación que cualquier otro canal.
- Si el usuario desactiva Manos Libres, se detiene captura, VAD y ASR y se libera el recurso del micrófono.

## 11. Plan de trabajo por fases

### Fase 0 — Especificación y línea base
- Inventariar los comandos reales de HBG que deben reconocerse.
- Definir idiomas prioritarios y muestras de prueba representativas.
- Medir tamaño actual del APK y recursos nativos.
- Establecer pruebas reproducibles en Galaxy A05s.

**Salida:** catálogo de comandos, corpus de evaluación y métricas base.

### Fase 1 — Prueba de concepto local
- Integrar una rama experimental del runtime candidato en un módulo aislado.
- Probar un modelo español adecuado; no asumir que un modelo chino/inglés sirve para español.
- Medir VAD + ASR en dispositivo real.
- Confirmar modo avión, ausencia de tráfico y funcionamiento después de reiniciar.

**Salida:** informe de viabilidad con mediciones reales.

### Fase 2 — Motor de comandos HBG
- Implementar KWS/VAD y ASR especializado.
- Crear normalizador de frases y catálogo de intenciones.
- Conectar el intérprete a los guards actuales sin ejecutar acciones por fuera de ellos.
- Probar falsos positivos, nombres de módulos y frases equivalentes.

**Salida:** comandos HBG locales verificables.

### Fase 3 — Multilingüe y detección automática
- Añadir idiomas/modelos validados.
- Medir LID y selección de modelo.
- Verificar memoria al cambiar idioma y liberar modelos anteriores.
- Mantener los paquetes incluidos en la instalación.

**Salida:** matriz de idiomas soportados con precisión y recursos medidos.

### Fase 4 — Dictado libre
- Evaluar modelo compacto independiente.
- Activarlo solo bajo demanda.
- No incorporarlo si incumple límites de recursos o precisión.

**Salida:** dictado offline opcional y medido.

### Fase 5 — Integración y liberación
- Eliminar el fallback no confiable al reconocedor de sistema.
- Actualizar permisos, documentación y pruebas.
- Ejecutar CI, pruebas Android y pruebas físicas.
- Revisar licencias de runtime, modelos, vocabularios y assets.
- Solicitar aprobación del OWNER antes de cualquier merge/publicación.

## 12. Puertas de aprobación

No se pasa de fase sin evidencia:

- [ ] El audio permanece en el dispositivo y la prueba de red no detecta tráfico de voz.
- [ ] Funciona en modo avión después de la instalación.
- [ ] Los modelos necesarios están incluidos; no hay descargas ni pasos manuales.
- [ ] No depende de SpeechRecognizer del sistema.
- [ ] Manos Libres no escucha antes de activación expresa.
- [ ] Stop detiene captura y libera recursos.
- [ ] Los comandos pasan por autorización HBG.
- [ ] Español probado en Galaxy A05s con métricas reproducibles.
- [ ] Tamaño APK, RAM, latencia, CPU y batería documentados.
- [ ] Licencias y redistribución aprobadas.
- [ ] CI y pruebas Android satisfactorias.
- [ ] Aprobación expresa del OWNER para integrar/liberar.

## 13. Estado de implementación al crear este documento

**Implementado en este cambio:** únicamente este documento de arquitectura y planificación.

**No implementado todavía:** runtime sherpa/Vosk, bibliotecas JNI, modelos ASR, VAD/KWS, LID, nueva interfaz Kotlin, eliminación del reconocedor Android, benchmarks, APK o pruebas físicas.

El código existente de voz todavía utiliza el reconocedor on-device de Android y su mecanismo de disponibilidad/modelos. No se debe considerar cumplido el requisito de motor propio hasta reemplazarlo y demostrarlo mediante pruebas.

## 14. Próxima tarea técnica concreta

1. Inspeccionar el estado actual de `VoiceWakeService.kt`, `SpeechLocaleSelector.kt`, `MainActivity.kt`, `build.gradle.kts` y el manifiesto en el HEAD real de la rama.
2. Inventariar los comandos HBG existentes, sin inventar capacidades.
3. Obtener un modelo ASR español candidato con licencia redistribuible y artefactos verificables.
4. Crear una prueba de concepto aislada de sherpa-onnx con un solo modelo español, medirla en Galaxy A05s y comparar con un baseline.
5. Decidir si el primer motor será CTC o Transducer solo con resultados de precisión, tamaño y latencia.

**Regla final:** primero demostrar que reconoce bien y rápido en el teléfono objetivo; después integrar en la aplicación. No añadir un modelo pesado al APK por intuición ni declarar una arquitectura terminada sin medirla.


---

## 15. Resultados concretos de la primera investigación — 2027-01-01

### Candidato español encontrado

Se identificó `sherpa-onnx-tiny-asr-zipformer-es-int8` en la documentación oficial de TinyASR/sherpa-onnx.

- Familia: Zipformer Transducer, reconocimiento offline no streaming.
- Idioma: español.
- Archivo publicado: `sherpa-onnx-tiny-asr-zipformer-es-int8.tar.bz2`.
- Tamaño exacto del asset de descarga consultado en GitHub Releases: 55,129,623 bytes (52.58 MiB).
- SHA-256 del asset publicado: `1060e3b8b7e87c93ef4a12eae51d80bee2857f14d7dfa60d42d09abb04d7fbb9`.
- Licencia declarada para los pesos TinyASR: Apache-2.0.
- La documentación enumera español, inglés, francés, alemán, italiano, portugués y chino simplificado/tradicional entre los modelos Zipformer TinyASR disponibles. Son paquetes separados, no un único modelo que detecte todos esos idiomas.
- El modelo INT8 reduce el tamaño frente a FP32; el paquete de español figura como 55 MB en la tabla oficial.

Fuentes:
- https://k2-fsa.github.io/sherpa/onnx/tiny-asr/index.html
- https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models

### Compatibilidad del runtime — bloqueo técnico real

La documentación oficial advierte que el soporte TinyASR se añadió a la rama `master` después de sherpa-onnx `v2.0.4`; la versión estable `v2.0.4` no contiene ese soporte y requiere construir sherpa-onnx desde el código fuente.

El AAR Android oficial de sherpa-onnx `v2.0.4` tiene 58,117,176 bytes (55.42 MiB), SHA-256:
`1a0408dd0b315e20c2f7a340476c56e5581e923f44e0dc38e9f7750640905efc`.

Esto significa:
- No se debe añadir simplemente el AAR estable 2.0.4 y declarar que TinyASR funcionará.
- Para usar TinyASR hay que construir y validar una versión Android del runtime con soporte posterior a 2.0.4, o encontrar otro modelo español compatible con un runtime estable.
- El tamaño final del APK no se puede deducir sumando el AAR completo y el modelo: Gradle puede filtrar ABI, y el resultado debe medirse en un APK real.
- El ejemplo oficial de Android sherpa-onnx v2.0.4 declara minSdk 28; la app HBG declara minSdk 26. La compatibilidad de la AAR con minSdk 26 debe verificarse antes de integrarla.

Fuente de compatibilidad:
- https://k2-fsa.github.io/sherpa/onnx/tiny-asr/index.html
- https://github.com/k2-fsa/sherpa-onnx/tree/master/android/SherpaOnnxJavaDemo

### Rendimiento publicado — no extrapolar

La documentación TinyASR incluye una prueba de un archivo de 3.526 segundos que se decodifica en 0.061 segundos (RTF 0.017), con un modelo TinyASR coreano y el entorno de prueba de la documentación. Ese resultado NO corresponde al modelo español ni al Galaxy A05s, por lo que no constituye una medición válida para HBG ni para el teléfono objetivo.

### Decisión técnica provisional

TinyASR español INT8 es el candidato mejor identificado para una prueba comparativa, pero no se aprueba todavía para producción ni para integrarlo al APK. Sus 52.58 MiB comprimidos no cumplen por sí solos el objetivo de tamaño casi nulo. Se debe comparar con una ruta de comandos HBG basada en KWS/gramática especializada, que puede ser mucho menor pero no reemplaza el dictado libre.

### Estado de pruebas

- [x] Identificado un modelo español Zipformer INT8.
- [x] Verificada la licencia declarada por la documentación oficial del modelo.
- [x] Verificado el tamaño y SHA-256 del asset de descarga en GitHub Releases.
- [x] Verificado que TinyASR no está soportado por la release estable 2.0.4.
- [ ] Construir un runtime Android compatible con TinyASR.
- [ ] Obtener y verificar el modelo localmente.
- [ ] Ejecutar el conjunto de pruebas español en un host reproducible.
- [ ] Ejecutar la prueba en Samsung Galaxy A05s.
- [ ] Medir tamaño final por ABI, RAM, latencia, CPU y batería.
- [ ] Comparar el coste de un motor KWS especializado para comandos HBG.

**No se ha añadido aún ninguna dependencia sherpa, biblioteca nativa ni modelo al APK.** Se evita introducir una integración que el runtime estable no soporta o un modelo cuyo tamaño y rendimiento no han sido aceptados.


## 16. Comparación adicional: Vosk español pequeño

Se investigó Vosk como alternativa práctica para el primer prototipo Android.

- Modelo: `vosk-model-small-es-0.42`.
- Tamaño publicado en catálogo oficial: 39 MB.
- Licencia: Apache-2.0.
- Perfil: modelo wideband pequeño para Android/Raspberry Pi; reconocimiento continuo con API streaming y vocabulario/gramática reconfigurable.
- Métricas publicadas por el proveedor: WER 16.02 (Common Voice test), 16.72 (MTEDx test) y 11.21 (MLS). Estas cifras son del benchmark publicado por Vosk, no una medición HBG.
- El catálogo de Vosk estima que sus modelos pequeños requieren aproximadamente 300 MB de memoria durante ejecución.
- Existe artefacto Android en Maven Central `com.alphacephei:vosk-android`; la documentación oficial indica que la integración Android usa Maven Central.
- La versión 0.3.47 del AAR aparece con tamaño aproximado de 11.7 MB en el índice Maven consultado; debe verificarse el tamaño de la versión finalmente fijada y de sus dependencias.

Fuentes:
- https://alphacephei.com/vosk/models
- https://alphacephei.com/vosk/install
- https://central.sonatype.com/artifact/com.alphacephei/vosk-android/0.3.47

### Comparación preliminar de paquetes (no APK final)

| Alternativa | Modelo español | Runtime Android publicado | Memoria publicada | Observaciones |
|---|---:|---:|---:|---|
| Vosk small es-0.42 | 39 MB | AAR 0.3.47 aprox. 11.7 MB | aprox. 300 MB | Streaming; vocabulario/gramática; runtime estable disponible |
| TinyASR Zipformer es INT8 | 52.58 MiB comprimidos | AAR sherpa 2.0.4 aprox. 55.42 MiB, pero esa versión no soporta TinyASR | No hay medición comparable verificada | Requiere compilar sherpa posterior a 2.0.4; offline por frases, no streaming |

No sumar estas columnas como si fueran el APK instalado: las dependencias pueden filtrar ABI, hay compresión y modelos pueden extraerse a almacenamiento interno. El tamaño final y la RAM deben medirse en la compilación y el teléfono.

### Recomendación técnica para la primera prueba integrada

**Vosk small es-0.42 es la opción más práctica para la primera integración experimental**, no porque sea el mejor reconocedor universal, sino porque:
1. El modelo español es menor que el TinyASR Zipformer español publicado.
2. Tiene una integración Android estable documentada en Maven Central.
3. Su API streaming y la gramática permiten evaluar comandos HBG y dictado con el mismo modelo.
4. No requiere construir primero un runtime sherpa desde una rama posterior a la release.

Su principal riesgo es el consumo de memoria (aprox. 300 MB según el proveedor) y la precisión limitada del modelo pequeño. No se debe habilitar en producción ni sustituir el servicio actual hasta medirlo en el Galaxy A05s y verificar las frases reales de HBG.

### Decisión pendiente del OWNER

Para pasar de investigación a integración ejecutable se requiere aceptar el compromiso de la primera prueba:
- Modelo español solamente en la primera fase.
- Modelo empaquetado dentro de la aplicación; sin descargas ni configuración manual por parte del usuario.
- Incremento aproximado de decenas de MB en el APK, más runtime; se medirá el tamaño real.
- Consumo objetivo a verificar; referencia publicada de Vosk small: ~300 MB RAM.
- La autodetección multilingüe queda para la siguiente fase; no se fingirá soporte de idiomas sin modelos validados.

La arquitectura mantiene preparada la separación entre motor, idioma de entrada y salida TTS, de modo que un resultado negativo en Vosk permita sustituir el motor sin reescribir el enrutamiento de comandos.


---

## 17. Reorientación para el desarrollo: HBG Command Voice primero

**Estado:** implementación inicial de endurecimiento en la rama de trabajo; el motor acústico propio todavía no está integrado.

La revisión del código existente confirmó que HBG ya dispone de:
- VoiceCommandBar.tsx: consola global, control de sesión y activación explícita.
- lingua.ts: normalización, wake phrases e interpretación determinista de intenciones.
- voiceCommandCatalog.ts: catálogo de órdenes de UNIVERSO, VIBRA e INSTINTO.
- actionExecutor.ts: enrutamiento a acciones HBG existentes.
- VoiceWakeService.kt: ciclo de vida nativo, escucha activada expresamente y detección de wake phrase.

### Decisión de arquitectura

La primera entrega no será dictado general. Se priorizará un motor acústico especializado para el dominio de órdenes HBG:

1. Wake-word / VAD: detección local de voz útil y activación de los nombres públicos HBG, VIBRA e INSTINTO.
2. Command recognizer: reconocimiento de órdenes del catálogo y sus variantes; no necesita transcribir conversaciones abiertas.
3. HBG LINGUA: reutilizar la interpretación textual existente, sin duplicar reglas de negocio.
4. Command gate: aceptar solo intenciones conocidas y aplicar el ciclo de permisos, confirmaciones y guards ya existente.
5. Dictado libre: módulo opcional y separado, cargado solo cuando una función lo solicite.

No se autoriza que el texto reconocido ejecute directamente operaciones privilegiadas. El reconocimiento acústico solo produce una hipótesis; LINGUA clasifica y la aplicación mantiene la decisión y las autorizaciones.

### Corrección inmediata aplicada en la rama

La revisión detectó una discrepancia: el comentario de VoiceWakeService.kt afirmaba que nunca descargaba modelos, pero la implementación llamaba a triggerModelDownload() en ciertos escenarios. Se eliminó esa ruta:
- no se solicita ni programa descarga de paquetes de idioma;
- si el proveedor no puede verificar un modelo local ya instalado, la escucha se detiene con estado offline-language-unavailable;
- la interfaz ya no muestra progreso ni botón para cancelar descargas inexistentes;
- el vocabulario de sesgo se centralizó en VoiceCommandVocabulary.kt, separado del ciclo de vida del servicio;
- se añadieron pruebas nativas para unicidad, cobertura de comandos principales y exclusión de nombres/comandos privados.

**Límite importante:** estos cambios endurecen el reconocedor Android existente; todavía no lo convierten en un motor acústico propio ni eliminan la dependencia del proveedor del sistema. La interfaz debe describir esa limitación con honestidad.

### Ruta de investigación e implementación del motor propio

La próxima fase debe comparar, sin integrar a ciegas:
- KWS compacto para wake phrases españolas;
- VAD ligero para reducir consumo y falsos positivos;
- clasificador acústico de intenciones HBG con un vocabulario cerrado;
- runtimes Android compatibles con ABI y minSdk actuales;
- posibilidad de entrenar/validar modelos propios con voces consentidas y un corpus reproducible.

Criterios de aceptación previos a sustituir el proveedor:
- cero tráfico de audio fuera del dispositivo;
- cero descargas de modelos después de instalar;
- precisión de órdenes medida en un conjunto de prueba independiente, con falsos despertares y falsos comandos medidos por separado;
- latencia p50/p95, RAM pico, CPU y consumo de batería medidos en Galaxy A05s;
- cobertura de español validada antes de declarar otros idiomas;
- fallback seguro: baja confianza = pedir repetición, nunca adivinar una acción.

### Revisión de la recomendación Vosk

La recomendación anterior de integrar Vosk como primer paso queda **suspendida**. No se añadirá un modelo de 39 MB ni una nueva dependencia hasta demostrar que una solución command-first más pequeña no alcanza los criterios de precisión y rendimiento. Vosk y TinyASR permanecen como referencias comparativas, no como decisiones aprobadas.


### Investigación de KWS compacto y decisión de entrenamiento — 2027-01-01

La investigación adicional refuerza la ruta de un modelo acústico pequeño entrenado para vocabulario HBG, pero también muestra que no existe un modelo español universal listo para enchufar:

- TensorFlow Lite Micro documenta un ejemplo de reconocimiento de dos palabras con un modelo cuantizado inferior a 20 kB. Es una demostración de viabilidad para clasificación de pocas palabras, no un modelo español ni un reconocedor de órdenes HBG listo para producción.
- microWakeWord es un framework abierto para entrenar wake words personalizados y producir modelos pequeños. Su documentación advierte que conseguir baja tasa de falsos positivos y falsos negativos requiere trabajo avanzado de generación de muestras y ajuste.
- En la discusión oficial de sherpa-onnx sobre KWS en español, el mantenedor indica que el modelo para una palabra clave española debe entrenarse; no se debe asumir que el catálogo KWS preentrenado en inglés/chino sirve para español.

Referencias:
- TensorFlow Lite Micro, Micro Speech Training: https://github.com/tensorflow/tflite-micro/blob/main/tensorflow/lite/micro/examples/micro_speech/train/README.md
- microWakeWord: https://github.com/OHF-Voice/micro-wake-word
- sherpa-onnx, KWS en español: https://github.com/k2-fsa/sherpa-onnx/discussions/1504

#### Diseño de entrenamiento propuesto

1. **Modelo A — wake phrase:** clasificador streaming para las frases de activación públicas, con clases negativas de silencio, ruido y habla no objetivo.
2. **Modelo B — comandos cerrados:** clasificador multiclase pequeño para órdenes sin entidades abiertas (play, pause, resume, next, previous, volume up/down, stop, cancel, navigation y Auto DJ).
3. **Slots de texto:** nombres de canciones, artistas, listas, conceptos creativos y frases libres se mantienen como entrada de texto/dictado separado; no se simula que el clasificador de comandos los transcribe.
4. **Pipeline:** PCM mono 16 kHz → VAD/ventanas → características log-mel o MFCC → clasificador DS-CNN/TC-ResNet compacto INT8 → puntuación y umbral calibrado → HBG LINGUA → guards existentes.
5. **Datos:** voces consentidas de varios hablantes y acentos, muestras negativas difíciles, música de fondo y ruido realista. No usar grabaciones privadas sin consentimiento ni depender exclusivamente de TTS sintético.
6. **Validación:** separar hablantes entre entrenamiento y prueba; medir precisión por comando, falsos disparos por hora, tasa de rechazo, latencia p95 y memoria pico. Un umbral de confianza bajo debe pedir repetición.

El modelo inicial no intentará detectar automáticamente todos los idiomas. Primero se validará español real. La arquitectura permitirá incorporar otros idiomas solo cuando existan datos, modelo y métricas propios.

**Decisión recomendada:** prototipar primero wake phrase + 10–15 comandos cerrados con un modelo cuantizado especializado. No incorporar un runtime de ASR general ni paquetes de idioma hasta demostrar que los comandos HBG necesitan esa capacidad adicional.


## 18. Integración global de Manos Libres en Universo HBG — 2027-01-01

### Regla de propiedad
Manos Libres es una capacidad transversal del Universo HBG, no una función propiedad de VIBRA. HBG CORE mantiene la interpretación y coordinación global; cada módulo expone acciones mediante el registro de capacidades y sus guards habituales.

### Ciclo de vida del frontend
- \`VoiceCommandBar\` se monta una sola vez desde \`Shell\` y permanece montado durante la navegación entre módulos.
- No debe depender de que \`LazyHBGCoreModule\` esté abierto ni de que VIBRA esté activa.
- El servicio nativo emite \`hbg:voice-command\` y \`hbg:voice-status\`; el receptor global debe permanecer suscrito durante toda la sesión del Shell.
- No crear una segunda instancia de \`VoiceCommandBar\` en HBG CORE, VIBRA, INSTINTO o AUTO DJ.
- En Android, la activación de Manos Libres sigue siendo expresa y el servicio nativo gestiona la escucha; la voz del asistente debe pausar temporalmente la captura para evitar eco y reanudarla al terminar.
- En PWA, Web Speech depende del navegador y de su política de permisos/red; no afirmar que equivale a escucha permanente nativa ni que funciona con la aplicación cerrada.

### Enrutamiento de órdenes
El resultado reconocido se interpreta una sola vez por HBG CORE. La navegación y las acciones de cada módulo pasan por \`hbgCore.dispatchAction\`, que puede activar el módulo propietario de una capacidad lazy antes de ejecutar su handler. El reconocimiento acústico nunca concede permisos ni evita guards, confirmaciones o Authority.

### Estado de implementación
- [x] Montaje único de la consola de voz en \`Shell\`.
- [x] Eliminación de la instancia que estaba dentro de \`UniversoModule\`.
- [x] Preferencia de TTS renombrada a clave global, conservando lectura del valor anterior.
- [x] Cobertura estática para verificar que Shell contiene una sola instancia y HBG CORE no duplica el componente.
- [ ] Ejecutar suite, typecheck, build y CI sobre el SHA consolidado.
- [ ] Verificar en dispositivo que los eventos de voz llegan después de navegar entre Inicio, INSTINTO, VIBRA y AUTO DJ.
- [ ] Verificar físicamente el servicio Android, permisos, wake phrase, bloqueo de pantalla, ducking y reanudación de TTS en Galaxy A05s.
- [ ] Evaluar un motor acústico HBG propio; el vocabulario de sesgo actual no constituye un modelo ASR.

Este checkpoint documenta el montaje global del frontend; no declara terminada ni certificada la escucha de extremo a extremo.
