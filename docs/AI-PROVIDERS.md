# Proveedores de IA de HBG CORE

HBG CORE puede usar proveedores remotos. Las claves API se guardan únicamente como secretos del servidor: nunca en el frontend, en el repositorio ni en archivos compartidos.

## Gemini en Vercel (funciones serverless)

La integración serverless de este repositorio usa las funciones `/api/gemini/chat` y `/api/gemini/status`. Las reglas de Vercel mantienen compatibilidad con el frontend actual, que llama a `/api/core/chat` y `/api/core/status`.

### Configuración inicial del OWNER

1. Abre el proyecto **hbg-universe** en Vercel.
2. En **Settings → Git**, cambia **Production Branch** a `feat/hbg-beta-ready`. Confirma que el repositorio conectado sea `humbertogomez310-beep/Hbg-Universe`.
3. En **Settings → Environment Variables**, crea:
   - `GEMINI_API_KEY`: clave nueva creada en [Google AI Studio](https://aistudio.google.com/apikey). Márcala para Production y Preview según el uso previsto.
   - `HBG_ALLOWED_ORIGINS`: origen exacto del frontend Render, por ejemplo `https://universo-hbg-p1r-owner-test.onrender.com`. Sin rutas ni barra final. Para varios orígenes, sepáralos por comas.
   - `GEMINI_MODEL`: opcional; por defecto `gemini-helium`.
4. En Render, abre el Static Site del frontend y entra en **Environment**. Configura:
   - `VITE_HBG_API_ENABLED` = `true`
   - `VITE_HBG_API_URL` = URL base del proyecto Vercel, sin ruta final, por ejemplo `https://hbg-universe.vercel.app`. Usa el dominio real que muestre Vercel.
5. Guarda los cambios y ejecuta un **Redeploy** del proyecto Vercel y un nuevo deploy del Static Site Render. Las variables `VITE_*` se incorporan durante el build de Render.

### Contrato y límites

- Chat: `POST /api/gemini/chat`, recibe `{ "messages": [{ "role": "user|assistant", "content": "..." }] }` y devuelve `{ "success": true, "text": "...", "model": "..." }`.
- Estado: `GET /api/gemini/status`, devuelve `success`, `available`, `provider` y `model`.
- Se permiten hasta 12 mensajes, 4000 caracteres por mensaje y 16000 caracteres acumulados. El último mensaje debe ser del usuario.
- El origen del navegador debe coincidir exactamente con uno de los valores de `HBG_ALLOWED_ORIGINS`; no se usa CORS abierto con `*`.
- Los errores de cuota 429 de Gemini se devuelven como 429. La función también aplica un límite por IP en memoria como protección básica; al ser serverless, ese límite es de mejor esfuerzo y no sustituye controles de abuso a nivel de plataforma.
- El endpoint es de chat público, no un endpoint de administración. No tiene autoridad para cambiar código, permisos ni datos y no se conecta a HBG Authority.

**Importante:** CORS no es autenticación; clientes no navegador pueden llamar directamente al endpoint. No publiques la URL como servicio ilimitado ni envíes información sensible. El nivel gratuito de Gemini tiene cuotas y condiciones variables; no se garantiza gratuidad ilimitada.

## Gemini en el backend API tradicional (configuración anterior)

Si se vuelve a desplegar el servicio API tradicional, su proveedor Gemini utiliza las variables `AI_PROVIDER=gemini`, `GEMINI_API_KEY`, `HBG_AI_REMOTE_ENABLED=true` y opcionalmente `GEMINI_MODEL`. Esa configuración pertenece al servidor API tradicional, no es necesaria para las funciones Vercel.

## Límites y privacidad del nivel gratuito

- El nivel gratuito no es ilimitado. Los límites de solicitudes, tokens y uso dependen del modelo, del proyecto y de la elegibilidad de la cuenta; pueden cambiar.
- Consulta los límites efectivos del proyecto en [Google AI Studio](https://aistudio.google.com/) antes de planificar uso intensivo.
- El nivel gratuito puede utilizar el contenido enviado y las respuestas para mejorar productos de Google, conforme a sus condiciones. No envíes secretos, claves, datos personales sensibles ni información confidencial.
- El uso de Gemini está sujeto a disponibilidad, límites y condiciones de Google. La aplicación no puede garantizar cuota gratuita permanente.

## Cambiar a OpenAI en el backend API tradicional

Configura en el servidor API tradicional `AI_PROVIDER=openai`, `OPENAI_API_KEY` y `HBG_AI_REMOTE_ENABLED=true`. El modelo puede ajustarse con `OPENAI_MODEL`.

## Selección automática del backend API tradicional

Si `AI_PROVIDER` no está definido, el backend tradicional selecciona Gemini cuando existe `GEMINI_API_KEY`; de lo contrario selecciona OpenAI si existe `OPENAI_API_KEY`. Si no hay ninguna de esas claves, conserva el proveedor `local`. Un valor explícito de `AI_PROVIDER` siempre tiene prioridad.

## Selección conversacional: Gemini remoto por defecto

- Las consultas conversacionales desconocidas priorizan Gemini (`gemini-helium`) cuando el endpoint remoto está disponible. La preferencia remota está activada por defecto incluso si hay un modelo local instalado y marcado como listo.
- SmolLM2-135M es un modelo de aproximadamente 135 millones de parámetros orientado a completar texto. Su capacidad limitada para seguir instrucciones y mantener contexto complejo no lo hace adecuado como proveedor conversacional predeterminado de HBG CORE; puede reproducir partes de su prompt de sistema en vez de responder al usuario.
- La IA local se conserva como opción secundaria y requiere selección explícita. Si se detecta que la respuesta local contiene marcadores de su prompt o del bloque `<hbg_context>`, se descarta y se intenta Gemini. Si Gemini no entrega una respuesta válida, HBG CORE pide aclaración.
- Las acciones reconocidas por LINGUA siguen ejecutándose por su ruta local determinista; esta preferencia solo afecta consultas conversacionales desconocidas.

## IA local y seguridad

La IA local del frontend no se elimina ni se modifica y continúa disponible en dispositivos compatibles. Estas funciones Vercel no tienen acceso a HBG Authority, Terminador IA ni herramientas de modificación de código.
