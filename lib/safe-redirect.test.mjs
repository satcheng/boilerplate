// Usa node:test (y .mjs, para que tsc no lo revise) porque Vitest aún no
// está en develop (issue #3). Ejecutar: node --test lib/safe-redirect.test.mjs
// Cuando llegue Vitest, pasarlo a .test.ts y cambiar los imports.
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { safeNext } from "./safe-redirect.ts";

const INTERNAL = ["/", "/protected", "/orders/1?x=1&y=2", "/account#billing"];

const OTHER_DOMAINS = [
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
];

// Los navegadores y `new URL` quitan tabuladores y saltos de línea, así que
// "/\t/evil.com" acaba siendo "//evil.com".
const TABS_AND_NEWLINES = ["/\t/evil.com", "/\n/evil.com", "/\r/evil.com", "/\t\\evil.com"];

// `new URL` resuelve "." y ".." (también codificados) y cambia "\\" por "/":
// el pathname resultante puede empezar por "//" y ser otro dominio.
const DOT_SEGMENTS = [
  "/.//evil.com",
  "/a/..//evil.com",
  "/..//evil.com",
  "/./\\evil.com",
  "/%2e//evil.com",
  "/a/%2e%2e//evil.com",
  "/x/../\\evil.com",
];

const UNPARSABLE = ["//[", "/\\["];

// `/%2F%2Fevil.com` es una ruta de este dominio, no `//evil.com`.
const ENCODED_SLASHES = "/%2F%2Fevil.com";

describe("safeNext", () => {
  it("keeps internal paths, with query and hash", () => {
    for (const value of INTERNAL) {
      assert.equal(safeNext(value), value);
    }
  });

  it("rejects other domains and falls back", () => {
    for (const value of OTHER_DOMAINS) {
      assert.equal(safeNext(value), "/", JSON.stringify(value));
    }
  });

  it("rejects tabs and newlines that hide another domain", () => {
    for (const value of TABS_AND_NEWLINES) {
      assert.equal(safeNext(value), "/", JSON.stringify(value));
    }
  });

  it("rejects dot segments that normalise to another domain", () => {
    for (const value of DOT_SEGMENTS) {
      assert.equal(safeNext(value), "/", JSON.stringify(value));
    }
  });

  it("falls back instead of throwing on unparsable URLs", () => {
    for (const value of UNPARSABLE) {
      assert.equal(safeNext(value), "/", JSON.stringify(value));
    }
  });

  it("keeps encoded slashes inside an internal path on the same origin", () => {
    const next = safeNext(ENCODED_SLASHES);
    assert.equal(new URL(next, "https://app.test").origin, "https://app.test");
  });

  // Propiedad general: lo que devuelva safeNext, resuelto como lo haría el
  // navegador, nunca sale del dominio propio.
  it("always returns something that stays on the same origin", () => {
    for (const value of [
      ...INTERNAL,
      ...OTHER_DOMAINS,
      ...TABS_AND_NEWLINES,
      ...DOT_SEGMENTS,
      ...UNPARSABLE,
      ENCODED_SLASHES,
    ]) {
      const next = safeNext(value);
      assert.equal(new URL(next, "https://app.test").origin, "https://app.test", JSON.stringify(value));
    }
  });

  it("uses the given fallback", () => {
    assert.equal(safeNext("https://evil.com", "/auth/login"), "/auth/login");
  });
});
