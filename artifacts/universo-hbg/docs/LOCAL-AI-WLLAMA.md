# IA local CPU con wllama

## Alcance y autoridad

Cadena de autoridad del ecosistema: **OWNER → HBG AUTHORITY → TERMINADOR → GUARDS → CODE TOOLS → APPS → AUDIT**.

HBG Authority es la única instancia que autoriza modificaciones. Ningún módulo, IA o motor puede convertirse en OWNER, modificarse a sí mismo, desobedecer a Authority, concederse permisos o modificar Authority. Solo OWNER puede modificar Authority o cualquier componente del ecosistema. La IA propone; Authority autoriza; solo OWNER eleva.

wllama 4.0.0 es un motor interno detrás de `askLocal`; no es una capability, no registra acciones y no concede permisos. El selector solo enruta generación. Las acciones reconocidas continúan por el flujo existente de LINGUA y `executeVoiceAction`; cualquier acción despachada conserva `hbgCore.dispatchAction` y las validaciones de autoridad existentes. Este paquete no modifica HBG Authority, guards, permisos ni Code Tools.

Solo OWNER puede autorizar cambios en el ecosistema o en HBG Authority. El modelo local no puede concederse permisos, elevar privilegios ni modificar su propio motor/configuración.

## Selección de motor

- WebGPU con `maxComputeWorkgroupStorageSize >= 32768`: WebLLM con Llama 3.2 1B.
- WebGPU por debajo del umbral o no disponible: wllama CPU con SmolLM2-360M-Instruct Q4_K_M.
- Si WebAssembly SIMD no está disponible, la aplicación informa que no puede ejecutar el motor CPU.
- Si WebLLM falla durante inicialización o generación, el selector intenta wllama CPU.
- Si ambos fallan, se devuelve un mensaje genérico en español, sin exponer trazas internas.

La comprobación de memoria del dispositivo es necesariamente conservadora: el navegador no expone una API fiable para conocer la memoria libre real. El OWNER debe validar consumo, temperatura y estabilidad en el dispositivo.

## Modelo y descarga

- Paquete: `@wllama/wllama@4.0.0` (MIT).
- Modelo: `Andreevai/SmolLM2-360M-Instruct-GGUF/SmolLM2-360M-Instruct-Q4_K_M.gguf`.
- Licencia del modelo: Apache 2.0.
- Tamaño publicado: 271 MB decimales (aprox. 258 MiB).
- Descarga directa desde Hugging Face; sin API key, proxy ni servicio de pago.
- La carga fuerza `n_gpu_layers: 0` y `n_threads: 1`.
- wllama usa OPFS para cachear el GGUF cuando el navegador lo permite.

Antes de instalar, la interfaz muestra el tamaño estimado y recomienda WiFi. El usuario confirma la instalación mediante click; no se bloquea el uso de datos móviles.

Si la descarga falla en el flujo CPU, el selector conserva el mensaje de error seguro del adaptador y la interfaz informa: “No se pudo descargar el modelo. Si estás en red corporativa puede haber restricciones CORS. Prueba otra red o usa OpenAI si está configurado.”

## WASM y bundle

El WASM se copia desde el paquete fijado a `dist/public/assets/wllama.wasm`. La importación de `@wllama/wllama` es dinámica y su chunk JS también se excluye del manifiesto offline para que no se precargue antes del click del OWNER/usuario. El build informa gzip del JS+CSS iniciales, el tamaño del chunk dinámico wllama y el WASM separado; el límite inicial es 2,409.08 kB gzip (base 2,359.08 + 50 kB).

## Fallback futuro (no implementado)

Si OWNER confirma que Hugging Face bloquea CORS en el dispositivo, se podrá evaluar un GitHub Release público del GGUF o un mirror gratuito con CORS verificado. No se implementa proxy, CDN de pago ni servicio CORS de terceros en este cambio.
