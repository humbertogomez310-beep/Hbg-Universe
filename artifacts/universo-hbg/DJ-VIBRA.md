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
- Modo Fiesta PRO activa Auto DJ y conserva preferencias de energía/dirección localmente.
- Handoff entre reproductor normal y DJ.
- Captura de voz integrada con atenuación temporal de música en ambos motores.
- Limpieza de Object URLs y recursos de audio al liberar o sustituir pistas.
- Importación con resolución MIME para formatos de audio compatibles y sondeo de duración con timeout.

## Límites y validación pendiente

- La biblioteca musical inicial es local; no hay fuente musical online conectada.
- La dirección musical y las selecciones automáticas se basan en metadatos textuales disponibles. No se debe prometer análisis real de BPM, género o energía si esos datos no existen.
- Karaoke todavía no está implementado.
- El análisis de ambiente, las intervenciones habladas del DJ y las transiciones profesionales adicionales siguen pendientes.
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
5. Probar audio real en Android y documentar códecs y comportamiento comprobados.
6. Medir CPU, memoria y batería antes/después en el dispositivo objetivo.
7. Cerrar únicamente cuando la evidencia sea suficiente; no publicar ni fusionar sin autorización del OWNER.
