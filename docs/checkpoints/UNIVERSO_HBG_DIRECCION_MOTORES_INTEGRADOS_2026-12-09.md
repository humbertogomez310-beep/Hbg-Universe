# UNIVERSO HBG — Checkpoint oficial: Dirección de motores integrados

**Fecha:** 9 de diciembre de 2026  
**Estado:** checkpoint estratégico oficial  
**Repositorio de continuidad:** GitHub — `humbertogomez310-beep/Hbg-Universe`  
**Rama documental:** `docs/direccion-oficial-motores-integrados-2026-12-09`  
**Base documental:** `deploy/pwa-render`  
**Alcance:** dirección de arquitectura, integración, desarrollo y validación del ecosistema.

---

## 1. Decisión oficial del OWNER

UNIVERSO HBG adopta una nueva dirección de trabajo: dejar de avanzar principalmente como una colección de módulos aislados y pasar a desarrollarse por **capacidades integradas del ecosistema**, aprovechando al máximo los motores, algoritmos, servicios, inteligencia, herramientas y avances que ya existen.

La meta es conectar, recuperar, completar, optimizar y coordinar las capacidades existentes para que trabajen como un sistema coherente. No se trata de acumular pantallas, archivos, motores duplicados ni pruebas aisladas.

**Principio rector:** un motor no se considera aprovechado por el simple hecho de existir, compilar o tener pruebas unitarias. Debe estar activado en el flujo real, conectado con las capacidades que corresponden, respetar la autoridad, producir resultados útiles y contar con evidencia de funcionamiento.

Este cambio modifica la metodología y el orden de trabajo; no cancela la finalización, estabilidad, seguridad, publicación ni los compromisos de producto previamente aprobados.

## 2. Exclusión absoluta de Replit

**Replit está fuera del proyecto UNIVERSO HBG y queda expresamente prohibido utilizarlo como herramienta, entorno, agente, fuente de código, repositorio, mecanismo de ejecución, despliegue o referencia de continuidad.**

No abrir, consultar, sincronizar, importar, exportar ni depender de proyectos, agentes, ramas, archivos o servicios de Replit para trabajar en UNIVERSO HBG.

Toda continuidad técnica y documental se realizará desde el repositorio oficial de GitHub, sus ramas válidas, commits, PR, Actions, archivos y demás herramientas expresamente autorizadas para el proyecto.

No se debe interpretar el nombre histórico de una rama o referencia como autorización para volver a utilizar Replit. Si aparece una referencia heredada relacionada con Replit, se debe tratar como antecedente histórico no operativo y no utilizarla como fuente de trabajo.

## 3. Repositorio y control de cambios

Repositorio oficial: `https://github.com/humbertogomez310-beep/Hbg-Universe`.

- GitHub es la fuente de verdad para el código y la continuidad.
- Antes de intervenir, identificar la rama autorizada y su commit base real.
- No asumir que ramas distintas están sincronizadas.
- No fusionar, rebasar, reemplazar ni sincronizar ramas divergentes a ciegas.
- No descartar ni sobrescribir trabajo existente.
- Mantener cambios en ramas de trabajo aisladas y PR revisables.
- No fusionar ni desplegar sin la autorización requerida del OWNER.
- Registrar commits, rutas, pruebas, resultados y bloqueos con precisión.
- No afirmar que una operación ocurrió si no existe evidencia verificable.

El PR #113, relativo a cobertura inicial de HBG Authority, debe conservarse y evaluarse dentro de la estrategia global. Su existencia no convierte Authority en el único objetivo ni justifica detener trabajos independientes.

## 4. Objetivos permanentes de la nueva metodología

### 4.1 Descubrir y preservar todo el potencial existente

Identificar motores, algoritmos, versiones, servicios, capacidades, interfaces, adaptadores, pruebas, experimentos útiles y conexiones existentes en el repositorio y ramas autorizadas de GitHub.

No duplicar una capacidad ya implementada. No eliminar código útil por antigüedad sin demostrar que está obsoleto, duplicado o es inseguro. Distinguir implementación real, prototipo, simulación, interfaz visual y función pendiente.

### 4.2 Aprovechar cada motor

