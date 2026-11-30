export function isPersistentVoiceError(message: string): boolean {
  return /^(?:no entend[ií]|no se pudo|no hay|no encontr[eé]|encontr[eé] varias|esa operaci[oó]n requiere|permiso de micr[oó]fono|tu navegador no soporta|no se detect[oó]|no se encontr[oó] micr[oó]fono|ocurri[oó] un error)/i.test(message.trim());
}
