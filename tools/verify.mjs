import { createHash, createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";

// Pin both values independently from the USB boot banner and the live session.
export function checkBench(csv, point, shipment, expectedCount) {
  if (
    !/^04[0-9a-f]{128}$/.test(point) ||
    !shipment ||
    !Number.isSafeInteger(expectedCount) ||
    expectedCount < 1
  )
    throw Error("Missing trusted key, shipment or length");
  const coordinate = (s) => Buffer.from(s, "hex").toString("base64url");
  const key = createPublicKey({
    format: "jwk",
    key: {
      kty: "EC",
      crv: "P-256",
      x: coordinate(point.slice(2, 66)),
      y: coordinate(point.slice(66)),
    },
  });
  let tip = "0",
    count = 0,
    boot;
  for (const line of csv.split(/\r?\n/)) {
    if (!line.startsWith(shipment + ",")) continue;
    const fields = line.split(",");
    const [id, b, seq, time, source, type, value, mask, prev, hash, signature] =
      fields;
    const bytes = Buffer.from(fields.slice(0, 9).join(","));
    count++;
    if (count === 1) boot = b;
    if (
      fields.length !== 11 ||
      b !== boot ||
      seq !== String(count) ||
      source !== "simulated" ||
      (count === 1 && type !== "start") ||
      prev !== tip ||
      createHash("sha256").update(bytes).digest("hex") !== hash ||
      !/^(?:[0-9a-f]{2})+$/.test(signature) ||
      !verify("sha256", bytes, key, Buffer.from(signature, "hex"))
    )
      throw Error("Invalid evidence at entry " + count);
    tip = hash;
  }
  if (count !== expectedCount)
    throw Error("Expected " + expectedCount + " entries, received " + count);
  return count;
}
if (import.meta.main) {
  const [file, point, id, n] = process.argv.slice(2);
  console.log(
    checkBench(readFileSync(file, "utf8"), point, id, Number(n)),
    "signed simulated events verified",
  );
}