Para cada motor relevante, determinar:
- Qué responsabilidad tiene y qué capacidades implementa.
- Qué entradas necesita y qué resultados produce.
- Cómo se activa y qué componente lo utiliza.
- Qué funciones están operativas, parciales, desconectadas o simuladas.
- Qué mejoras de calidad, rendimiento, precisión, estabilidad y experiencia pueden incorporarse durante la intervención.
- Qué pruebas demuestran su comportamiento real.

Cuando se intervenga un componente, corregir y perfeccionar en esa misma intervención todo lo razonablemente relacionado, evitando dejar retoques obvios para una auditoría posterior.

### 4.3 Integrar motores y capacidades

Los módulos no deben convertirse en silos. Las integraciones deben ser explícitas, tipadas, mantenibles y observables, mediante contratos y APIs internas, eventos, servicios o adaptadores adecuados a la arquitectura existente.

Evitar dependencias circulares, duplicación de lógica, acoplamiento innecesario y coordinadores paralelos que compitan entre sí. HBG Core debe aprovecharse como coordinador central cuando su diseño y estado real lo permitan; no crear otro núcleo sin una justificación técnica demostrable.

### 4.4 Desarrollar inteligencia transversal verificable

La inteligencia del ecosistema debe interpretar objetivos, consultar contexto y memoria autorizados, seleccionar capacidades, coordinar motores, observar resultados y mejorar recomendaciones o decisiones con el tiempo.

Distinguir claramente:
- Memoria persistente de usuario y de sesión.
- Aprendizaje de preferencias a partir de señales y feedback.
- Adaptación de parámetros y recomendaciones.
- Analítica y evaluación de resultados.
- Entrenamiento o actualización real de modelos, si existe.

No presentar reglas deterministas, plantillas o almacenamiento de datos como entrenamiento de una IA. Todo aprendizaje debe ser explicable, medible, persistente cuando corresponda, reversible y respetuoso de la privacidad y los permisos.

### 4.5 Validar el ecosistema como sistema

Además de pruebas unitarias y de módulo, construir y ejecutar pruebas de integración y flujos completos que atraviesen varios motores. Verificar resultados, errores, permisos, persistencia, recuperación, rendimiento y comportamiento en los entornos compatibles.

Una compilación exitosa no demuestra que una capacidad esté integrada ni que la experiencia completa funcione.

## 5. Arquitectura funcional de referencia

La arquitectura debe aprovechar las piezas existentes, sin imponer duplicaciones:

1. **Motores especializados:** música, reproducción, mezcla, DSP, ecualización, análisis, creatividad, memoria, voz, automatización y otras capacidades.
2. **HBG Core:** interpretación de solicitudes, contexto, coordinación, selección y despacho de capacidades, ejecución y gestión de resultados.
3. **HBG Authority:** identidad, roles, permisos, sesiones, grants, guards, revocación y decisiones de autorización.
4. **Mediador IA:** traducción de intención en planes y operaciones permitidas, bajo Authority.
5. **Memoria e inteligencia transversal:** contexto, preferencias, aprendizaje verificable y evaluación.
6. **Interfaces y dispositivos:** UNIVERSO HBG, VIBRA, INSTINTO, PWA, Android, audio y voz.
7. **Auditoría y observabilidad:** trazabilidad de decisiones, operaciones, resultados, errores y permisos.

Esta es una distribución de responsabilidades, no una orden para crear nuevos motores con esos nombres. Reutilizar las implementaciones existentes y ajustar contratos donde sea necesario.

## 6. Capacidades integradas prioritarias

### Frente 1 — Experiencia musical y audio inteligente

Integrar y aprovechar conjuntamente:
- VIBRA PRO, biblioteca, reproductor y gestión de reproducción.
- Motor DJ, mezcla de dos decks y transiciones.
- Consola y ecualizador de diez bandas.
- DSP, efectos y capacidades reales del dispositivo.
- Music Director, análisis musical, mood/ambiente y scheduler.
- Auto DJ, Party Mode y automatización musical.
- Voz, ducking y controles asociados.
- Memoria de preferencias y adaptación a feedback.

**Resultado esperado:** una experiencia musical coordinada en la que el usuario pueda solicitar un objetivo y los motores colaboren para alcanzarlo, manteniendo controles manuales, transparencia y seguridad.

No asumir que todas estas funciones están completas ni que todas las capacidades del hardware son compatibles. Verificar el estado real del código, dispositivos, audio y conexiones.

