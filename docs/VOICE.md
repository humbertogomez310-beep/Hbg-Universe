# Manos Libres en navegador

## Modos
- **Wake word (predeterminado):** tras activar el micrófono, Web Speech mantiene el reconocimiento mientras el navegador lo permita. Se ignora el audio ambiental salvo que incluya HBG, Oye HBG, Hey HBG u Hola HBG.
- **Pulsar para hablar:** el botón autoriza una sola intervención sin wake word; después se detiene la captura.
- **Always (legacy/deprecado):** conserva el comportamiento anterior sin filtro. No se recomienda con música activa.

## Limitaciones web
Los navegadores no ofrecen a una PWA un detector de wake word nativo permanente con control fiable del audio. Web Speech API puede transcribir música y sonidos ambientales; el filtro impide que una transcripción sin HBG llegue a LINGUA. Disponibilidad, continuidad en segundo plano y tratamiento del audio dependen del navegador y su proveedor. La sesión debe iniciarse por acción del usuario y puede interrumpirse al perder foco o bloquear el dispositivo.

## Ducking y respaldo
Una frase web con HBG, sin autorización del botón, reduce temporalmente el volumen de VIBRA al 20% durante dos segundos y luego lo restaura. La escucha pasiva no reduce el volumen. Si el usuario pulsa el botón, la orden se ejecuta directamente sin wake word ni ducking.

## Android
Este sprint solo cambia la ruta web/Chrome. El reconocimiento nativo Android y su puente permanecen intactos.
