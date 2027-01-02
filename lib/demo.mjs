import { mayOpen } from "./authorization.mjs";
export const names = ["Warm box", "Ice-cold box", "Chilled box"];
// 02:30–05:30, sampled every 30 seconds. First nonpositive reading at 03:14.
export const trips = [
  [
    [0, 4],
    [90, 5],
    [135, 8],
    [180, 18],
  ],
  [
    [0, 5],
    [30, 2],
    [44, 0],
    [65, -1.4],
    [90, -0.6],
    [110, 0],
    [180, 5],
  ],
  [
    [0, 4],
    [60, 5.2],
    [100, 4.8],
    [140, 5.6],
    [180, 4.2],
  ],
].map((points) =>
  Array.from({ length: 361 }, (_, i) => {
    const m = i / 2,
      j = Math.max(
        1,
        points.findIndex(([x]) => x >= m),
      ),
      [x, y] = points[j - 1],
      [a, b] = points[j];
    return Number((y + ((b - y) * (m - x)) / (a - x)).toFixed(2));
  }),
);
export const clock = (t) => new Date(t * 1000).toISOString().slice(11, 19);
export function evidence(rows) {
  const freeze = rows.find((r) => r.value <= 0);
  const row = freeze ?? rows.at(-1);
  return {
    seq: row.seq,
    time: clock(row.time),
    temperature: row.value,
    reason: freeze
      ? "Freezing threshold reached"
      : row.value > 8
        ? "Warm on arrival"
        : "Continuous refrigerated journey",
  };
}
const encode = (v) => new TextEncoder().encode(JSON.stringify(v));
const algorithm = { name: "ECDSA", hash: "SHA-256" };
export async function issue(key, shipment, tip, reason) {
  const data = {
    shipment,
    tip,
    reason: reason.trim(),
    expires: Date.now() + 60000,
    nonce: crypto.randomUUID(),
  };
  return {
    data,
    signature: Array.from(
      new Uint8Array(
        await crypto.subtle.sign(algorithm, key.privateKey, encode(data)),
      ),
    ),
  };
}
export async function redeem(publicKey, approval, shipment, tip, mask, used) {
  const { data, signature } = approval;
  if (
    !mayOpen(mask, true) ||
    !data.reason ||
    data.shipment !== shipment ||
    data.tip !== tip ||
    !(await crypto.subtle.verify(
      algorithm,
      publicKey,
      new Uint8Array(signature),
      encode(data),
    )) ||
    data.expires <= Date.now() ||
    used.has(data.nonce)
  )
    return false;
  used.add(data.nonce);
  return true;
}