### Frente 2 — Inteligencia y memoria transversal

Aprovechar HBG Core, procesador de solicitudes, interpretación de intención, registro de acciones, contexto, memoria, Mediador y mecanismos de feedback. Conectar las capacidades sin duplicar el núcleo ni permitir que la IA eluda Authority.

### Frente 3 — Creatividad y conocimiento

Integrar INSTINTO, compositor, inspiración, letras, proyectos, aprendizaje y memoria creativa con el resto del ecosistema, conservando los datos y el trabajo del usuario.

### Frente 4 — Autoridad y operaciones seguras

Completar HBG Authority, sesiones, grants temporales, autorización por ruta, revocación, auditoría operativa, Mediador y Code Tools. Seguridad transversal desde el principio, sin convertir el trabajo de Authority en un bloqueo artificial para capacidades independientes.

### Frente 5 — Ecosistema y experiencia completa

Integrar Registry, navegación, interfaces, persistencia, sincronización cuando esté disponible, recuperación, PWA, Android, voz, rendimiento, accesibilidad, diseño responsive y coherencia visual/funcional.

## 7. Ejemplo de comportamiento integrado

Ante una solicitud como «Pon música adecuada para este ambiente y encárgate de la sesión», UNIVERSO HBG debería, según capacidades disponibles y permisos:
1. Interpretar el objetivo y aclarar lo imprescindible.
2. Consultar contexto y preferencias autorizadas.
3. Analizar biblioteca, pistas y señales disponibles.
4. Elegir una estrategia musical con Music Director.
5. Coordinar reproducción, mezcla y transiciones con el motor DJ.
6. Aplicar EQ/DSP de diez bandas cuando corresponda y el dispositivo lo soporte.
7. Adaptar el comportamiento mediante feedback y preferencias guardadas.
8. Mantener controles, límites, estados y explicación comprensible para el usuario.

Este ejemplo define una experiencia objetivo, no afirma que todas las integraciones ya estén implementadas.

La misma lógica de coordinación se aplicará a creatividad, memoria, voz, navegación, automatización y administración.

## 8. HBG Authority y límites soberanos

Se mantiene HBG-AUTH 1.0 como autoridad de seguridad para las operaciones protegidas. Deben respetarse la separación USO/DESARROLLO, roles OWNER/USER/SYSTEM, sesiones de desarrollo, mínimo privilegio, deny-by-default, guards independientes, clasificación de intención, protección frente a prompt injection y escalamiento, auditoría y protección especial de Authority.

El permiso crítico `universe.code.modify`, `authority.core.modify` y `universe.command.execute` no se concederá por conveniencia ni se elevará desde datos controlados por el cliente.

TERMINADOR IA es infraestructura privada del OWNER. No debe exponerse como módulo público ni habilitarse fuera de los límites y autorizaciones expresas.

La IA puede proponer o preparar acciones, pero no se convierte en autoridad.

## 9. Reglas de preservación, calidad y mejora

- Preservar funcionalidades existentes, datos, compatibilidad y avances válidos.
- No reemplazar motores avanzados por implementaciones simplificadas.
- No crear motores duplicados ni capas de abstracción sin beneficio demostrable.
- No dejar motores valiosos desconectados cuando su integración sea viable y segura.
- No confundir interfaz, simulación, mock, prototipo o compilación con operación real.
- Corregir defectos encontrados y añadir mejoras razonables dentro del alcance intervenido.
- Revisar UX, controles, estados, espaciado, responsive, accesibilidad, velocidad, audio, memoria y errores cuando estén relacionados.
- Evitar auditorías generales repetidas; usar inspecciones dirigidas para resolver incertidumbres y validar cambios.
- Mantener pruebas existentes y añadir pruebas de integración donde aporten evidencia nueva.
- Registrar limitaciones reales, especialmente las dependientes de hardware, servicios externos o infraestructura no disponible.

## 10. Criterio de finalización por capacidad

Una capacidad integrada solo se considera terminada cuando:
1. Su implementación real está identificada.
2. Los motores participantes están conectados por contratos claros.
3. El flujo de usuario activa la capacidad sin pasos manuales innecesarios.
4. Los datos y estados se gestionan correctamente.
5. Authority aplica los permisos correspondientes.
6. Los errores y fallos parciales tienen tratamiento seguro.
7. La experiencia visual y funcional está pulida.
8. Existen pruebas apropiadas, incluyendo integración del flujo completo.
9. El rendimiento y la compatibilidad están verificados en los entornos declarados.
10. La documentación y el checkpoint reflejan con honestidad lo implementado y lo pendiente.

