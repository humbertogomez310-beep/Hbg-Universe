# Universo HBG — Matriz de pruebas físicas
Fecha prevista: 2026-12-14
Dispositivo principal: Samsung Galaxy A05s
Estado inicial: PENDIENTE DE EJECUCIÓN

> Este documento es una hoja de ejecución. Ningún resultado se considera PASS hasta probarlo físicamente y registrar evidencia.

## Datos de la sesión

- Fecha/hora:
- Modelo exacto:
- Versión Android:
- Versión instalada:
- SHA de integración:
- APK / artifact:
- Build ID PWA:
- Red inicial (Wi-Fi/datos/sin conexión):
- Espacio libre:
- Observaciones:

## Reglas de aceptación

- Registrar cada prueba como PASS, FAIL o BLOCKED.
- Un test automatizado no sustituye una prueba física.
- No habilitar reconocimiento remoto ni enviar audio a la nube como fallback.
- No permitir que un usuario normal abra TERMINADOR IA ni ejecute operaciones de desarrollo.
- No permitir escritura/eliminación sin sesión OWNER, sesión de desarrollo vigente y concesión exacta.
- No declarar la RC lista si hay pérdida de datos, permisos indebidos, fallos de arranque o errores críticos de audio/voz.

## 1. Instalación Android y ciclo de vida

| ID | Prueba | Resultado | Evidencia / notas |
|---|---|---|---|
| AND-01 | Instalar APK candidato sin errores | PENDIENTE | |
| AND-02 | Abrir desde icono HBG y cargar escritorio | PENDIENTE | |
| AND-03 | Cerrar y volver a abrir; conservar estado esperado | PENDIENTE | |
| AND-04 | Android Back vuelve de módulo a escritorio, no cierra la app | PENDIENTE | |
| AND-05 | Teclado abre/cierra sin ocultar el composer | PENDIENTE | |
| AND-06 | Teclas físicas de volumen controlan STREAM_MUSIC | PENDIENTE | |
| AND-07 | Permisos de micrófono/notificaciones se solicitan solo cuando corresponda | PENDIENTE | |

## 2. VIBRA PRO — ecualizador de diez bandas

Bandas contractuales: 60 Hz, 170 Hz, 310 Hz, 600 Hz, 1 kHz, 3 kHz, 6 kHz, 12 kHz, 14 kHz y 16 kHz.

| ID | Prueba | Resultado | Evidencia / notas |
|---|---|---|---|
| EQ-01 | Confirmar las diez frecuencias y su orden | PENDIENTE | |
| EQ-02 | Valor 50 representa 0 dB | PENDIENTE | |
| EQ-03 | Valor 0 representa -12 dB | PENDIENTE | |
| EQ-04 | Valor 100 representa +12 dB | PENDIENTE | |
| EQ-05 | Probar cada banda por separado con audio de referencia | PENDIENTE | |
| EQ-06 | Confirmar que no hay clipping, chasquidos ni distorsión anormal | PENDIENTE | |
| EQ-07 | Guardar ajustes, cerrar/reabrir y confirmar persistencia | PENDIENTE | |
| EQ-08 | RESET restaura todas las bandas a 50 | PENDIENTE | |

Registrar fuente de audio, volumen del dispositivo, audífonos/altavoz y cualquier anomalía audible.

## 3. VIBRA PRO — reproducción y Auto DJ

| ID | Prueba | Resultado | Evidencia / notas |
|---|---|---|---|
| DJ-01 | Reproducción normal: play, pausa, reanudar y seek | PENDIENTE | |
| DJ-02 | Auto DJ opera en su motor/deck independiente | PENDIENTE | |
| DJ-03 | Handoff normal → DJ conserva posición/estado esperado | PENDIENTE | |
| DJ-04 | Handoff DJ → normal conserva posición/estado esperado | PENDIENTE | |
| DJ-05 | Ducking/atenuación de ambos motores funciona sin saltos | PENDIENTE | |
| DJ-06 | Cambiar de módulo y regresar no deja dos motores reproduciendo accidentalmente | PENDIENTE | |

## 4. Voz y comandos locales

Antes de comenzar, confirmar permiso de micrófono y disponibilidad/descarga del modelo español local. Para verificar ausencia de fallback remoto, realizar una pasada con el dispositivo sin conexión.

| ID | Prueba | Resultado | Evidencia / notas |
|---|---|---|---|
| VOZ-01 | Android informa disponibilidad real del reconocedor on-device | PENDIENTE | |
| VOZ-02 | Idioma/modelo español queda instalado o Android solicita descarga | PENDIENTE | |
| VOZ-03 | Reconoce frase de activación HBG en español | PENDIENTE | |
| VOZ-04 | Reconoce navegación a INSTINTO y VIBRA | PENDIENTE | |
| VOZ-05 | Reconoce play, pausa y volumen | PENDIENTE | |
| VOZ-06 | Wake phrase + comando en una sola frase no pierde el comando | PENDIENTE | |
| VOZ-07 | Wake parcial sin resultado final no arma un comando ejecutable | PENDIENTE | |
| VOZ-08 | Tono de confirmación breve y señal visual, sin TTS intrusivo | PENDIENTE | |
| VOZ-09 | Watchdog recupera una interrupción transitoria | PENDIENTE | |
| VOZ-10 | Tras errores consecutivos, servicio se detiene de forma acotada y segura | PENDIENTE | |
| VOZ-11 | En modo avión no hay fallback remoto ni envío de audio | PENDIENTE | |

