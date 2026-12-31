import { canonical } from "./canonical.mjs";
const bytes = (s) => new TextEncoder().encode(s);
const hex = (b) =>
  Array.from(new Uint8Array(b), (n) => n.toString(16).padStart(2, "0")).join(
    "",
  );
const unhex = (s) =>
  Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
const scheme = { name: "ECDSA", hash: "SHA-256" };
export const identity = () =>
  crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, [
    "sign",
    "verify",
  ]);
export async function sign(key, shipment, values) {
  const rows = [];
  for (const [i, value] of values.entries()) {
    const data = {
      version: 1,
      shipment,
      device_id: "browser",
      seq: i + 1,
      boot_id: 1,
      time: 9000 + i * 30,
      time_trust: "scenario",
      type: "reading",
      value,
      source: "simulated",
      prev_hash: rows.at(-1)?.hash ?? "0",
      detail: "",
    };
    const message = bytes(canonical(data));
    rows.push({
      ...data,
      hash: hex(await crypto.subtle.digest("SHA-256", message)),
      signature: hex(await crypto.subtle.sign(scheme, key.privateKey, message)),
    });
  }
  return rows;
}
export async function evaluate(judge, key, shipment, rows, count) {
  let mask = rows.length === count && count > 0 ? 0 : 64,
    bad = [],
    remaining = 28 * 86400;
  for (const [i, row] of rows.entries()) {
    const { hash, signature, ...data } = row,
      prior = rows[i - 1],
      message = bytes(canonical(data));
    const valid =
      data.shipment === shipment &&
      data.device_id === "browser" &&
      data.seq === i + 1 &&
      data.source === "simulated" &&
      data.type === "reading" &&
      data.time_trust === "scenario" &&
      data.boot_id === 1 &&
      data.prev_hash === (prior?.hash ?? "0") &&
      Number.isSafeInteger(data.time) &&
      Number.isFinite(data.value) &&
      hash === hex(await crypto.subtle.digest("SHA-256", message)) &&
      typeof signature === "string" &&
      /^[0-9a-f]{128}$/.test(signature) &&
      (await crypto.subtle.verify(
        scheme,
        key.publicKey,
        unhex(signature),
        message,
      ));
    if (!valid) bad.push(i + 1);
    const dt = i ? data.time - prior.time : 0;
    if (data.value > 8 || prior?.value > 8) remaining -= Math.max(0, dt);
    mask = judge(
      mask,
      Math.round(data.value * 100),
      dt,
      remaining,
      i === rows.length - 1,
      (valid ? 0 : 64) | (i && dt <= 0 ? 32 : 0),
    );
  }
  return { mask, bad };
}
export const status = (mask) =>
  mask & 1 ? "DO NOT USE" : mask ? "HOLD" : "WITHIN LABEL";
export function deadline(policy) {
  const match = policy.match(
    /[^.!?\n]*?\b(?:within|no later than|not later than|in under)\s+(\d+|one|two|three|a|an)\s+(hours?|days?)\b(?!\s+(?:before|of purchase))[^.!?\n]*/i,
  );
  return (
    match && {
      quote: match[0].trim(),
      hours:
        ({ one: 1, two: 2, three: 3, a: 1, an: 1 }[match[1].toLowerCase()] ??
          Number(match[1])) * (/^day/i.test(match[2]) ? 24 : 1),
    }
  );
}
