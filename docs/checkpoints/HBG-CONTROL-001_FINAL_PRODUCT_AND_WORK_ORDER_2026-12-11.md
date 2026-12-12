# HBG-CONTROL-001 — Checkpoint oficial de producto y orden de implementación
**Fecha:** 2026-12-11  
**Repositorio:** `humbertogomez310-beep/Hbg-Universe`  
**Rama de referencia:** `integration/universe-hbg-mainline-2026-12-10`  
**HEAD verificado antes de este checkpoint:** `6dcfa2fc0376a7f53bc2431e00ca669722838cab`

## 1. Propósito y autoridad del documento

Este documento fija el resultado visual y funcional que debe alcanzar Universo HBG. Es una orden de trabajo y un criterio de aceptación, no una autorización para reconstruir el producto, borrar componentes existentes, alterar permisos soberanos, fusionar PRs automáticamente ni desplegar a producción.

Las dos referencias visuales aprobadas por el OWNER son las imágenes originales compartidas en la conversación:
1. Escritorio principal de UNIVERSO HBG (versión aprobada con identidad HBG, firma manuscrita simbólica HBG y sin TERMINADOR IA en el escritorio público).
2. VIBRA PRO (composición original de sus pantallas móviles).

No sustituirlas por imágenes genéricas, reinterpretaciones ni rediseños. La implementación debe conservar la composición, jerarquía, paleta, distribución, iconografía, tarjetas y navegación de esas referencias. Las referencias originales permanecen en la conversación; este commit registra sus especificaciones. No afirmar que los binarios de imagen están almacenados en Git si no se han añadido realmente.

## 2. Resultado final: escritorio principal UNIVERSO HBG

### Identidad visual
- La marca visible es **HBG / UNIVERSO HBG**; eliminar la marca HRT del escritorio.
- Mantener la estética espacial oscura con acentos violeta, púrpura y azul, iluminación neón y composición de paneles de la referencia aprobada.
- Mantener el banner de bienvenida y la frase «Explora. Conecta. Crea. Evoluciona.».
- La firma del banner debe ser únicamente un trazo manuscrito estilizado que sugiera las iniciales **H → B → G**, en ese orden. No escribir el nombre completo, no mostrar «Humberto», «Baizabal» ni «Gómez», y no hacer que la firma sea legible como nombre. Debe parecer una firma personal abstracta, como en la referencia.
- El perfil de ejemplo/usuario puede mostrar «Lobo Nocturno» y su información de nivel/XP, conectados a datos reales cuando corresponda.

### Navegación lateral
Conservar estas entradas:
- Inicio
- INSTINTO
- VIBRA
- UNIVERSO MUSICAL
- HBG CORE
- Perfil HBG
- ADN Digital
- Logros
- Laboratorio HBG
- Comunidad
- Novedades
- Twitter
- TikTok

No mostrar TERMINADOR IA en la navegación pública ni como tarjeta del escritorio. TERMINADOR IA es una capacidad reservada al OWNER para dirigir y operar el Universo mediante los controles y permisos de HBG AUTHORITY. No exponer controles privilegiados a usuarios ordinarios.

### Área principal y paneles
- Tarjetas principales: INSTINTO, VIBRA, UNIVERSO MUSICAL y HBG CORE.
- Quitar la tarjeta TERMINADOR IA.
- UNIVERSO MUSICAL debe seguir la trayectoria funcional de INSTINTO como módulo/experiencia propia de creación, catálogo y lanzamientos musicales, sin duplicar capacidades o infraestructura innecesariamente.
- HBG CORE debe presentarse con identidad HBG (no HRT) como guía/inteligencia central.
- Conservar paneles: ADN DIGITAL, LOGROS RECIENTES, NOVEDADES y ESTADÍSTICAS.
- Conservar el acceso inferior de conversación/voz con HBG CORE.
- Cada tarjeta, botón, contador, logro, novedad y enlace debe operar y mostrar datos reales del servicio correspondiente; no dejar elementos decorativos o métricas ficticias en producción.
- Perfil HBG, ADN Digital, logros, laboratorio, comunidad, novedades y redes sociales deben navegar a sus experiencias funcionales reales.

## 3. Resultado final: VIBRA PRO

La referencia original de VIBRA PRO es el diseño que debe conservarse. No rediseñar ni reorganizar las pantallas. Mantener su lenguaje visual, tarjetas, navegación inferior, reproductor persistente y estructura móvil.

