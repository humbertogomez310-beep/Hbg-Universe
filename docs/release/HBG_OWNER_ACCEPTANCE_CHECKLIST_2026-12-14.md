# HBG — Matriz de aceptación integral del OWNER
**Fecha de ejecución:** 14 de diciembre de 2026  
**Fecha de cierre:** 15 de diciembre de 2026  
**Control:** HBG-CONTROL-001  
**Regla:** el OWNER marca ✓ si pasa o ✗ si falla. Todo ✗ genera incidencia y corrección; no se oculta ni se marca como aprobado sin repetir.

## Cómo registrar cada prueba
Para cada ID, el OWNER solo necesita indicar: `✓` o `✗`, y si falla, qué hizo y qué ocurrió. El equipo técnico registra evidencia, SHA, logs y corrección. No se pide al OWNER revisar código ni interpretar diagnósticos técnicos.

| ID | Área | Prueba del OWNER | Resultado esperado | Estado |
|---|---|---|---|---|
| UNI-01 | Inicio | Abrir la aplicación e iniciar sesión | Carga estable, identidad correcta y escritorio HBG | ☐ |
| UNI-02 | Inicio | Revisar marca, firma manuscrita abstracta H-B-G y textos | Solo marca HBG; firma no debe deletrear ni mostrar nombre completo | ☐ |
| UNI-03 | Navegación | Recorrer menú y volver al inicio desde cada sección | Todas las rutas abren el módulo correcto y no pierden estado | ☐ |
| UNI-04 | Navegación | Revisar escritorio en móvil/tablet/escritorio | Diseño adaptable, sin cortes ni controles inaccesibles | ☐ |
| AUTH-01 | Authority | Entrar como usuario normal | Solo ve y usa capacidades autorizadas | ☐ |
| AUTH-02 | Authority | Intentar abrir herramientas/funciones exclusivas del OWNER desde usuario normal | Acceso denegado; sin ejecutar acción protegida | ☐ |
| AUTH-03 | Authority | Verificar que TERMINADOR no aparece en navegación pública | Terminador permanece reservado al OWNER | ☐ |
| AUTH-04 | Authority | Cerrar sesión y volver a entrar | Sesión y permisos se reconstruyen correctamente desde servidor | ☐ |
| INS-01 | INSTINTO | Abrir INSTINTO y completar el flujo principal | Función principal real, no pantalla decorativa | ☐ |
| INS-02 | INSTINTO | Probar entradas válidas, vacías y erróneas | Respuestas comprensibles; sin bloqueo ni datos falsos | ☐ |
| INS-03 | INSTINTO | Comprobar historial/contexto si está habilitado | Persistencia coherente y aislada por usuario | ☐ |
| VIB-01 | VIBRA Player | Reproducir, pausar, avanzar, retroceder y repetir | Reproductor normal funciona independientemente del Auto DJ | ☐ |
| VIB-02 | Biblioteca | Abrir Todas las canciones, Favoritos, Álbumes, Artistas, Playlists y Recientes | Listados correctos y acciones coherentes | ☐ |
| VIB-03 | Biblioteca | Marcar/desmarcar favorito y crear/editar playlist | Cambios persisten y se reflejan donde corresponde | ☐ |
| VIB-04 | Subir música | Importar audio compatible y cancelar importación | Importa archivo válido, rechaza inválido y no duplica accidentalmente | ☐ |
| VIB-05 | Audio | Reproducir audio importado y navegar por la app | Audio estable; manejo correcto de permisos y foco | ☐ |
| VIB-06 | EQ Pro | Ajustar las 10 bandas, activar/desactivar y cambiar preset | Diez bandas independientes; cambios audibles/efectivos cuando la plataforma lo permite | ☐ |
| VIB-07 | Party Mode | Entrar/salir de Party Mode y controlar Auto DJ | Party Mode controla Auto DJ sin duplicar el reproductor normal | ☐ |
| VIB-08 | Auto DJ | Pedir música alegre y después cambiar a música triste | Cambia el perfil sin reiniciar el historial ni atascar la cola | ☐ |
| VIB-09 | Auto DJ | Reproducir con biblioteca amplia y cambiar varias veces de Mood | Evita repeticiones inmediatas y rota candidatas | ☐ |
| VIB-10 | Auto DJ | Probar con solo 2–3 canciones que coincidan con un Mood | Aplica fallback, informa límites si corresponde y no se bloquea | ☐ |
| VIB-11 | Auto DJ | Dejar reproducción continua y cambiar intensidad/ambiente | Una sola cola/reproductor coordinado, transición estable | ☐ |
| VIB-12 | Focus | Iniciar, pausar y terminar una sesión de enfoque | Temporizador y música funcionan y mantienen estado correcto | ☐ |
| VIB-13 | Relax | Iniciar música/sonidos para dormir y terminar sesión | Controles, duración y audio responden correctamente | ☐ |
| VIB-14 | Perfil VIBRA | Abrir perfil, historial y preferencias | Datos correctos, persistentes y acciones funcionales | ☐ |
| MUS-01 | Universo Musical | Abrir módulo y recorrer contenido | Trayectoria de descubrimiento/creación coherente con el diseño acordado | ☐ |
| CORE-01 | HBG Core | Abrir HBG Core y enviar una petición normal | Mediación y respuesta funcionales con estado comprensible | ☐ |
| CORE-02 | HBG Core | Solicitar una acción de módulo permitida | Llega al módulo correcto y ejecuta solo la acción autorizada | ☐ |
| CORE-03 | HBG Core | Probar petición ambigua, inválida y servicio no disponible | Solicita aclaración o devuelve error seguro; no simula éxito | ☐ |
| CORE-04 | LINGUA | Usar entrada de texto/voz disponible | Interpreta y enruta según permisos; informa errores de micrófono/red | ☐ |
| CORE-05 | Integración | Comprobar intercambio de contexto autorizado entre módulos | Solo se comparte lo permitido; sin memoria o estado duplicado incoherente | ☐ |
| PERF-01 | Perfil HBG | Abrir perfil y editar datos permitidos | Guarda, valida y refleja cambios | ☐ |
| ADN-01 | ADN Digital | Revisar identidad, nivel y atributos | Datos coherentes con actividad real; no valores ficticios | ☐ |
| LOG-01 | Logros | Revisar logros recientes y progreso | Se actualizan por eventos reales y no se duplican | ☐ |
| LAB-01 | Laboratorio HBG | Abrir laboratorio y recorrer opciones autorizadas | Funciones visibles corresponden a permisos y capacidades reales | ☐ |
| COM-01 | Comunidad | Abrir comunidad y probar acciones disponibles | Acceso, lectura y acciones funcionan según permisos | ☐ |
| NOV-01 | Novedades | Abrir novedades y entrar en un elemento | Contenido y navegación correctos | ☐ |
| PWA-01 | PWA | Instalar desde navegador compatible | Instalación, icono, nombre y apertura correctos | ☐ |
| PWA-02 | PWA | Recargar, navegar y recuperar conexión | Estados offline/online y service worker no rompen la app | ☐ |
| AND-01 | Android | Instalar APK candidata y abrir | Instalación y arranque sin error | ☐ |
| AND-02 | Android | Probar navegación, permisos, audio y volver desde segundo plano | Sin cierres, doble audio ni pérdida crítica de estado | ☐ |
| DATA-01 | Persistencia | Cerrar/reabrir sesión y reiniciar app | Datos y preferencias importantes persisten | ☐ |
| DATA-02 | Recuperación | Simular desconexión y reconexión | Recuperación comprensible sin duplicar operaciones | ☐ |

