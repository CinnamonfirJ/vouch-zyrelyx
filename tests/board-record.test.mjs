import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { readBoardRecord } from "../lib/board-record.mjs";
test("public board status verifies the registered identity, units, source and freshness", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const { x, y } = publicKey.export({ format: "jwk" });
  const point = "04" + Buffer.from(x, "base64url").toString("hex") + Buffer.from(y, "base64url").toString("hex");
  const payload = JSON.stringify({ device_id: "vch_123456789abc", shipment: "trip-1234", seq: 8, temperature: 420, mask: 0, time: 1800000000, source: "measured", opened: false, nonce: "relay" });
  const record = { payload, public_key: point, signature: sign("sha256", Buffer.from(payload), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("hex") };
  const read = (r = record, at = 1800000000000) => readBoardRecord(r, point, "vch_123456789abc", "measured", at);
  assert.equal(read().temp, 4.2);
  assert.equal(read().live, true);
  assert.equal(read(record, 1800000100000).live, false);
  assert.throws(() => read({ ...record, payload: payload.replace('"mask":0', '"mask":1') }));
  assert.throws(() => readBoardRecord(record, point, "another-box", "measured", 1800000000000));
  assert.throws(() => readBoardRecord(record, point, "vch_123456789abc", "simulated", 1800000000000));
});
