# Plan de cierre — VIBRA, INSTINTO y TERMINADOR
Fecha: 2026-12-04
Base de integración: deploy/pwa-render
Rama de trabajo: stabilize/vibra-instinto-terminador-2026-12-04

## Alcance congelado
Hasta cerrar y estabilizar estos tres módulos no se incorporan nuevas aplicaciones ni módulos al alcance de trabajo. Producción permanece intacta durante la consolidación.

## Orden de riesgos y soluciones

### P0 — Integración de ramas y preservación de trabajo
Problema: los PR existentes parten de bases divergentes y algunos agrupan cambios solapados.
Solución: consolidar selectivamente sobre una rama creada desde deploy/pwa-render. No fusionar ramas completas ni retargetear PR antiguos sin revisar su diff. Recuperar cambios por módulo, eliminar duplicaciones y mantener trazabilidad de cada commit.
Aceptación: un único historial de integración, sin regresiones, con CI y pruebas del módulo aprobadas.

### P0 — TERMINADOR: ejecución con privilegios excesivos o resultado incierto
Problema: lectura/escritura protegida existe; ejecución general sigue bloqueada y no debe habilitarse como shell arbitrario.
Solución: niveles separados de lectura, planificación, modificación y ejecución. Ejecución mediante allowlist de operaciones/argumentos, sandbox, directorios permitidos, entorno mínimo, sin red por defecto, límites de tiempo/memoria/salida, cancelación, autorización OWNER por operación y auditoría. Operaciones no idempotentes no se reintentan automáticamente.
Aceptación: pruebas negativas de traversal, symlinks, escalamiento, inyección de argumentos, timeout, cancelación y recuperación; ninguna ejecución fuera de allowlist.

### P1 — INSTINTO: pérdida o corrupción de datos
Problema: proyectos, notas, letras y aprendizaje dependen de persistencia local que debe sobrevivir a cierres, migraciones y fallos.
Solución: IndexedDB como fuente local, esquema versionado, migraciones secuenciales, transacciones atómicas, IDs estables, registro de borrados, exportación/importación validada y recuperación sin sobrescribir datos recientes.
Aceptación: crear/editar/cerrar/reabrir/actualizar/restaurar sin pérdida ni duplicados; pruebas de migración interrumpida y base corrupta.

### P1 — VIBRA: carreras entre Player, Auto DJ, voz y ciclo de vida de audio
Problema: cambios de pista, pausa manual, voz, ducking e interrupciones pueden producir reproducción duplicada o reanudaciones indebidas.
Solución: coordinador único de estados sobre motores independientes; IDs de generación para descartar eventos obsoletos; handoff transaccional; pausa manual prevalece; ducking reversible con referencias; ciclo de vida del micrófono cerrado correctamente.
Aceptación: secuencias repetidas de play/pause/stop/voice/handoff sin doble reproducción, reanudación indebida ni recursos retenidos.

### P1 — Permisos PRO inconsistentes
Problema: los módulos podrían interpretar derechos de manera distinta o aceptar concesiones vencidas.
Solución: contrato único de capacidades, concesión/expiración/revocación central, verificación en cada acción sensible y concesiones offline firmadas con vencimiento verificable. Sin activar servicios de pago.
Aceptación: pruebas de OWNER/USER, vencimiento, revocación, offline, reloj alterado y manipulación de almacenamiento.

### P2 — Validación insuficiente en dispositivos reales
Problema: CI verde no garantiza audio, micrófono, segundo plano ni almacenamiento real en Android.
Solución: matriz física PWA/APK: bloqueo de pantalla, cambio de app, llamadas/interrupciones, Bluetooth, auriculares, memoria baja, offline y batería.
Aceptación: resultados reproducibles documentados por dispositivo y versión.

### P2 — Contratos y aislamiento entre módulos
Problema: eventos, permisos o datos compartidos sin contratos estables pueden acoplar los tres módulos.
Solución: contratos versionados; datos y almacenamiento propios por módulo; autoridad compartida solo para identidad/permisos; validación de payloads y aislamiento de errores.
Aceptación: fallo de un módulo no corrompe datos ni detiene los otros dos.

### P2 — Actualizaciones incompatibles
Problema: una actualización puede dejar datos o estados antiguos en formato incompatible.
Solución: versionado, migraciones verificables, validación antes de activar, respaldo recuperable y rollback de código sin borrar datos.
Aceptación: actualizar desde la versión pública y desde la candidata sin pérdida.

## Decisiones de integración verificadas

- PR #82 de INSTINTO se recupera selectivamente porque su base coincide exactamente con producción y su diff está limitado a la lectura segura del perfil de aprendizaje y su prueba de regresión.
- PR #99 y PR #105 de VIBRA no se integran en bloque: parten de `replit-agent`, una base divergente. Además, el `vibra.tsx` de PR #105 es una implementación alternativa más corta que la versión de `deploy/pwa-render`; sustituirlo eliminaría capacidades ya presentes en la versión de producción, como el coordinador de audio, recuperación de sesión, escaneo local y ciclo de vida Android. La rama actual ya contiene motor de mezcla de dos decks. Se conservará la implementación de producción y solo se extraerán correcciones puntuales si una comparación demuestra que faltan y no degradan esas capacidades.
- TERMINADOR conserva bloqueadas las operaciones de desarrollo y los cambios de estado de aplicaciones sin autorización individual server-side. No se habilita shell arbitrario. Se añade una prueba contra manipulación del estado de tareas enviado por el cliente.

## Secuencia de consolidación
1. Crear inventario de cambios por PR y módulo; identificar solapamientos.
2. Recuperar INSTINTO y sus protecciones.
3. Recuperar los controles compartidos imprescindibles para TERMINADOR.
4. Cerrar TERMINADOR con ejecución segura y pruebas negativas.
5. Consolidar VIBRA Player/DJ/voz y sus pruebas.
6. Ejecutar matriz offline y dispositivos.
7. Ejecutar CI, typecheck, build PWA y APK.
8. Publicar solo después de aceptación; producción no se modifica antes.

## Reglas de cierre
- No ampliar el alcance con nuevas funciones.
- No fusionar PR divergentes en bloque.
- No habilitar shell arbitrario.
- No sacrificar datos para hacer rollback.
- No declarar terminado un módulo por CI únicamente.
- No incurrir en costes o servicios de pago sin autorización expresa del OWNER.
- Cada commit debe resolver una unidad coherente y tener pruebas asociadas.

## Criterio global de finalización
Los tres módulos funcionan de forma independiente, conservan sus datos, respetan permisos, sobreviven a interrupciones y actualizaciones, superan CI y pruebas físicas aplicables, y pueden publicarse sin alterar la estabilidad de producción.