## 5. HBG Core, navegación e INSTINTO

| ID | Prueba | Resultado | Evidencia / notas |
|---|---|---|---|
| CORE-01 | Escritorio y navegación entre módulos cargan sin pantalla en blanco | PENDIENTE | |
| CORE-02 | Contexto compartido HBG Core llega al módulo esperado | PENDIENTE | |
| CORE-03 | Preguntar qué es INSTINTO no activa el compositor | PENDIENTE | |
| INS-01 | Crear, editar y eliminar una nota | PENDIENTE | |
| INS-02 | Crear y editar letra/proyecto | PENDIENTE | |
| INS-03 | Cerrar y reabrir; datos persisten | PENDIENTE | |
| INS-04 | Exportar backup completo | PENDIENTE | |
| INS-05 | Restaurar backup en entorno de prueba y verificar notas/letras/proyectos/papelera/borrador | PENDIENTE | |
| INS-06 | Backup superior a 10 MB se rechaza antes de descargar/importar | PENDIENTE | |
| INS-07 | Operación offline conserva datos locales | PENDIENTE | |

## 6. TERMINADOR IA y HBG Authority

| ID | Prueba | Resultado | Evidencia / notas |
|---|---|---|---|
| AUTH-01 | Usuario normal no ve ni abre TERMINADOR | PENDIENTE | |
| AUTH-02 | Estado de sesión OWNER sin confirmar mantiene TERMINADOR oculto | PENDIENTE | |
| AUTH-03 | OWNER autenticado puede abrir TERMINADOR | PENDIENTE | |
| AUTH-04 | Acción sensible sin sesión de desarrollo es denegada | PENDIENTE | |
| AUTH-05 | Escritura con concesión de ruta exacta autorizada funciona | PENDIENTE | |
| AUTH-06 | Revocar concesión bloquea escritura/eliminación posterior | PENDIENTE | |
| AUTH-07 | Ruta distinta a la concedida es denegada | PENDIENTE | |
| AUTH-08 | Fallo de auditoría bloquea operación sensible | PENDIENTE | |
| AUTH-09 | Ejecución arbitraria de comandos permanece deshabilitada | PENDIENTE | |

## 7. PWA, instalación y offline

| ID | Prueba | Resultado | Evidencia / notas |
|---|---|---|---|
| PWA-01 | Instalar PWA desde navegador compatible | PENDIENTE | |
| PWA-02 | Icono y nombre correctos en launcher | PENDIENTE | |
| PWA-03 | Abrir escritorio online | PENDIENTE | |
| PWA-04 | Abrir módulos ya precargados sin conexión | PENDIENTE | |
| PWA-05 | API/auth/version no se sirven desde caché | PENDIENTE | |
| PWA-06 | Actualización de build detectada y aplicada sin bucle | PENDIENTE | |
| PWA-07 | Borrar caché antigua no elimina cachés ajenas | PENDIENTE | |

## 8. Regresión final y decisión RC

| ID | Prueba | Resultado | Evidencia / notas |
|---|---|---|---|
| REG-01 | Repetir arranque tras reinicio del dispositivo | PENDIENTE | |
| REG-02 | Navegar por todos los módulos activos | PENDIENTE | |
| REG-03 | Sin errores críticos en logs Android/WebView | PENDIENTE | |
| REG-04 | Sin pérdida de datos tras cierre forzado/reapertura | PENDIENTE | |
| REG-05 | Repetir pruebas fallidas después de corregir | PENDIENTE | |
| RC-01 | CI del SHA final SUCCESS | PENDIENTE | |
| RC-02 | Android APK del mismo SHA SUCCESS | PENDIENTE | |
| RC-03 | Checklist crítico sin FAIL/BLOCKED | PENDIENTE | |
| RC-04 | Identificar SHA, APK, checksum y build ID de la RC | PENDIENTE | |

## Registro de defectos

| ID | Prueba | Severidad | Pasos para reproducir | Resultado esperado | Resultado real | Estado |
|---|---|---|---|---|---|---|
| BUG-001 | | | | | | ABIERTO |

## Criterio de salida

La versión candidata solo se prepara cuando:
1. Todos los casos críticos de AUTH, voz local, reproducción y persistencia son PASS.
2. Los defectos críticos/altos están corregidos y reprobados.
3. CI y Android pasan sobre el mismo SHA de integración.
4. Se genera el artefacto candidato y se registra su checksum.

La generación de RC no equivale a autorización para publicar producción.
