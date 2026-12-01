# Universo HBG — Checkpoint de continuidad
**Fecha:** 1 de diciembre de 2026  
**Repositorio:** `humbertogomez310-beep/Hbg-Universe`  
**Rama oficial de integración:** `deploy/pwa-render`

## Forma de trabajo acordada

- El responsable técnico conduce de forma proactiva la auditoría, planificación, implementación, pruebas automatizadas, diagnóstico y preparación de versiones.
- El propietario prueba la aplicación en su dispositivo y comunica lo que observa de manera natural; no necesita redactar informes técnicos ni repetir observaciones ya registradas.
- Cada reporte se conserva en la auditoría continua de experiencia real. Se corrige la causa raíz y se buscan defectos relacionados y regresiones.
- Las decisiones técnicas reversibles dentro del alcance se ejecutan sin pedir aprobación rutinaria. El propietario conserva la autoridad sobre decisiones irreversibles, cambios de producto, privacidad, permisos sensibles y publicación.
- Cada bloque termina con un checkpoint vigente, breve y suficiente para retomar el trabajo desde otro chat.
- No se eliminan módulos, archivos ni dependencias por intuición. Primero se mide y se demuestra que están obsoletos, duplicados o sin uso.

## Base integrada y arquitectura de voz

- PR #72: navegación superior y adaptación del idioma de reconocimiento Android.
- PR #73: flujo CI para generar APK Android debug.
- PR #74: reconocimiento/TTS adaptado al dispositivo y pruebas.
- PR #75: espera por voz, activación parcial y ajuste relativo de volumen.
- Último commit oficial integrado conocido: `0a6f1cc0f6d0970a6b97c553654daf3314150e39`.
- La barra global de voz vive en `Shell.tsx`; no se duplican micrófonos ni intérpretes dentro de cada módulo.
- HBG LINGUA es el motor global de interpretación local. Las correcciones personales de INSTINTO son apoyo para transcripciones que el intérprete principal no reconoce; no deben reemplazar órdenes que HBG LINGUA ya entiende.
- HBG Core enruta las acciones registradas y activa los módulos cargados bajo demanda.
- Se preservan la flecha superior de regreso y el comportamiento físico/gestual Atrás de Android.

## Auditoría de experiencia real — observaciones del propietario

### Confirmado en el teléfono

1. El modo de espera funciona: después de «apágate», el sistema vuelve a activarse cuando el usuario dice «HBG».

### Nuevos defectos reportados

2. La orden «pon música» no inicia la reproducción y otras formulaciones naturales no se reconocen de forma consistente.
3. Al decir «Oye HBG», falta una respuesta audible inmediata. La demora provoca que el usuario repita la frase y el reconocimiento termina acumulando activaciones repetidas.
4. Después de cada orden, la respuesta tarda demasiado en algunos casos.
5. La interfaz mantiene las interacciones como un historial de chat. El usuario quiere ver brevemente qué entendió el dispositivo y la respuesta, y que el mensaje desaparezca solo después de unos segundos.

## Diagnóstico técnico de los nuevos reportes

- HBG LINGUA ya clasificaba la forma básica «pon música» como `PLAY`, pero la acción `music.play` de VIBRA solo intentaba reanudar una pista existente. No iniciaba la primera pista de la biblioteca cuando todavía no había selección.
- VIBRA se monta de forma diferida y lee su biblioteca local desde IndexedDB. La orden de voz podía llegar antes de que terminara esa lectura inicial.
- `VoiceCommandBar` esperaba a cargar y guardar el perfil de aprendizaje de INSTINTO antes de interpretar cada comando. Esa E/S local añadía latencia innecesaria al camino crítico.
- El detector Android llegaba a ejecutar el primer resultado parcial que contuviera cualquier palabra después de «Oye HBG» (por ejemplo, «pon»), y después descartaba el resultado final más completo. Eso podía convertir una orden válida en UNKNOWN antes de que terminara de reconocerse.
- El detector también conservaba el destino conversacional, pero no siempre enviaba una señal final para que la interfaz respondiera verbalmente «Sí, dime». Los resultados parciales no deben ejecutar acciones ni disparar voz porque pueden interrumpir una orden pronunciada junto con la frase de activación.
- La interfaz guardaba hasta 50 mensajes de voz en `localStorage` y los mostraba como conversación persistente.

## Correcciones en curso

**Rama:** `feat/voice-fast-response-natural-commands-2026-12-01`