### Pantallas y responsabilidades
1. **Player:** reproductor normal e independiente de Auto DJ. Reproduce la canción elegida por el usuario con controles normales, cola y avance secuencial.
2. **Biblioteca:** todas las canciones, favoritos, álbumes, artistas, playlists y recientes. Debe usar la biblioteca musical compartida.
3. **Subir música:** conservar la función de importación/subida y exploración de música local ya existente; no duplicarla.
4. **Equalizer PRO:** ecualizador de **10 bandas**, con interfaz semejante a la referencia. Conservar el contrato compartido de bandas, frecuencias, filtros, normalización y preferencias.
5. **Party Mode:** mantener esta pantalla como experiencia de DJ y ubicación de **Auto DJ**. No crear una pantalla Auto DJ separada ni moverlo al reproductor normal.
6. **Focus:** música y sesiones de concentración, conservando la experiencia actual de Focus.
7. **Relax Mode:** conservarlo como experiencia de relajación y música para dormir/descansar. No eliminarlo.
8. **Perfil (HBG User):** historial, favoritos, preferencias y configuración.
9. **Universo HBG:** conexión funcional con HBG CORE y el ecosistema.

La instrucción de retirar Relax Mode queda descartada por la aclaración posterior del OWNER: Relax Mode se conserva. Auto DJ vive dentro de Party Mode.

### Separación obligatoria: reproductor normal y Auto DJ
- El reproductor normal y Auto DJ son dos experiencias y motores de reproducción diferenciados.
- Comparten la biblioteca y metadatos musicales, pero no deben compartir estado de reproducción de forma que se produzcan dobles reproducciones o interferencias.
- Al iniciar reproducción normal, pausar/ceder el motor DJ; al iniciar DJ, pausar/ceder el reproductor normal. Debe existir handoff explícito y probado.
- Mantener un reproductor normal, una cola normal y sus controles sin contaminar su estado con selección automática, dirección musical o sesión Party Mode.
- Party Mode/Auto DJ administra su sesión, selección, cola/decks y transiciones de forma aislada.

### Comportamiento requerido de Auto DJ y Mood Engines
Auto DJ es el director musical inteligente dentro de Party Mode. Los Mood Engines son señales/clasificadores/perfiles que alimentan su selección; no son reproductores ni bibliotecas aisladas.

Debe:
- Interpretar peticiones del usuario como «pon música alegre», «pon música triste», «algo tranquilo», «sube la energía» o cambios equivalentes.
- Seleccionar desde la biblioteca disponible conforme al estado/intención musical solicitado, con fallback transparente cuando no haya suficientes coincidencias.
- Tratar el estado de ánimo como una dirección dinámica de la sesión, no como un filtro rígido que queda bloqueado para siempre.
- Poder evolucionar gradualmente la energía/ambiente y mezclar perfiles Mood Engine para acompañar o cambiar el estado de ánimo, sin imponer una transición abrupta ni asumir estados emocionales reales de la persona.
- Mantener historial persistente de reproducción y evitar repeticiones inmediatas, tanto dentro de la sesión como entre cambios de ambiente y sesiones recientes.
- No volver a empezar una lista corta al agotarse las coincidencias. Si solo existen dos o tres canciones de un perfil, ampliar de forma controlada a perfiles vecinos/compatibles, explicar o indicar el fallback cuando corresponda y evitar bloquear la reproducción.
- No dejar una canción repetida como salida inmediata mientras existan alternativas razonables.
- Mantener una cola coordinada, continuidad, transiciones y recuperación ante errores; nunca iniciar dos motores simultáneamente.
- No confundir BPM u otras mediciones acústicas con emociones humanas: separar datos medidos, estimaciones y preferencias/peticiones explícitas del usuario.

La mejora aprobada para VIBRA es añadir/completar este Auto DJ dentro de Party Mode y su coordinación con Mood Engines. No convertirlo en un rediseño general de VIBRA ni retirar las funciones existentes.

## 4. Orden de implementación

La secuencia de trabajo es obligatoria:

