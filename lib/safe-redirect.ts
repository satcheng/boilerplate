// Destinos de redirección que llegan en la petición (`?next=`): solo rutas
// internas. "//otro.com", "/\otro.com" o "/\t/otro.com" (el navegador quita
// tabuladores y saltos de línea) llevarían a otro dominio, así que se resuelve
// la URL como lo haría el navegador y se exige que siga en el mismo origen.
const BASE = "http://internal.invalid";

export function safeNext(value: string | null | undefined, fallback = "/") {
  if (!value || !value.startsWith("/")) return fallback;
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;
  return url.pathname + url.search + url.hash;
}
