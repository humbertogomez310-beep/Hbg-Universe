# T7 — QR Restaurant: especificación funcional mínima

**Estado:** especificación inicial, sin módulo de producción creado todavía. El diseño mantiene el alcance local-first y $0 de costo.

## Objetivo

Permitir que un restaurante pequeño publique un menú digital accesible por QR, asigne códigos a mesas y reciba pedidos locales para gestión interna, sin cobros ni pagos en línea.

## Alcance mínimo (MVP)

1. **Menú:** categorías, artículos, descripción, precio informativo en moneda configurable, disponibilidad y alérgenos declarados por el operador. No incorporar checkout.
2. **QR:** QR por restaurante/mesa que abre la carta y preselecciona mesa mediante un identificador opaco no privilegiado. Si cámara/escáner no está disponible, aceptar código de mesa escrito manualmente.
3. **Mesas:** lista local de mesas (por ejemplo, T01…T20), estado libre/ocupada/pedido pendiente; edición restringida a la sesión de administrador local.
4. **Pedidos:** carrito local con artículo, cantidad, notas de cocina acotadas y mesa; flujo `draft → submitted → accepted → preparing → ready → served → closed`, con cancelación marcada y registro de motivo.
5. **Operación:** vista de cocina/servicio con filtros por estado y mesa, marca temporal, acciones idempotentes y confirmación antes de cancelar/cerrar.
6. **Persistencia:** IndexedDB/local storage del dispositivo; exportación/importación JSON local con validación y tamaño máximo. Sin sincronización remota en MVP.
7. **Privacidad/seguridad:** no solicitar nombre, teléfono ni ubicación al comensal; escapar texto, limitar longitud, validar IDs/quantities/prices; QR/mesa no equivale a autenticación de staff ni concede permisos owner.
8. **Accesibilidad/móvil:** carta responsive, botones táctiles ≥44px, navegación por teclado, foco visible, contraste y lector de pantalla; manejar safe areas y viewport de teclado.
9. **Costos:** no integrar pagos reales, suscripciones, trials, servicios hosted, APIs comerciales ni anuncios. $0 mensual adicional.

## Modelo de datos local sugerido

- Restaurant: `id`, `name`, `currency`, `menuRevision`.
- MenuItem: `id`, `categoryId`, `name`, `description`, `priceMinor`, `available`, `allergens[]`.
- Table: `id`, `label`, `status`.
- Order: `id`, `tableId`, `items[]`, `notes`, `status`, `createdAt`, `updatedAt`, `cancelReason?`, `revision`.

Usar `priceMinor` entero (centavos/unidad mínima), no float; mantener snapshots de nombre/precio de artículo en cada pedido para que cambios del menú no reescriban órdenes históricas. El código QR contiene solo identificadores de ruta no secretos.

## Fuera de alcance / puertas OWNER

- Pagos, POS externo, cuentas de clientes, delivery, backend multi-dispositivo, aplicación de migraciones Neon, Render, Production, notificaciones remotas, IA para recomendaciones y cuentas de terceros.
- Un backend o sync requiere una etapa posterior con autorización de arquitectura/costo y revisión de privacidad.

## Criterios de aceptación

- [ ] Menú con categorías, disponibilidad y precios informativos.
- [ ] QR de mesa abre el menú con mesa indicada; alternativa manual.
- [ ] Staff puede crear y avanzar pedido local por estados permitidos.
- [ ] Cocina filtra pedidos; historial preserva snapshot de items/precios.
- [ ] Reiniciar la PWA en el mismo dispositivo conserva los datos locales.
- [ ] Export/import local valida schema y tamaño y no acepta IDs arbitrarios como autoridad.
- [ ] UI móvil/teclado/lector pantalla y botones táctiles revisados.
- [ ] Sin pagos, red externa obligatoria, trial/paywall ni costos.