1. **HBG-05 — completar integración E2E:** Mediador, HBG CORE, LINGUA, Authority y módulos; distinguir integraciones reales de mocks; probar autorización, denegaciones, errores, desconexiones, timeouts y persistencia.
2. **UNIVERSO HBG — fidelidad visual y funcional:** llevar el escritorio existente a la referencia aprobada, sin reconstruir la app ni perder funciones.
3. **Conectividad del escritorio:** comprobar navegación, permisos, datos y acciones reales de cada módulo y panel.
4. **VIBRA PRO — conservar pantallas:** verificar Player, Biblioteca, Subir música, Equalizer PRO 10 bandas, Party Mode, Focus, Relax Mode, Perfil y Universo HBG.
5. **Auto DJ/Mood Engines:** integrar y validar el comportamiento descrito dentro de Party Mode, preservando reproductor normal y biblioteca.
6. **INSTINTO, TERMINADOR y servicios transversales:** integrar capacidades reales bajo Authority y sus permisos; TERMINADOR sigue reservado al OWNER.
7. **Web/PWA/Android:** adaptar la misma identidad y funcionamiento a cada plataforma.
8. **Regresión global y preparación de producción:** solo con evidencia verificable. Publicar/desplegar requiere autorización expresa separada del OWNER.

## 5. Criterios de aceptación

Una pantalla no se considera terminada por parecerse a la imagen. Debe cumplir ambos grupos:

**Visual**
- Composición y jerarquía reconocibles respecto a la referencia original.
- Identidad HBG coherente, sin restos de HRT.
- Firma abstracta H-B-G, sin nombre legible.
- TERMINADOR IA ausente del escritorio público.
- VIBRA conserva la estructura original; Auto DJ está dentro de Party Mode.

**Funcional**
- Navegación, controles, datos y acciones conectados a implementaciones reales.
- Estados de carga, error, vacío, permisos y conectividad claros.
- Persistencia y recuperación donde corresponda.
- Pruebas automatizadas y E2E sobre el commit exacto.
- Sin regresiones de seguridad, audio, accesibilidad ni compatibilidad móvil.
- No certificar pruebas físicas de audio o producción basándose únicamente en mocks/builds.

## 6. Gobierno, seguridad y costes

- OWNER conserva la autoridad soberana.
- HBG AUTHORITY decide identidad, roles, permisos y sesiones; ninguna IA o módulo puede autoelevarse.
- TERMINADOR IA no se expone a usuarios normales ni puede saltarse Authority.
- No modificar código sensible sin sesión de desarrollo autorizada y guards/auditoría aplicables.
- No borrar, reiniciar, recrear ni duplicar componentes existentes; inspeccionar antes de modificar.
- No activar servicios, APIs, infraestructura, suscripciones o dependencias de pago sin aprobación expresa del OWNER y justificación financiera.
- Fusionar PR y desplegar/publicar son decisiones distintas. Este checkpoint no autoriza ninguna fusión ni despliegue.

## 7. Estado de continuidad al registrar este checkpoint

- Rama de integración verificada: `integration/universe-hbg-mainline-2026-12-10`.
- HEAD verificado antes de este documento: `6dcfa2fc0376a7f53bc2431e00ca669722838cab`.
- PR #139: integrado anteriormente; su fusión no cierra por sí sola HBG-05.
- PR #135: abierto; contrato de ecualizador de 10 bandas. No fusionar sin revisar pruebas y estado actual de la rama.
- PR #105: abierto y dirigido a `replit-agent`, no a la rama de integración. Su objetivo de separar reproductor normal y Auto DJ coincide con esta orden, pero no se debe fusionar directamente ni asumir que está validado sobre la integración actual. Primero revisar su diff, alcance, base, historial y pruebas; después preparar una integración controlada.
- HBG-05 continúa como bloque activo hasta completar E2E real.
- No se declara completada la nueva interfaz ni la migración de Auto DJ por el mero hecho de aprobar este documento.

## 8. Regla permanente de trabajo

Trabajar sobre el estado real del repositorio siguiendo:

**INSPECCIONAR → IMPLEMENTAR → PROBAR → CORREGIR → REGRESIÓN → CERRAR → AVANZAR**

No repetir trabajos ya validados. No inventar métricas, pruebas, integraciones ni despliegues. Si una mejora visual, arquitectónica o funcional segura cabe en el mismo ciclo, incorporarla sin ampliar el alcance ni generar costes. El objetivo final es que Universo HBG y VIBRA PRO se vean y funcionen como las referencias aprobadas, con capacidades reales y una arquitectura integrada.