## Registro de fallos
Por cada ✗ crear una incidencia con:
- ID de prueba y módulo.
- Pasos exactos para reproducir.
- Resultado esperado y resultado observado.
- Plataforma/dispositivo y versión.
- Evidencia (captura, vídeo o log sin secretos).
- Severidad P0/P1/P2.
- Responsable, commit de corrección y prueba de repetición.

## Severidad y decisión
- **P0:** seguridad, escalada de permisos, pérdida/corrupción de datos, acceso no autorizado, publicación insegura. Bloquea release.
- **P1:** flujo principal roto, módulo esencial no funciona, reproducción/instalación falla, integración crítica ausente. Bloquea release.
- **P2:** defecto menor visual/usabilidad con workaround. Se corrige si no compromete el cierre; si queda abierto, se documenta expresamente y el OWNER decide aceptación.

## Cierre del 14 de diciembre
- Total pruebas ejecutadas: _____
- Aprobadas ✓: _____
- Fallidas ✗: _____
- P0 abiertas: _____
- P1 abiertas: _____
- P2 abiertas: _____
- SHA exacto probado: _____
- Decisión del OWNER: continuar correcciones / candidato aceptado / no-go

## Criterio del 15 de diciembre
La versión solo se declara lista para publicación masiva si no quedan P0 ni P1, se han repetido las pruebas afectadas sobre el candidato final, CI y builds están verdes en el SHA exacto, y el OWNER aprueba el go/no-go. La publicación real requiere autorización expresa independiente.
