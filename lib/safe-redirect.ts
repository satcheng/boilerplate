// Destinos de redirección que llegan en la petición (`?next=`): solo rutas
// internas. "//otro.com", "/\otro.com" o "/\t/otro.com" (el navegador quita
// tabuladores y saltos de línea) llevarían a otro dominio, así que se resuelve
// la URL como lo haría el navegador y se exige que siga en el mismo origen.
// Además, al resolverla se aplican "." y ".." (también "%2e") y "\" pasa a
// "/": "/.//otro.com" o "/a/..//otro.com" dan el pathname "//otro.com", que
// el navegador vuelve a leer como otro dominio. Por eso también se rechaza el
// resultado si empieza por "//" o "/\".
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
  const next = url.pathname + url.search + url.hash;
  if (next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
