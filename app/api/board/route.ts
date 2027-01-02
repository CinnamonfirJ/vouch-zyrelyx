import { cloud, verifyPoint } from "../../../lib/cloud.mjs";
import { readBoardRecord } from "../../../lib/board-record.mjs";
import { randomBytes, createPublicKey, verify } from "node:crypto";
export const dynamic = "force-dynamic";
export async function GET() {
  const publicId = process.env.VOUCH_PUBLIC_DEVICE_ID;
  if (publicId) {
    try {
      const devices = await cloud("devices?device_id=eq." + encodeURIComponent(publicId) + "&approved=eq.true");
      const snapshots = await cloud("board_snapshots?device_id=eq." + encodeURIComponent(publicId));
      if (!devices[0] || !snapshots[0]) return Response.json({ live: false });
      return Response.json(readBoardRecord(snapshots[0].payload, devices[0].public_key, publicId, devices[0].source));
    } catch { return Response.json({ live: false }); }
  }
  const host = process.env.VOUCH_BOARD_HOST,
    point = process.env.VOUCH_BOARD_KEY;
  if (!host || !point) return Response.json({ live: false });
  try {
    const nonce = randomBytes(16).toString("hex");
    const res = await fetch("http://" + host + "/decision?nonce=" + nonce, {
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
      redirect: "error",
    });
    const line = await res.text();
    const [challenge, id, seq, t, mask, tip, source, sig] = line.split(",");
    const key = createPublicKey({
      format: "jwk",
      key: {
        kty: "EC",
        crv: "P-256",
        x: Buffer.from(point.slice(2, 66), "hex").toString("base64url"),
        y: Buffer.from(point.slice(66), "hex").toString("base64url"),
      },
    });
    if (
      !res.ok ||
      challenge !== nonce ||
      source !== "simulated" ||
      !/^\d+$/.test(mask) ||
      !/^04[0-9a-f]{128}$/.test(point) ||
      !verify(
        "sha256",
        Buffer.from(line.slice(0, line.lastIndexOf(","))),
        key,
        Buffer.from(sig, "hex"),
      )
    )
      throw Error();
    return Response.json({
      live: true,
      id,
      seq,
      temp: Number(mask) & 256 ? null : Number(t) / 100,
      mask: Number(mask),
      tip,
      source,
      sig,
      line,
      at: Date.now(),
    });
  } catch {
    return Response.json({ live: false });
  }
}