- Ampliar HBG LINGUA para reconocer más formas cotidianas de pedir música, sin reemplazar el motor ni confundir nombres de canciones con la orden genérica de reproducir.
- Hacer que `music.play` se comporte como el control visible del reproductor: reanudar la pista seleccionada o iniciar la primera pista local disponible. Si la lectura inicial aún no terminó, consultar la biblioteca local bajo demanda.
- Usar los resultados parciales únicamente para armar el destino de activación; ejecutar la orden solo con el resultado final completo, evitando clasificar verbos incompletos como «pon» o «repro» como comandos desconocidos.
- Responder «Sí, dime» al confirmar una frase de activación sola. Si la frase y el comando llegan en una misma intervención, no interrumpir al usuario con una respuesta anticipada.
- Cargar el perfil de aprendizaje en segundo plano. HBG LINGUA clasifica primero; las correcciones personales solo se aplican como fallback cuando el texto original resulta desconocido. La persistencia del aprendizaje no bloquea el comando.
- Si una acción tarda más de 350 ms, dar una confirmación breve mientras sigue ejecutándose; las acciones rápidas no reciben una frase adicional innecesaria.
- Sustituir el historial de chat por una tarjeta temporal que muestra «TE ESCUCHÉ» y «HBG». La tarjeta desaparece automáticamente a los 8 segundos y se eliminan los antiguos historiales persistidos. Los errores de una orden también desaparecen con la tarjeta; solo los fallos del micrófono o del servicio Android permanecen visibles hasta corregirlos.

## Siguiente secuencia obligatoria

1. Revisar el diff completo y ejecutar pruebas HBG LINGUA, executor, TypeScript, PWA y Android.
2. Corregir cualquier fallo de CI antes de integrar.
3. Abrir PR hacia `deploy/pwa-render`; no integrar cambios sin validación.
4. Generar APK desde el commit integrado y registrar su SHA-256.
5. Repetir en el teléfono: decir «Oye HBG» y esperar «Sí, dime»; pedir «pon música» con y sin pista seleccionada; probar varias formulaciones; comprobar la respuesta a órdenes rápidas y lentas; verificar que el mensaje visual desaparece a los 8 segundos.
6. Incorporar los nuevos resultados reales al checkpoint y continuar con los defectos que el propietario vaya detectando.

## Alcance inmediato

Prioridad exclusiva: comprensión de órdenes de voz, confirmación rápida, reproducción musical desde la voz y presentación temporal de las interacciones. No iniciar módulos nuevos ni rediseñar VIBRA durante este bloque.

La activación DSP/hardware de bajo consumo queda como investigación posterior condicionada a compatibilidad y acceso real del dispositivo. No se promete a una APK normal el registro universal de una palabra personalizada en el DSP del fabricante.


---

## Checkpoint actualizado — integración de voz y siguiente fase online/offline
**Actualizado:** 1 de diciembre de 2026, después de integrar PR #77.

### Integración completada

- PR #77, `feat/voice-fast-response-natural-commands-2026-12-01`, quedó integrado en `deploy/pwa-render`.
- Commit de merge: `722cda8f1e4fa59b68d62e35c21f215a1686f023`.
- Commit probado en PR: `a84126e5e930f3e3a2c4aada2a0b6c35caa651bb`.
- Se verificó que el árbol de archivos del commit probado y el del commit integrado es idéntico: `8dc6280ffc9b4409ee585a00444a865a61014066`.
- CI de aplicación, pruebas, TypeScript y build de producción/local-first pasó en el commit de PR.
- La compilación Android del workflow #48 pasó para el commit integrado `722cda8f1e4fa59b68d62e35c21f215a1686f023` (run `46748820661`, conclusión `success`) y publicó el artefacto oficial desde `deploy/pwa-render`.
- APK oficial entregada al propietario: `Universo-HBG-debug.apk`, 2,656,435 bytes.
- SHA-256 verificado localmente y coincidente con `SHA256SUMS.txt`: `28139d6e3232a23fd28665e1d928504e09d1d5bf73703f7f7b83aeac7e5e315e`.
- El propietario expresó satisfacción con esta integración. La validación funcional posterior en su teléfono sigue siendo la fuente de verdad para cualquier nuevo ajuste.

### Cambios de voz incluidos en PR #77

