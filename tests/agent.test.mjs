import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openai } from "../lib/openai.mjs";
import { issue, redeem, evidence, trips } from "../lib/demo.mjs";
import { identity, sign, deadline } from "../lib/log.mjs";
test("Reserve and reconcile API costs before admitting another request", async () => {
  const dir = mkdtempSync(join(tmpdir(), "vouch-"));
  process.env.VOUCH_BUDGET_USD = "0.012";
  let count = 0;
  const send = async (url, { body }) => {
    count++;
    assert.equal(JSON.parse(body).model, "gpt-5.4-mini");
    return Response.json({
      usage: { input_tokens: 500, output_tokens: 100 },
      output: [
        { type: "message", content: [{ type: "output_text", text: "{}" }] },
      ],
    });
  };
  await openai([], {}, false, dir, send);
  assert.equal(
    readFileSync(join(dir, "usage.txt"), "utf8")
      .trim()
      .split("\n")
      .reduce((x, y) => x + Number(y), 0),
    825,
  );
  await assert.rejects(openai([], {}, false, dir, send), /budget/);
  assert.equal(count, 1);
});
test("Demo review rejects replay, wrong trip, wrong key and freeze", async () => {
  const k = await identity(),
    used = new Set(),
    approval = await issue(k, "trip", "tip", "inspection");
  const check = (key, id, mask) => redeem(key, approval, id, "tip", mask, used);
  assert.equal(await check(k.publicKey, "trip", 1), false);
  assert.equal(await check(k.publicKey, "other", 4), false);
  assert.equal(await check((await identity()).publicKey, "trip", 4), false);
  assert.equal(await check(k.publicKey, "trip", 4), true);
  assert.equal(await check(k.publicKey, "trip", 4), false);
});
test("Time of first freezing threshold and plain-language deadline", async () => {
  assert.equal(
    evidence(await sign(await identity(), "cold", trips[1])).time,
    "03:14:00",
  );
  assert.equal(
    deadline("No later than one day after it was dropped off").hours,
    24,
  );
});
