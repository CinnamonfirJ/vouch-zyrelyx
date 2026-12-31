import { canonical } from "./canonical.mjs";
export { canonical } from "./canonical.mjs";
export const hex = (b) =>
  Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join(
    "",
  );
export const bytes = (s) => new TextEncoder().encode(s);
export const unhex = (s) =>
  Uint8Array.from(s.match(/../g) || [], (x) => parseInt(x, 16));

export async function publicPoint(key) {
  return hex(await crypto.subtle.exportKey("raw", key.publicKey));
}
export async function importPoint(point) {
  if (!/^04[0-9a-f]{128}$/i.test(point)) throw Error("Invalid P-256 identity");
  return crypto.subtle.importKey(
    "raw",
    unhex(point),
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["verify"],
  );
}
export async function appendSigned(key, prior, data) {
  const row = {
    version: 1,
    ...data,
    seq: (prior?.seq || 0) + 1,
    prev_hash: prior?.hash || "0",
  };
  const raw = bytes(canonical(row));
  return {
    ...row,
    hash: hex(await crypto.subtle.digest("SHA-256", raw)),
    signature: hex(
      await crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        key.privateKey,
        raw,
      ),
    ),
  };
}
export async function verifyJourney(rows, point, shipment, expected) {
  const key = await importPoint(point),
    errors = [];
  if (!rows.length || rows.length !== expected)
    errors.push({ seq: 0, reason: "Missing entries" });
  let last = null;
  for (const row of rows) {
    let ok = false;
    try {
      const raw = bytes(canonical(row));
      ok =
        row.version === 1 &&
        row.device_id === rows[0].device_id &&
        row.shipment === shipment &&
        row.seq === (last?.seq || 0) + 1 &&
        row.prev_hash === (last?.hash || "0") &&
        row.hash === hex(await crypto.subtle.digest("SHA-256", raw)) &&
        (await crypto.subtle.verify(
          { name: "ECDSA", hash: "SHA-256" },
          key,
          unhex(row.signature),
          raw,
        ));
    } catch {}
    if (!ok)
      errors.push({
        seq: row.seq,
        reason: "Invalid chain, identity or signature",
      });
    if (row.time_trust === "unknown" || (last && row.boot_id !== last.boot_id))
      errors.push({ seq: row.seq, reason: "Unknown time or restart" });
    if (last && (row.time - last.time > 120 || row.time < last.time))
      errors.push({ seq: row.seq, reason: "Time gap or reversal" });
    last = row;
  }
  return { valid: !errors.length, errors };
}
export async function evaluateJourney(
  judge,
  rows,
  point,
  shipment,
  expected,
  budgetSeconds = 28 * 86400,
  allowDemo = false,
) {
  const check = await verifyJourney(rows, point, shipment, expected);
  let mask = check.valid ? 0 : 64,
    remaining = budgetSeconds,
    last = null;
  for (const row of rows) {
    let flags = 0;
    if (row.source !== "measured" && !(allowDemo && row.source === "simulated"))
      flags |= 256;
    if (["gap", "manual_release"].includes(row.type)) flags |= 32;
    if (["hold", "lid", "movement", "light"].includes(row.type) && row.value)
      flags |= 16;
    if (row.type === "sensor_fault") flags |= 128;
    if (row.type === "reading" && Number.isFinite(row.value)) {
      const dt = last ? row.time - last.time : 0;
      if (last && (last.value > 8 || row.value > 8))
        remaining -= Math.max(0, dt);
      mask = judge(mask, Math.round(row.value * 100), dt, remaining, 0, flags);
      last = row;
    } else mask |= flags;
  }
  if (!last) mask |= 256;
  else mask = judge(mask, Math.round(last.value * 100), 0, remaining, 1, 0);
  return { ...check, mask, remaining };
}
export async function persistentIdentity(load, save) {
  let key = await load("device-key");
  if (!key) {
    key = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign", "verify"],
    );
    await save("device-key", key);
  }
  return key;
}