- Los resultados parciales de reconocimiento ya no ejecutan comandos; se espera al resultado final para evitar cortar frases como «pon música».
- La activación sola debe producir «Sí, dime»; una orden pronunciada junto a la frase de activación no debe ser interrumpida.
- Se amplió el reconocimiento de expresiones naturales para reproducir música.
- `music.play` reanuda la pista activa o inicia la primera pista local disponible; si no hay música local, comunica ese estado.
- El perfil de aprendizaje se carga y persiste en segundo plano, fuera del camino crítico de ejecución.
- Para acciones que tardan, se ofrece confirmación breve; las rápidas evitan voz redundante.
- Las interacciones se muestran temporalmente durante 8 segundos, sin historial de conversación persistente.
- Se conservan las reglas previas: procesamiento de voz local/offline, idioma y TTS adaptados al dispositivo, y no introducir fallback de reconocimiento en la nube sin una decisión explícita de privacidad.

### Siguiente trabajo acordado: modo híbrido Local-first + Online automático

**Requisito de producto expresado por el propietario:** Universo HBG debe seguir funcionando cuando el dispositivo no tenga datos o conexión. Cuando la conectividad vuelva, la aplicación debe detectar la reconexión y aprovechar automáticamente las capacidades online para sincronización, servicios remotos y operaciones que generen valor y puedan monetizarse.

**Principio de arquitectura:** offline-first no significa offline-only. La experiencia local debe seguir disponible sin conexión; al recuperar Internet, HBG pasa a modo híbrido online sin perder ni bloquear las funciones locales.

#### Comportamiento esperado

1. Detectar cambios reales de conectividad y distinguir conexión disponible de acceso efectivo a Internet/servicios.
2. Sin conexión: mantener las funciones locales, biblioteca y datos guardados; encolar de forma segura las operaciones que puedan sincronizarse más tarde.
3. Al reconectar: recuperar sesión/estado de red, sincronizar cambios pendientes de forma idempotente, resolver conflictos con reglas explícitas y reanudar servicios online.
4. Con conexión: enrutar a servicios remotos las capacidades que realmente los necesitan o mejoran con IA/infraestructura cloud; conservar ejecución local para funciones que no requieren nube.
5. Si la conexión se pierde durante una operación, degradar con gracia al modo local cuando sea posible, conservar el trabajo y evitar duplicados.
6. Mostrar con claridad el estado Offline / Conectando / Online / Sincronizando y los errores accionables.
7. Respetar preferencias del usuario para ahorro de datos, Wi-Fi/datos móviles, sincronización y funciones online; no realizar transferencias grandes o sorpresivas.
8. Auditar seguridad, autenticación, permisos HBG Authority, protección de datos y manejo de secretos antes de habilitar operaciones remotas.

#### Monetización y límites

- La monetización debe venir de servicios online de valor real (por ejemplo, capacidades premium de IA/cloud, sincronización/almacenamiento ampliado u otros servicios aprobados de HBG), no de consumir datos móviles innecesariamente.
- No generar tráfico artificial ni gastar el plan de datos del usuario sin beneficio claro, transparencia y controles.
- Definir por separado modelo comercial, precios, límites de uso, consentimiento y tratamiento de datos antes de activar cobros o servicios de pago.
- No activar publicidad, cobros, compras, suscripciones ni servicios externos como parte automática de esta tarea sin aprobación del propietario.
- La transición online no puede saltarse HBG Authority ni exponer la frase secreta de desarrollo.

#### Orden de implementación para la próxima sesión

A. Auditar conectividad, service worker/PWA, persistencia local, colas de sincronización y endpoints existentes; mapear qué módulos pueden trabajar localmente y cuáles requieren backend.  
B. Definir un único gestor de estado de conectividad y política de sincronización, evitando que cada módulo implemente su propio detector incompatible.  
C. Implementar transición Offline → Online y Online → Offline, cola durable, reintentos con backoff, idempotencia y resolución explícita de conflictos.  
D. Conectar de forma selectiva capacidades online existentes, sin reemplazar ni romper los flujos locales.  
E. Añadir pruebas automatizadas de desconexión, reconexión, pérdida de red durante una operación, duplicados, conflictos y ahorro de datos.  
F. Auditar privacidad, seguridad y HBG Authority; desplegar y generar APK solo después de CI/build aprobados.  
G. Probar en el teléfono: iniciar sin datos, usar funciones locales, recuperar datos móviles/Wi-Fi, comprobar sincronización y capacidades online, volver a desconectar y confirmar continuidad local.

**No iniciar módulos nuevos en paralelo.** La próxima sesión comienza por la auditoría de la arquitectura actual y el diseño del gestor de conectividad/sincronización. No se asume que ya exista una monetización activa ni se habilitan pagos sin aprobación.
