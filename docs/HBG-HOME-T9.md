# T9 — Home Universo HBG: sistema visual cósmico y navegación

Fecha: 2026-12-29. Base main tras T4.

## Cambios en el dashboard
- Se conserva la arquitectura existente del landing: sidebar con navegación modular, búsqueda ancha, hero de nebulosa/montañas, perfil Lobo Nocturno, tarjetas principales y paneles ADN/logros/novedades/estadísticas, además de barra fija HBG CORE.
- El icono de la tarjeta VIBRA cambia de audífonos a Núcleo de Energía cósmico con plasma, anillos y ondas neon, acorde a la identidad solicitada.
- El botón HBG CORE del sidebar ahora abre directamente el panel HBG CORE; antes dirigía erróneamente al módulo VIBRA.
- La firma del hero se reemplaza por un trazo manuscrito abstracto SVG con accesibilidad por aria-label. No contiene nombres personales ni texto de firma legible.
- Responsive mobile styles ya existentes se conservan; se verifican con CI build/typecheck. No se elimina contenido previo.

## Evidencia y límites
- Implementación en artifacts/universo-hbg/src/components/UniversoLanding.tsx.
- UI local, sin API de pago ni servicios externos. CI y Preview pendientes en esta rama.
- No se toca VIBRA playback code ni INSTINTO. Costo $0; sin Neon/Render/Production.
