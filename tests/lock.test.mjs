import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { identity, sign, evaluate, status, deadline } from "../lib/log.mjs";
const {
  instance: {
    exports: { judge },
  },
} = await WebAssembly.instantiate(readFileSync("public/rules.wasm"));
const key = await identity(),
  id = "demo";
const check = (rows, count = rows.length) =>
  evaluate(judge, key, id, rows, count);
test("A signed demo can pass only with an intact record", async () => {
  const rows = await sign(key, id, [2, 4, 8]);
  assert.equal((await check(rows)).mask, 0);
  assert.equal((await check(rows.slice(0, 2), 3)).mask, 64);
  assert.equal((await check([])).mask, 64);
  assert.equal((await check(await sign(key, "old", [4]))).mask, 64);
  assert.equal((await check(await sign(await identity(), id, [4]))).mask, 64);
  rows[1].value = 6;
  assert.deepEqual((await check(rows)).bad, [2]);
});
test("Frozen dominates missing data across 100 requests", async () => {
  const rows = await sign(key, id, [4, 2, -1.4, -1.2, -0.4, 2, 4, 5]);
  for (let i = 0; i < 100; i++)
    assert.equal(status((await check(rows)).mask), "DO NOT USE");
  rows.splice(1, 1);
  const result = await check(rows, 8);
  assert.ok(result.mask & 64);
  assert.equal(status(result.mask), "DO NOT USE");
});
test("Boundaries, faults, lost clock and warm delivery", () => {
  for (const [t, dt, left, arrival, flags, expected] of [
    [0, 300, 1, 0, 0, 33],
    [199, 30, 1, 0, 0, 2],
    [3001, 30, 1, 0, 0, 2],
    [801, 30, 1, 1, 0, 4],
    [800, 120, 1, 1, 0, 0],
    [400, 121, 1, 0, 0, 32],
    [400, -1, 1, 0, 0, 32],
    [400, 30, 0, 0, 0, 8],
    [400, 30, 1, 0, 16, 16],
    [-12700, 30, 1, 0, 0, 128],
    [8500, 30, 1, 0, 0, 128],
  ])
    assert.equal(judge(0, t, dt, left, arrival, flags), expected);
});
test("Only explicit seller windows", () => {
  assert.equal(deadline("Report within 24 hours.").hours, 24);
  assert.equal(deadline("Contact us promptly"), null);
});
