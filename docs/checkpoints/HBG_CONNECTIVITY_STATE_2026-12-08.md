# HBG — Checkpoint de conectividad Local-first + Online
**Fecha:** 8 de diciembre de 2026  
**Rama base de integración:** `deploy/pwa-render`  
**Commit base verificado:** `fbe271e3d6e6875ba5f6381b415c980499bec438`  
**Rama de trabajo:** `feature/hbg-connectivity-state-2026-12-08`  
**PR:** #110 — Add centralized Local-first connectivity state

## 1. Auditoría del estado real

### PWA y Service Worker
- El Service Worker `artifacts/universo-hbg/public/sw.js` precarga el shell, manifest, iconos y recursos JS/CSS referenciados por el HTML.
- Las rutas de navegación usan fallback del shell para apertura offline.
- Las respuestas `/api/`, autenticación, `/health*` y `/version.json` quedan fuera del caché.
- La PWA no contiene una cola de sincronización ni sincroniza datos de usuario con un backend.

### Política de API
- `remoteApiEnabled()` solo habilita llamadas remotas si el build se configuró explícitamente con `VITE_HBG_API_ENABLED=true`.
- El build estático Local-first se compila con `VITE_HBG_API_ENABLED=false`.
- `/api/healthz` comprueba disponibilidad de esquema y componentes HBG; HTTP 200 es la señal de backend listo, no solo de conectividad Wi-Fi.
- El API y PostgreSQL no se consideran desplegados en Render por este trabajo. No se crearon servicios, credenciales ni infraestructura.

### Persistencia local observada
- **VIBRA:** IndexedDB `hbg_vibra_db`, con almacenes de archivos, metadatos y estado de aplicación.
- **INSTINTO:** IndexedDB `hbg_instinto_db`, con respaldo/migración de compatibilidad en localStorage.
- **HBG Core:** memoria local versionada en localStorage y sincronización entre pestañas del mismo navegador mediante BroadcastChannel/eventos storage; el contexto de ejecución es en memoria.
- **TERMINADOR:** historial, tareas y configuración local en localStorage; las operaciones privilegiadas siguen requiriendo HBG Authority.
- La sincronización entre dispositivos no existe todavía.

### API y brecha de sincronización
- Hay rutas de salud, autenticación, conversación/IA, auditoría, registro de aplicaciones, permisos y autorizaciones de TERMINADOR.
- No se encontraron contratos/endpoints de sincronización de datos de usuario ni un outbox durable de cambios.
- No hay política aprobada de conflictos multi-dispositivo ni clasificación/consentimiento para datos a sincronizar.
- No debe reutilizarse la auditoría de seguridad como almacén de sincronización ni cachear sesiones, tokens o respuestas autenticadas.

## 2. Implementación de PR #110

- Se añade `HBGConnectivityManager` como fuente única de estado.
- Estados diferenciados:
  - `offline`: el navegador informa que no hay conexión.
  - `local-only`: el build mantiene deshabilitada la API remota.
  - `checking`: comprobación de disponibilidad remota en curso.
  - `online`: `/api/healthz` responde correctamente.
  - `degraded`: hay red del navegador, pero el endpoint de salud no está disponible o devuelve error.
- Solo consulta el endpoint cuando la API está habilitada explícitamente.
- La comprobación usa GET, `cache: no-store`, `credentials: omit` y timeout de 8 segundos.
- Reacciona a eventos online/offline y visibilidad; reintenta con backoff acotado y comprueba periódicamente el backend.
- La barra superior muestra el estado sin afirmar que exista sincronización.
- Se añaden pruebas para modo local, offline, backend saludable, HTTP 503, fallo de red y respuesta obsoleta tras perder conectividad.

## 3. Límites de este checkpoint

- PR #110 no implementa sincronización, cola durable, endpoints nuevos ni almacenamiento remoto.
- No activa IA remota, pagos, suscripciones, publicidad, telemetría ni transferencias automáticas.
- No cambia permisos, identidad OWNER ni controles HBG Authority.
- No modifica la rama de integración ni producción; requiere CI aprobada y revisión antes de cualquier merge.
- CI y APK automatizados no sustituyen pruebas físicas de conectividad en Android.

## 4. Siguiente trabajo después de cerrar PR #110

1. Definir qué datos de INSTINTO/VIBRA/HBG Core son sincronizables, cuáles permanecen exclusivamente locales y cuáles nunca deben salir del dispositivo.
2. Diseñar contrato de sincronización y endpoints server-side con identidad, autorización, consentimiento y límites por usuario.
3. Diseñar outbox durable, idempotencia, reintentos, orden, borrado/tombstones y resolución explícita de conflictos.
4. Añadir pruebas de desconexión, reconexión, pérdida de red durante operación, duplicados, conflictos, cuotas y restauración.
5. Validar seguridad y privacidad antes de habilitar el backend remoto.
6. Probar en Android real y en navegador: iniciar offline, trabajar localmente, reconectar, verificar estado y sincronización, volver a desconectar y confirmar continuidad.

**Regla:** la experiencia local nunca depende de Internet; los servicios online son opcionales y no se habilitan transferencias ni cobros sin autorización expresa del OWNER.
