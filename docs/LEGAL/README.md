# UNIVERSO HBG — documentación legal (borrador interno)

**Estado:** borrador operativo para revisión OWNER y asesoría jurídica. No constituye asesoría legal ni una declaración de cumplimiento normativo. No publicar como política contractual hasta validar razón social, domicilio de contacto, responsable de datos, jurisdicciones y canales de derechos ARCO/privacidad.

## 1. Alcance y responsable

Universo HBG es una aplicación modular. La versión web/PWA puede procesar información en el dispositivo y, cuando una función se habilita y el usuario lo autoriza, comunicarse con servicios remotos. Antes de distribuir públicamente debe identificarse en esta sección la persona o entidad responsable del tratamiento, domicilio y correo de privacidad: **[PENDIENTE OWNER]**.

## 2. Datos y almacenamiento

- **INSTINTO:** notas, letras, proyectos, borradores y perfil de aprendizaje se guardan en almacenamiento local del navegador/dispositivo (IndexedDB y mecanismos de compatibilidad). El usuario debe exportar sus respaldos y proteger el dispositivo.
- **VIBRA:** archivos de audio importados, metadatos, letras y estado de reproducción se guardan localmente. La aplicación no debe subir bibliotecas personales sin una acción y explicación explícitas.
- **HBG CORE:** memoria local versionada en el dispositivo. La sincronización entre dispositivos está desactivada por defecto y solo puede activarse mediante consentimiento explícito y sesión autenticada. La sincronización actualmente se limita a memoria HBG CORE; no incluye archivos de audio, modelos ni bibliotecas de INSTINTO/VIBRA.
- **Voz:** el micrófono solo se activa tras una acción explícita del usuario y el permiso del sistema. La disponibilidad y el procesamiento offline dependen del motor instalado y de la plataforma. La interfaz debe informar cuando el reconocimiento no sea local o no esté disponible; no debe insinuar escucha permanente en navegador.
- **Registros técnicos:** pueden generarse eventos operativos y errores para depuración. No registrar contraseñas, tokens, secretos, audio bruto ni contenido privado innecesario.

## 3. Permisos del dispositivo

- Micrófono: se solicita solo al activar una función de voz; debe existir un control visible para detenerla.
- Archivos: se solicita al importar audio, letras o respaldos; el usuario elige los archivos.
- Almacenamiento: se usa para persistencia local y caché de la PWA.
- Cámara: no debe solicitarse hasta que exista un flujo QR/escáner que realmente la necesite. El QR de mesa no autentica al personal ni concede privilegios administrativos.

Los permisos se pueden revocar desde la configuración del navegador o del sistema operativo.

## 4. Sincronización y servicios de terceros

La sincronización remota requiere consentimiento, autenticación y disponibilidad del servicio. El usuario puede desactivarla. Deben documentarse los proveedores, regiones, subencargados, retención, transferencias internacionales y mecanismos de eliminación antes de habilitar distribución pública: **[PENDIENTE INVENTARIO Y REVISIÓN]**.

Las integraciones de música respetan los términos de cada proveedor. Spotify y YouTube Music se abren mediante sus destinos oficiales cuando corresponda; no se debe presentar un enlace externo como reproducción interna. Audius/Jamendo y cualquier catálogo se usan según sus licencias y términos aplicables.

## 5. Retención, exportación y eliminación

Los datos locales permanecen en el dispositivo hasta que el usuario los elimine, borre los datos del sitio o desinstale la aplicación; la retención exacta depende del navegador/OS. HBG CORE ofrece respaldo y restauración local. La sincronización remota puede conservar una copia previamente sincronizada; desactivar la sincronización no implica borrar automáticamente esa copia. Antes del lanzamiento debe existir un procedimiento verificado de consulta, exportación y eliminación de datos remotos.

## 6. Seguridad y credenciales

- No incluir claves privadas, tokens ni contraseñas en el repositorio, documentación pública, logs o APK.
- Usar variables secretas del entorno de despliegue y permisos mínimos.
- Revisar dependencias y licencias antes de cada release.
- Mantener autorización y guards del lado servidor para acciones privilegiadas; la UI y un QR no son controles de acceso.
- Ante un incidente: detener la exposición, preservar evidencia sin copiar secretos a tickets, revocar/rotar credenciales afectadas, evaluar alcance y obligaciones de notificación, corregir, probar y registrar el cierre.

Contacto de incidentes y responsable: **[PENDIENTE OWNER]**.

## 7. Menores, contenido y uso aceptable

La clasificación por edad, consentimiento parental, moderación de contenido generado y reglas de uso deben definirse antes de abrir el servicio a menores o al público. No declarar que el producto está diseñado o certificado para menores sin evaluación específica.

## 8. Propiedad intelectual y licencias

El equipo debe conservar inventario de dependencias, licencias de modelos, atribuciones, recursos gráficos, fuentes y música. Los usuarios son responsables de contar con derechos sobre audio/letras importados. No redistribuir contenido de catálogos de terceros ni eludir DRM.

## 9. Condiciones de publicación

Antes de publicar: completar identidad del responsable, correo de privacidad, jurisdicciones, plazos de retención, proveedores, derechos de titulares, términos de uso, política de cookies/analítica si aplica, proceso de soporte y revisión jurídica. Este documento es una base de trabajo, no una aprobación legal.

## 10. Criterios de producto y licencias para la beta

- **Permisos de micrófono:** se solicitan por acción explícita. Escucha y Stop deben permanecer visibles mientras una función de voz está disponible; no se habilita escucha permanente por defecto. El usuario puede revocar el permiso desde Android o el navegador.
- **Audio y contenido:** archivos, letras y notas importados permanecen locales salvo que una función futura explique el destino y obtenga consentimiento. No subir, distribuir ni extraer música protegida; enlaces de Spotify/YouTube Music abren el servicio oficial y no constituyen reproducción dentro de HBG.
- **Creative Commons y código:** antes de incorporar una obra CC, confirmar la licencia concreta, atribución, restricciones comerciales y compatibilidad con redistribución. Mantener inventario de licencias de dependencias, fuentes, modelos y recursos gráficos. No asumir que una licencia de música permite sublicenciar o empaquetar el audio.
- **Términos de uso:** la beta no garantiza disponibilidad continua, recuperación de datos borrados del dispositivo ni compatibilidad de catálogos externos. El uso de archivos importados requiere que el usuario tenga los derechos correspondientes. El texto contractual final queda pendiente de OWNER y revisión jurídica.
- **Credenciales e incidentes:** no almacenar secretos en cliente, APK, documentación o logs. Para incidentes, limitar acceso, preservar evidencia minimizada, revocar credenciales, evaluar alcance y registrar la corrección y las notificaciones que correspondan.
- **Retención y derechos:** no se habilita sincronización nueva por esta fase. Antes de activar servicios remotos se deben completar responsables, contacto, regiones, retención, borrado y solicitudes de titulares.

**Pendiente de aprobación:** identidad y contacto del responsable, jurisdicciones, inventario final de proveedores/licencias y revisión jurídica. Este añadido no declara cumplimiento legal.
