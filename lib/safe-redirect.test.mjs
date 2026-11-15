// Usa node:test (y .mjs, para que tsc no lo revise) porque Vitest aún no
// está en develop (issue #3). Ejecutar: node --test lib/safe-redirect.test.mjs
// Cuando llegue Vitest, pasarlo a .test.ts y cambiar los imports.
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { safeNext } from "./safe-redirect.ts";

describe("safeNext", () => {
  it("keeps internal paths", () => {
    assert.equal(safeNext("/cart"), "/cart");
    assert.equal(safeNext("/orders/1?x=1"), "/orders/1?x=1");
  });

  it("rejects other domains and falls back", () => {
    for (const value of ["https://evil.com", "//evil.com", "/\\evil.com", "evil.com", "", null]) {
      assert.equal(safeNext(value), "/");
    }
    assert.equal(safeNext("https://evil.com", "/login"), "/login");
  });
});
