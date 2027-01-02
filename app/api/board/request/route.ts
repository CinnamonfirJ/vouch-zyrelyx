import {admit} from '../../../../lib/limits.mjs';
import { cloud, token, problem } from "../../../../lib/cloud.mjs";
import { readBoardRecord } from "../../../../lib/board-record.mjs";
export const maxDuration = 60;
export async function POST(req: Request) {
  const release=admit(req,5);if(!release)return new Response(null,{status:429});
  try {
    const { command, device_id, shipment } = await req.json();
    if (!["REQUEST_OPEN", "HOLD"].includes(command))
      return new Response(null, { status: 400 });
    const id = process.env.VOUCH_PUBLIC_DEVICE_ID;
    if (!id) return Response.json({ live: false });
    if (device_id !== id || typeof shipment !== "string" || !shipment.length) return new Response(null, { status: 409 });
    const devices = await cloud("devices?device_id=eq." + encodeURIComponent(id) + "&approved=eq.true");
    const snapshots = await cloud("board_snapshots?device_id=eq." + encodeURIComponent(id));
    if (!devices[0] || !snapshots[0]) return Response.json({ live: false });
    const before = readBoardRecord(snapshots[0].payload, devices[0].public_key, id, devices[0].source);
    if (!before.live || before.shipment !== shipment) return new Response(null, { status: 409 });
    // Bind the request to the shipment at the device as well as at the server.
    const nonce = shipment + ":" + token().slice(0, 32);
    await cloud("board_commands", {
      method: "POST",
      body: JSON.stringify({
        device_id: id,
        nonce,
        command,
        // The board independently evaluates this request. No override can be sent here.
        expires_at: new Date(Date.now() + 60000).toISOString(),
      }),
    });
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const rows = await cloud(
        "board_snapshots?device_id=eq." + encodeURIComponent(id),
      );
      if (rows[0]) {
        const answer = readBoardRecord(rows[0].payload, devices[0].public_key, id, devices[0].source);
        if (answer.nonce === nonce && answer.shipment === shipment) return Response.json(answer);
      }
    }
    return Response.json({ live: false, pending: true, nonce });
  } catch (e) {
    return problem(e);
  }finally{release()}
}
