// Usa node:test (y .mjs, para que tsc no lo revise) porque Vitest aún no
// está en develop (issue #3). Ejecutar: node --test lib/safe-redirect.test.mjs
// Cuando llegue Vitest, pasarlo a .test.ts y cambiar los imports.
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { safeNext } from "./safe-redirect.ts";

describe("safeNext", () => {
  it("keeps internal paths, with query and hash", () => {
    assert.equal(safeNext("/"), "/");
    assert.equal(safeNext("/protected"), "/protected");
    assert.equal(safeNext("/orders/1?x=1&y=2"), "/orders/1?x=1&y=2");
    assert.equal(safeNext("/account#billing"), "/account#billing");
  });

  it("rejects other domains and falls back", () => {
    for (const value of [
      "https://evil.com",
      "http://evil.com/protected",
      "//evil.com",
      "/\\evil.com",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "evil.com",
      // `searchParams.get` ya decodifica una vez: lo que llega aquí sin "/"
      // inicial (`%2F%2Fevil.com` codificado dos veces) no es una ruta interna.
      "%2F%2Fevil.com",
      "",
      null,
      undefined,
    ]) {
      assert.equal(safeNext(value), "/", JSON.stringify(value));
    }
  });

  // Los navegadores y `new URL` quitan tabuladores y saltos de línea, así que
  // "/\t/evil.com" acaba siendo "//evil.com".
  it("rejects tabs and newlines that hide another domain", () => {
    for (const value of ["/\t/evil.com", "/\n/evil.com", "/\r/evil.com", "/\t\\evil.com"]) {
      assert.equal(safeNext(value), "/", JSON.stringify(value));
    }
  });

  // `new URL` resuelve "." y ".." (también codificados) y cambia "\\" por "/":
  // el pathname resultante puede empezar por "//" y ser otro dominio.
  it("rejects dot segments that normalise to another domain", () => {
    for (const value of [
      "/.//evil.com",
      "/a/..//evil.com",
      "/..//evil.com",
      "/./\\evil.com",
      "/%2e//evil.com",
      "/a/%2e%2e//evil.com",
      "/x/../\\evil.com",
    ]) {
      assert.equal(safeNext(value), "/", JSON.stringify(value));
    }
  });

  it("falls back instead of throwing on unparsable URLs", () => {
    assert.equal(safeNext("//["), "/");
    assert.equal(safeNext("/\\["), "/");
  });

  it("keeps encoded slashes inside an internal path on the same origin", () => {
    // `/%2F%2Fevil.com` es una ruta de este dominio, no `//evil.com`.
    const next = safeNext("/%2F%2Fevil.com");
    assert.equal(new URL(next, "https://app.test").origin, "https://app.test");
  });

  it("uses the given fallback", () => {
    assert.equal(safeNext("https://evil.com", "/auth/login"), "/auth/login");
  });
});
