# VIBRA y DJ VIBRA: estado técnico

## Arquitectura vigente

- **Reproductor normal:** módulo independiente con un único `HTMLAudioElement`, su propia cola, controles y avance secuencial. Reproduce los archivos originales sin crossfade, sincronización BPM, EQ ni efectos de DJ.
- **Auto DJ / DJ VIBRA:** módulo y motor separados. `VibraDjModule` administra la sesión y `VibraDjMixEngine` posee dos elementos de audio independientes (Deck A y Deck B), su cadena de EQ y el bus de mezcla.
- **Biblioteca compartida:** ambos módulos consultan los mismos metadatos y blobs en IndexedDB. No comparten elementos de audio ni estado de reproducción.
- **Cambio de motor:** iniciar el reproductor normal pausa DJ; iniciar DJ pausa el reproductor normal. El traspaso es explícito para evitar doble reproducción.
- **Aislamiento:** un error de preparación o reproducción en un deck no debe bloquear el reproductor normal.

## Capacidades implementadas en código

- Reproducción local desde IndexedDB y selección de pistas de la biblioteca.
- Reproductor normal con cola, controles y avance automático independiente.
- DJ con dos decks, preparación de la siguiente pista, crossfade de potencia constante y EQ de diez bandas.
- Auto DJ con selección local guiada por la dirección musical y exclusión de pistas recientes cuando existen alternativas.
- Modo Fiesta PRO activa Auto DJ, eleva la preferencia de energía e inicia DJ VIBRA cuando hay una pista local disponible. Al desactivarlo, la reproducción DJ puede continuar en modo manual.
- Karaoke local sincronizado: permite importar letras `.LRC`, guardarlas por pista en IndexedDB y mostrar la línea activa con las siguientes líneas durante la reproducción. No consulta servicios externos ni descarga letras.
- Handoff entre reproductor normal y DJ.
- Captura de voz integrada con atenuación temporal de música en ambos motores.
- Anuncios hablados opcionales de DJ VIBRA al cambiar de pista durante Modo Fiesta, con frases locales por nivel de energía y atenuación temporal del bus DJ. Se usa la voz del sistema mediante Speech Synthesis; viene desactivado y no requiere una API ni servicio de IA de pago.
- Limpieza de Object URLs y recursos de audio al liberar o sustituir pistas.
- Sustitución transaccional del deck activo: la nueva pista se prepara en el deck libre y solo reemplaza la anterior cuando se puede decodificar; si falla, la pista activa se conserva.
- El reproductor normal intenta continuar la cola si el archivo actual emite un error de decodificación durante la reproducción.
- Auto DJ intenta preparar y pasar a la siguiente pista cuando el deck activo falla después de que la reproducción realmente comenzó; un error durante la carga inicial no provoca saltos falsos. Si el usuario pausa, detiene o selecciona otra pista, la recuperación pendiente se invalida por generación; la carga de recuperación comprueba esa generación antes de iniciar audio para no reanudar contra su intención.
- IndexedDB pasa de versión 1 a 2 creando el almacén `track_lyrics` sin eliminar los almacenes de audio ni metadatos; las operaciones de lectura/escritura esperan a que la transacción termine.
- Importación con resolución MIME para formatos de audio compatibles y sondeo de duración con timeout.

## Límites y validación pendiente

- La biblioteca musical inicial es local; no hay fuente musical online conectada.
- La dirección musical y las selecciones automáticas se basan en metadatos textuales disponibles. Si no hay coincidencias locales con la dirección solicitada, Auto DJ continúa con otras pistas de la biblioteca para no detener la sesión. No se debe prometer análisis real de BPM, género o energía si esos datos no existen.
- El Karaoke actual requiere que el usuario importe una letra sincronizada `.LRC` por pista. No incluye separación de voz, generación automática de letras ni catálogo online.
- El análisis de ambiente y la conversación generativa del DJ siguen pendientes. Los anuncios actuales son frases deterministas pronunciadas por la voz del sistema; la disponibilidad y el funcionamiento sin conexión dependen del navegador y de las voces instaladas.
- Las transiciones avanzadas con BPM real, beatmatching y pitch sync siguen pendientes; el crossfade de potencia constante sí está implementado.
- La compatibilidad de códecs, reproducción en segundo plano, interrupciones del sistema, controles de pantalla bloqueada y continuidad acústica requieren pruebas en dispositivos reales.
- Las pruebas automatizadas y CI no sustituyen una prueba física en Android.

## Validación automatizada

Desde la raíz del workspace:

```bash
pnpm --filter @workspace/universo-hbg test
pnpm --filter @workspace/universo-hbg typecheck
pnpm run build
```

## Orden de cierre

1. Optimizar archivos y rendimiento general sin borrar datos ni componentes funcionales.
2. Verificar la separación de motores y corregir cortes del reproductor normal.
3. Resolver el error de preparación de decks sin afectar el reproductor normal.
4. Ejecutar pruebas automatizadas y de regresión.
5. Probar audio real en Android y documentar códecs, Karaoke sincronizado, reproducción en segundo plano, interrupciones del sistema y comportamiento comprobado.
6. Medir CPU, memoria y batería antes/después en el dispositivo objetivo.
7. Cerrar únicamente cuando la evidencia sea suficiente; no publicar ni fusionar sin autorización del OWNER.


