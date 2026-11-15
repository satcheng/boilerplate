// Destinos de redirección que llegan en la petición (`?next=`): solo rutas
// internas. "//otro.com" o "/\otro.com" llevarían a otro dominio.
export function safeNext(value: string | null | undefined, fallback = "/") {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  return value;
}
