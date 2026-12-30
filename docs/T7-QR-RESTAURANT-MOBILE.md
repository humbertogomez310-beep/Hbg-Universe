# T7 — QR Restaurant: MVP local implementado

**Estado:** MVP local funcional en la rama `hbg/ui-rebuild-real`. No es todavía un servicio multi-dispositivo ni un POS de producción. Sin backend, pagos, servicios QR externos ni costos mensuales adicionales.

## Implementación

Componente: `artifacts/universo-hbg/src/modules/qrRestaurant.tsx`  
Motor QR local: `artifacts/universo-hbg/src/modules/qrRestaurantCore.ts`  
Pruebas: `artifacts/universo-hbg/src/modules/qrRestaurant.test.mjs` y `qrRestaurantUi.test.mjs`  
Estilos: `artifacts/universo-hbg/src/styles/qr-restaurant.css`

- Menú editable: nombre de plato, categoría, descripción, precio en unidades menores enteras y disponibilidad.
- Mesas configurables: alta, activar/desactivar y QR individual.
- Pedidos locales por mesa: snapshot de nombres/precios, cantidades, notas y marca temporal.
- Estados: pendiente → preparando → listo → entregado.
- Vistas: Carta, Mesas, Pedidos y Cocina / Caja.
- Persistencia mediante `localStorage` del navegador/dispositivo.
- QR Model 2 versión 5-L generado dentro del navegador, sin servicio remoto. Codifica la ruta actual con el identificador opaco de mesa en `hbgqr`.
- Acceso desde el botón QR Restaurant de Home y desde la navegación pública lateral; `restaurant` está registrado en `ModuleId`, HBG Core y Shell.

## Límite de operación local

La aplicación no tiene sincronización remota en este MVP. Los datos quedan en el navegador que los crea. Si un comensal escanea el QR desde otro teléfono, ese pedido se guarda en el dispositivo del comensal y **no aparece automáticamente en la caja del restaurante**. Para pedidos reales entre dispositivos hará falta una etapa posterior de backend/sincronización con aprobación OWNER, evaluación de privacidad y presupuesto. El QR identifica la mesa, no autentica personal ni concede privilegios.

No hay escaneo de cámara incorporado: el QR abre el enlace de la aplicación y preselecciona la mesa. La disponibilidad depende de que el dispositivo pueda abrir el mismo origen de la PWA.

## Criterios de aceptación del MVP local

- [x] Menú editable con categorías, precios y disponibilidad.
- [x] Mesas configurables y QR individual.
- [x] Pedido por mesa con snapshot de artículos/precios.
- [x] Flujo pendiente, preparando, listo y entregado.
- [x] Vista de Cocina / Caja para avanzar estados.
- [x] Persistencia local del menú, mesas y pedidos.
- [x] QR generado localmente sin API de terceros.
- [x] Integrado en Home y navegación de Universo HBG.
- [x] Pruebas unitarias del símbolo QR y pruebas estáticas de integración en el test suite.
- [ ] Prueba manual de escaneo en Android/iOS y validación en dos dispositivos.
- [ ] Sincronización de pedidos entre comensal y caja (fuera de alcance local-only).
- [ ] Exportación/importación JSON validada y respaldo operacional.
- [ ] Revisión de seguridad, permisos, accesibilidad y piloto de restaurante antes de producción.

## Seguridad y operación

- No solicitar nombre, teléfono ni ubicación del comensal.
- Los campos de texto tienen límites de longitud y los precios se almacenan como enteros.
- QR/mesa no es autenticación de staff ni autorización OWNER.
- No integrar pagos, checkout, delivery, POS externo, APIs comerciales ni servicios alojados.
- La pérdida de datos del navegador/dispositivo puede borrar los pedidos locales; exportación/restauración aún pendiente.
