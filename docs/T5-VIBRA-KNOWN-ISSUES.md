# T5 — VIBRA PRO: bugs conocidos reportados por OWNER

Fecha de registro: 2026-12-29.
Origen: pruebas manuales del OWNER en entorno de trabajo.
Estado: documentados solamente; este registro NO implementa ni corrige los comportamientos.

## V1 — Reproducción detenida
El reproductor no reproduce ni continúa canciones; se detiene y no mantiene la reproducción continua.

## V2 — Modo Fiesta inoperante
Modo Fiesta no funciona.

## V3 — Auto DJ inoperante
Auto DJ no funciona.

## V4 — Búsqueda, etiquetas y accesibilidad
La búsqueda es difícil de usar; botones mal etiquetados y desordenados; faltan mejoras de accesibilidad.

## V5 — Identidad y sistema visual obsoletos
El avatar de gatito gris debe reemplazarse por el lobo «Lobo Nocturno». El diseño actual tipo terminal/consola vacía —incluyendo DECK A/B «Sin pista activa», «PENDIENTE» y «0 PISTAS LOCALES»— debe migrar al sistema visual cósmico aprobado.

## Restricción de alcance en esta fase
Este archivo es una captura de issues reportados. No modifica código de VIBRA, DJ VIBRA ni UI. La implementación y pruebas quedan para la tarea T5 dedicada.


## Estado de implementación T5 (29-12-2026)

Los siguientes cambios se están implementando en la rama hbg/t5-vibra-dj-vibra-functional; no se consideran cerrados hasta CI verde y Preview verificado:
- V1/V3: camino de reproducción para streams Audius/Jamendo integrado a AudioElement/DJ engine; prueba de catálogo y CI pendientes, verificación real del navegador pendiente.
- V2: controles Fiesta existentes se preservan; revisión de UI y estado operativo continúa.
- V4: navegación primaria a cinco espacios, pantallas de fuente y controles con aria-labels; CI pendiente.
- V5: núcleo de energía cósmico para player y pantallas Karaoke/Detalles; CI/Preview pendiente.
- Jamendo requiere client_id de lectura del propietario; no se crea cuenta. SoundCloud se mantiene como enlace externo porque su API oficial requiere aprobación. Spotify/YouTube Music solo deep links oficiales.
- Karaoke: LRC sincronizado; TXT usa sincronización estimada; SRT se convierte localmente. Pitch/tempo básico está acoplado al control nativo; grabación local de interpretación, separación vocal y sincronía word-level aún no implementadas.
