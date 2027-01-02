import { verifyPoint } from "./cloud.mjs";
export function readBoardRecord(record, point, id, source, now = Date.now()) {
  if (!record || record.public_key !== point || !verifyPoint(point, record.payload, record.signature)) throw Error("Unverified board response");
  const d = JSON.parse(record.payload);
  if (d.device_id !== id || d.source !== source || !["measured", "simulated"].includes(d.source) ||
      !Number.isSafeInteger(d.mask) || d.mask < 0 || d.mask > 511 || !Number.isSafeInteger(d.seq) || d.seq < 0 ||
      !Number.isFinite(d.time) || !Number.isFinite(d.temperature) || typeof d.shipment !== "string") throw Error("Invalid board response");
  return { live: Math.abs(now - d.time * 1000) < 90000, verified: true, id, shipment: d.shipment, seq: d.seq,
    temp: d.mask & (128 | 256) ? null : d.temperature / 100, mask: d.mask, tip: d.tip, source: d.source,
    sig: record.signature, line: record.payload, at: d.time * 1000, opened: d.opened === true, nonce: d.nonce };
}