## Integración de acciones y derechos PRO — 2026-12-03

- Las acciones HBG Core de Auto DJ deben compartir el mismo ciclo de vida que los controles de pantalla: al activar, preparar/iniciar la reproducción y ejecutar el handoff; si el motor no inicia, devolver un error. Al desactivar, limpiar también el estado Modo Fiesta.
- La acción registrada se vuelve a enlazar cuando cambia el estado de Fiesta para evitar cierres sobre estado React obsoleto.
- **Bloqueo de lanzamiento PRO:** el registro actual de aplicaciones solo define capacidades generales de VIBRA (`audio`, `library`, `playlists`, `offline`). El esquema de usuarios/sesiones no contiene plan, suscripción ni entitlements individuales, y la ruta de registro no comprueba derechos de Modo Fiesta. Por tanto, el rótulo PRO no constituye control de acceso. No se debe vender ni liberar Fiesta como exclusivo PRO hasta integrar una comprobación autoritativa de HBG Authority/planes; no sustituirla por un flag local o un bloqueo de interfaz.
- Siguen pendientes las intervenciones habladas/conversacionales del DJ, el análisis de ambiente y las transiciones profesionales basadas en BPM/beatmatching. No se simulan como capacidades existentes.


## Anuncios hablados del DJ — 2026-12-03

- Control opcional **VOZ DJ**, desactivado por defecto.
- Durante Modo Fiesta, anuncia el título y artista de cada pista con frases breves adaptadas a la preferencia de energía.
- La voz usa Speech Synthesis del navegador/dispositivo; mientras habla, reduce temporalmente el volumen del bus DJ y luego restaura el nivel configurado.
- El estado activo de Auto DJ y Modo Fiesta no se restaura tras recargar la página: ambos requieren una sesión de audio iniciada por el usuario. La preferencia de VOZ DJ sí se conserva.
- Las frases se generan localmente desde plantillas; no se envía audio ni metadatos a una API de IA. No es una conversación generativa ni análisis de ambiente.
- Speech Synthesis es compartido con la barra de comandos de voz de HBG: VIBRA comprueba si hay voz hablando o en cola y omite su anuncio en ese caso. Nunca cancela la cola global. Si un anuncio DJ ya comenzó cuando se apaga Fiesta, se deja terminar para no interrumpir otro módulo.
- La voz del sistema puede no estar disponible o depender del motor de voz instalado; no se garantiza funcionamiento offline en todos los dispositivos.


## HBG Authority — concesión de Modo Fiesta PRO

- Se reutilizan identidad, sesiones, roles, guards y auditoría existentes; no se crea un segundo sistema de autenticación.
- Los derechos funcionales son independientes de los permisos operativos. La capacidad inicial `vibra.party_mode.pro` se almacena en PostgreSQL (`hbg_entitlements`) y se vincula a un usuario, grantor OWNER, motivo, expiración y revocación.
- Solo OWNER autenticado, con sesión de desarrollo activa y permiso administrativo, puede conceder o revocar. Los destinos deben ser usuarios activos con rol `user`. La expiración es obligatoria y no supera 365 días.
- La interfaz y la acción HBG Core `music.party` pasan por `POST /api/vibra/party-mode/authorize`; el servidor valida la sesión y el derecho y registra cada comprobación en auditoría. Un estado del navegador no concede acceso.
- VIBRA consulta los derechos vigentes y revalida durante Fiesta y al volver a primer plano. Si sesión, concesión o conexión dejan de ser válidas, Fiesta se detiene. Reproductor normal y Auto DJ manual no dependen del derecho.
- **Offline:** Modo Fiesta PRO no se inicia sin conexión. Si se pierde conectividad durante una sesión, se detiene en la siguiente comprobación (60 segundos nominales en primer plano; los navegadores pueden retrasar temporizadores en segundo plano). No existe caché local de concesiones.
- **Límite de seguridad:** las rutas y acciones soportadas se validan en backend. La reproducción de archivos locales sigue ejecutándose en el navegador; un cliente deliberadamente modificado que omita el módulo y ejecute directamente los elementos de audio puede eludir un guard puramente frontend. Esto no es DRM ni una frontera inviolable del cliente. Una protección absoluta exigiría mover la ejecución a un componente confiable externo al navegador, incompatible con la reproducción local independiente actual.
- La migración `0002_hbg_entitlements.sql` debe aplicarse en el entorno correspondiente; healthz falla cerrado si la tabla o la migración no están listas.


## Administración OWNER de derechos PRO

- El panel de gestión de `vibra.party_mode.pro` está montado únicamente en el espacio privado del OWNER (Shell no monta Terminador sin sesión OWNER confirmada).
- Desde el panel, el OWNER inicia/cierra una sesión de desarrollo explícita, consulta usuarios activos y concesiones, crea concesiones con motivo y fecha de expiración, y revoca con confirmación en dos pasos.
- La interfaz obtiene identidad y estado de desarrollo de `/api/auth/me`; las operaciones sensibles se ejecutan por rutas HBG Authority con validación server-side. La interfaz no es autoridad.
- CI integrada: API server 19/19, Universo HBG 77/77, typecheck y build aprobados para el commit `16e110a31aad0f6d7a0dcca91963c4529d4dfd97`.
