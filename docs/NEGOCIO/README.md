# UNIVERSO HBG — modelo de negocio y operación

**Estado:** plan de trabajo interno. No activa pagos, suscripciones, trials, anuncios, servicios de pago ni compromisos comerciales. Presupuesto operativo adicional aprobado para esta fase: **$0 USD/mes**.

## 1. Propuesta de valor

Universo HBG reúne herramientas personales de creatividad, música y asistencia local en una experiencia modular: Home, INSTINTO, VIBRA y HBG CORE. La propuesta inicial es una aplicación útil incluso sin cuenta remota ni modelo generativo descargado, con almacenamiento local y controles explícitos de privacidad.

## 2. Segmentos iniciales

1. Creadores independientes que necesitan capturar ideas, letras y proyectos.
2. Personas que organizan su música local y desean herramientas de reproducción, moods y mezcla.
3. Usuarios que valoran una interfaz local-first y control de sus datos.
4. Como línea separada y aún no lanzada: pequeños restaurantes que podrían usar QR Restaurant para menú y pedidos internos.

No se afirma validación de mercado ni demanda pagada: requiere entrevistas y beta observada.

## 3. Modelo de producto y precios propuestos

- **Base local:** propuesta gratuita, sin cuenta obligatoria para las funciones que puedan operar localmente.
- **Funciones avanzadas futuras:** podrían evaluarse como compra única o plan PRO, pero solo después de medir costos reales, soporte, privacidad y disposición de pago.
- **QR Restaurant:** evaluar tarifa por local/mes solo cuando exista MVP probado, operación confiable y soporte definido.
- **Pagos:** no implementados ni habilitados en este alcance. No mostrar paywall, trial, checkout o precio como si estuvieran activos.

Hipótesis internas de referencia (no aprobadas, no publicadas y no activas):

| Oferta futura | Hipótesis de precio | Condición previa |
|---|---:|---|
| Base local | $0 | Se mantiene sin cuenta obligatoria en lo posible. |
| HBG PRO | $4.99 USD/mes o $39 USD/año | Validar demanda, costos marginales, soporte y derechos; sin trial ni paywall en esta versión. |
| QR Restaurant | $9.99 USD/local/mes | Solo después de validar operación multi-dispositivo, soporte, privacidad y costos. |

Estos importes son escenarios para entrevistas, no precios vigentes, promesas ni autorización para integrar pagos. No construir checkout ni activar una suscripción en esta fase.

## 4. Costos y sostenibilidad

- Meta actual: $0 USD/mes adicional.
- Priorizar ejecución local, servicios gratuitos con límites conocidos y no crear recursos facturables.
- No desplegar backend persistente, base de datos gestionada, analítica comercial, mensajería o IA remota de pago sin autorización explícita y presupuesto.
- Registrar costo por usuario/mes antes de habilitar una función remota. No ocultar costos de almacenamiento, ancho de banda, licencias, soporte o distribución.

## 5. Distribución y beta

1. Beta privada con APK debug y PWA de preview.
2. Grupo pequeño de testers con dispositivos y versiones Android/iOS identificados.
3. Consentimiento para telemetría si se añade; preferir reportes voluntarios sin contenido privado.
4. Lista de incidencias con pasos de reproducción, versión, SHA y severidad.
5. Release público solo tras aprobación OWNER, QA de dispositivo, revisión legal y plan de soporte.

No distribuir APK sin vincularlo al SHA probado y conservar checksum y artefacto.

## 6. Soporte y calidad

- Canal de soporte: **[PENDIENTE OWNER]**.
- Horario/SLA: no comprometido.
- Clasificación: bloqueante (pérdida de datos/seguridad), alto (flujo central), medio (fallo parcial), bajo (visual).
- Cada reporte debe incluir versión, plataforma, pasos, resultado esperado/real y evidencia no sensible.
- No prometer recuperación de archivos locales si el usuario borra los datos del dispositivo sin respaldo.

## 7. Alianzas y crecimiento

Posibles alianzas a explorar después de la beta: comunidades de creadores, músicos independientes, escuelas/talleres creativos y restaurantes piloto para QR Restaurant. Ninguna alianza, patrocinio, catálogo o distribución está confirmada por este documento.

## 8. Métricas

Medir solo con consentimiento y minimización de datos:
- activación y retención de beta;
- sesiones por módulo y tareas completadas;
- estabilidad, cierres inesperados y tiempo de arranque;
- reproducción local exitosa y continuidad de sesión;
- notas/proyectos creados sin recolectar su contenido;
- en QR Restaurant: pedidos enviados, tiempos por estado y errores operativos.

## 9. Riesgos y puertas de decisión

- Costos de servicios remotos y modelos IA.
- Derechos de música y contenido importado.
- Privacidad de memoria, voz y datos de restaurante.
- Compatibilidad móvil y persistencia local.
- Soporte y pérdida de datos en dispositivos.
- Dependencia de proveedores externos.

Cada expansión de costos, pagos, sincronización, backend o tratamiento de datos requiere decisión OWNER y actualización de documentación. No se autoriza producción ni monetización con este plan.

## 10. Puertas operativas antes de cobrar o distribuir

- Mantener en esta fase gasto operativo incremental de **$0 USD/mes**; no provisionar infraestructura, servicios de catálogo de pago, anuncios ni IA remota facturable.
- Distribuir beta únicamente con SHA, CI y APK debug identificados; el APK debug no equivale a aprobación de producción.
- Publicar precios solo con aprobación OWNER, revisión de impuestos/comisiones, costos reales de soporte y términos legales.
- El canal de soporte y los responsables de alianzas siguen pendientes del OWNER; no se anuncian SLAs ni acuerdos.
