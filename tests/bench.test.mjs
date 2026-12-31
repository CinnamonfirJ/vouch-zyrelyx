import { generateKeyPairSync, sign, createHash } from "node:crypto";
import { checkBench } from "../tools/verify.mjs";
import test from "node:test";
import assert from "node:assert/strict";
test("USB format verifies signed records and rejects edits and incomplete exports", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const { x, y } = publicKey.export({ format: "jwk" });
  const point =
    "04" +
    [x, y].map((v) => Buffer.from(v, "base64url").toString("hex")).join("");
  let tip = "0";
  const csv = ["start", "reading"]
    .map((type, i) => {
      const row = [
        "demo",
        1,
        i + 1,
        i * 30,
        "simulated",
        type,
        400,
        0,
        tip,
      ].join(",");
      tip = createHash("sha256").update(row).digest("hex");
      return [
        row,
        tip,
        sign("sha256", Buffer.from(row), privateKey).toString("hex"),
      ].join(",");
    })
    .join("\n");
  assert.equal(checkBench(csv, point, "demo", 2), 2);
  assert.throws(
    () =>
      checkBench(csv.replace("reading,400", "reading,200"), point, "demo", 2),
    /entry 2/,
  );
  assert.throws(() => checkBench(csv, point, "demo", 3), /Expected/);
});
