import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mayOpen } from "../lib/authorization.mjs";
const { instance } = await WebAssembly.instantiate(readFileSync("public/rules.wasm"));
test("browser and device opening policy agree for every combination of safety flags", () => {
  for (let mask = 0; mask < 512; mask++) {
    for (const inspection of [false, true]) {
      const expected = mask === (inspection ? 4 : 0);
      assert.equal(mayOpen(mask, inspection), expected);
      assert.equal(!!instance.exports.may_open(mask, +inspection), expected);
    }
  }
  assert.equal(mayOpen(NaN, true), false);
  assert.equal(mayOpen(4.5, true), false);
});
