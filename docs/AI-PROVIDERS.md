# Proveedores de IA de HBG CORE

HBG CORE admite proveedores remotos seleccionables desde el entorno del servidor. La clave API nunca debe colocarse en el frontend, en el repositorio ni en archivos compartidos.

## Gemini (opción recomendada de nivel gratuito)

1. Abre [Google AI Studio – API keys](https://aistudio.google.com/apikey).
2. Selecciona o crea un proyecto y genera una API key.
3. Guarda la clave como secreto en Render. No la pegues en el chat ni en el código.

Configuración del servicio Render `universo-hbg-p1r-owner-test`:

| Variable | Valor |
|---|---|
| `AI_PROVIDER` | `gemini` |
| `GEMINI_API_KEY` | La clave secreta creada en AI Studio |
| `HBG_AI_REMOTE_ENABLED` | `true` |
| `GEMINI_MODEL` | Opcional; por defecto `gemini-helium` |

El proveedor usa la API compatible con OpenAI de Gemini desde el servidor y aplica un timeout de 25 segundos. No requiere instalar otro SDK. La respuesta 429 se muestra como límite temporal de cuota; HBG CORE no cambia silenciosamente a otro proveedor.

## Límites y privacidad del nivel gratuito

- El nivel gratuito no es ilimitado. Los límites de solicitudes, tokens y uso dependen del modelo, del proyecto y de la elegibilidad de la cuenta; pueden cambiar.
- Consulta los límites efectivos del proyecto en [Google AI Studio](https://aistudio.google.com/) antes de planificar uso intensivo. No se fijan RPM/RPD universales en esta documentación porque Google puede modificarlos.
- El nivel gratuito puede utilizar el contenido enviado y las respuestas para mejorar productos de Google, conforme a sus condiciones. No envíes secretos, claves, datos personales sensibles ni información confidencial.
- El uso de Gemini puede quedar sujeto a disponibilidad, límites y condiciones de Google. La aplicación no puede garantizar cuota gratuita permanente.

## Cambiar a OpenAI

Configura en Render:

| Variable | Valor |
|---|---|
| `AI_PROVIDER` | `openai` |
| `OPENAI_API_KEY` | Tu clave de OpenAI |
| `HBG_AI_REMOTE_ENABLED` | `true` |

El modelo puede ajustarse con `OPENAI_MODEL`. Para regresar al modo local del frontend, configura `AI_PROVIDER=local`.

## Selección automática

Si `AI_PROVIDER` no está definido, HBG CORE selecciona Gemini cuando existe `GEMINI_API_KEY`; de lo contrario selecciona OpenAI si existe `OPENAI_API_KEY`. Si no hay ninguna de esas claves, conserva el proveedor `local`. Un valor explícito de `AI_PROVIDER` siempre tiene prioridad.

## Seguridad y modo local

`HBG_AI_REMOTE_ENABLED=true` sigue siendo obligatorio para cualquier proveedor remoto, aunque exista una clave API. La clave se lee únicamente en el servidor. El proveedor local no se elimina ni se modifica; continúa disponible para dispositivos compatibles.
