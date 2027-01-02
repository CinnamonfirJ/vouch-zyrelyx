import test from "node:test";
import assert from "node:assert/strict";
import { readReview } from "../lib/review-stream.mjs";
function stream(text) {
  const bytes = new TextEncoder().encode(text);
  return new Response(new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += 3) c.enqueue(bytes.slice(i, i + 3)); c.close(); } }), { headers: { "Content-Type": "application/x-ndjson" } });
}
test("streaming keeps partial UTF-8 and partial lines and requires a final result", async () => {
  const seen = [];
  const result = await readReview(stream('{"kind":"tool","tool":"check_deadline","result":"24h ✓"}\n{"kind":"result","result":{"claim":"Review requested"}}'), e => seen.push(e));
  assert.equal(result.claim, "Review requested");
  assert.equal(seen[0].result, "24h ✓");
  await assert.rejects(readReview(stream('{"kind":"tool"}\n')), /interrupted/);
  await assert.rejects(readReview(stream('{"kind":"error","message":"Stopped"}\n')), /Stopped/);
});