## 11. Orden de ejecución

El trabajo se organiza por capacidades y dependencias, no como una secuencia rígida que obligue a terminar cada aplicación aislada:

**Inicio:** establecer la línea base válida en GitHub y proteger los avances existentes; mantener PR #113 y el trabajo de Authority sin asumir que debe fusionarse.

**Primera capacidad integrada:** experiencia musical y audio inteligente, por ser una oportunidad concreta para demostrar la coordinación de múltiples motores especializados.

**En paralelo cuando no haya conflicto:** completar garantías de Authority y mejorar HBG Core/Mediador necesarias para soportar integraciones seguras.

**Después:** extender la coordinación a INSTINTO, memoria, voz, automatización y demás capacidades; consolidar persistencia, recuperación, Registry y experiencia transversal.

**Cierre:** pruebas end-to-end del ecosistema, controles de seguridad, estabilidad, rendimiento, compatibilidad, publicación y mantenimiento.

El orden puede ajustarse con evidencia técnica, sin perder la meta global ni abandonar frentes críticos.

## 12. Restricción financiera

No activar servicios de pago, suscripciones, APIs de pago, infraestructura de pago, compras ni compromisos económicos sin autorización expresa del OWNER y justificación financiera. Priorizar recursos gratuitos, existentes, locales y open-source.

## 13. Decisiones de producto que permanecen vigentes

- Todas las aplicaciones HBG ofrecerán una prueba gratuita inicial de entre 3 y 5 días, según la aplicación.
- QR Restaurant permanece como proyecto posterior; no debe desviar la finalización e integración del núcleo UNIVERSO HBG.
- TERMINADOR IA permanece como infraestructura privada del OWNER.
- Las decisiones irreversibles, de producto, producción, privacidad, gastos y permisos críticos corresponden al OWNER.

## 14. Método de trabajo para cada intervención

Antes de modificar:
- Identificar objetivo, capacidad y rama autorizada en GitHub.
- Revisar el estado actual del componente y las conexiones estrictamente necesarias.
- Identificar código reutilizable, riesgos, dependencias y pruebas existentes.
- Formular un plan breve de cambios y criterios de aceptación.

Durante:
- Preservar avances y trabajar en cambios acotados.
- Implementar integración real, no solo documentación o UI.
- Mejorar el componente en el mismo ciclo cuando las mejoras estén relacionadas.
- Añadir pruebas proporcionadas al riesgo y al comportamiento.

Después:
- Ejecutar verificaciones pertinentes y pruebas de regresión.
- Informar archivos, commits, PR, resultados y limitaciones.
- Actualizar el checkpoint cuando cambie el estado real.
- No fusionar ni desplegar sin autorización cuando corresponda.

No pedir al OWNER confirmación para decisiones técnicas ordinarias, reversibles y dentro del alcance aprobado. Escalar únicamente decisiones soberanas, irreversibles, financieras, de seguridad crítica, privacidad o producto.

## 15. Estado inicial y cautelas

Este checkpoint establece una dirección y metodología; no certifica que todos los motores estén descubiertos, integrados o terminados.

El PR #113 de Authority se conserva como trabajo separado y debe verificarse por su estado real antes de cualquier decisión. No fusionar ni desplegar por efecto de este checkpoint.

Las referencias a motores y capacidades en este documento son objetivos de investigación e integración basados en el contexto técnico existente; cada implementación debe comprobarse en el código y rama autorizados antes de afirmar su estado.

---

## Declaración oficial

**UNIVERSO HBG se desarrollará como un ecosistema de motores inteligentes integrados. El trabajo futuro deberá aprovechar al máximo las capacidades existentes, conectarlas de forma segura y convertirlas en experiencias completas y verificables.**

**GitHub es la única fuente de continuidad del código. Replit queda completamente fuera del proyecto.**

Este checkpoint reemplaza el enfoque de trabajo por módulos aislados como metodología principal, sin invalidar los checkpoints técnicos, decisiones de producto, controles de seguridad ni avances anteriores que sigan vigentes.
