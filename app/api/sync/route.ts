import {
  cloud,
  digest,
  token,
  verifyEntry,
  problem,
} from "../../../lib/cloud.mjs";
export async function POST(req: Request) {
  try {
    const b = await req.json();
    if (
      !Array.isArray(b.entries) ||
      !b.entries.length ||
      b.entries.length > 20 ||
      JSON.stringify(b).length > 50000 ||
      !/^04[0-9a-f]{128}$/.test(b.point) ||
      !/^phone_[0-9a-f]{12}$/.test(b.device_id) ||
      b.device_id !== "phone_" + b.point.slice(-12) ||
      !/^[a-zA-Z0-9-]{8,64}$/.test(b.shipment)
    )
      return new Response(null, { status: 400 });
    if (
      b.entries.some(
        (r) =>
          r.device_id !== b.device_id ||
          r.shipment !== b.shipment ||
          !["reported", "estimated"].includes(r.source) ||
          !verifyEntry(b.point, r),
      )
    )
      return new Response(null, { status: 400 });
    const devices = await cloud("devices?device_id=eq." + b.device_id);
    let issued;
    if (!devices.length) {
      issued = token();
      await cloud("devices", {
        method: "POST",
        body: JSON.stringify({
          device_id: b.device_id,
          public_key: b.point,
          token_hash: digest(issued),
          source: "reported",
          approved: true,
        }),
      });
    } else if (
      devices[0].public_key !== b.point ||
      digest(
        (req.headers.get("authorization") || "").replace("Bearer ", ""),
      ) !== devices[0].token_hash
    )
      return new Response(null, { status: 403 });
    const total = await cloud("rpc/append_vouch_entries", {
      method: "POST",
      body: JSON.stringify({
        p_device: b.device_id,
        p_shipment: b.shipment,
        p_entries: b.entries,
      }),
    });
    return Response.json({ total, token: issued });
  } catch (e) {
    return problem(e);
  }
}
