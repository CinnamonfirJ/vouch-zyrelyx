import {admit} from '../../../../lib/limits.mjs';
import { cloud, token, problem } from "../../../../lib/cloud.mjs";
export const maxDuration = 60;
export async function POST(req: Request) {
  const release=admit(req,5);if(!release)return new Response(null,{status:429});
  try {
    const { command } = await req.json();
    if (!["REQUEST_OPEN", "HOLD"].includes(command))
      return new Response(null, { status: 400 });
    const id = process.env.VOUCH_PUBLIC_DEVICE_ID;
    if (!id) return Response.json({ live: false });
    const nonce = token().slice(0, 32);
    await cloud("board_commands", {
      method: "POST",
      body: JSON.stringify({
        device_id: id,
        nonce,
        command,
        expires_at: new Date(Date.now() + 60000).toISOString(),
      }),
    });
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const rows = await cloud(
        "board_snapshots?device_id=eq." + encodeURIComponent(id),
      );
      if (rows[0] && JSON.parse(rows[0].payload.payload).nonce === nonce)
        return Response.json({ live: true, record: rows[0].payload });
    }
    return Response.json({ live: false, pending: true, nonce });
  } catch (e) {
    return problem(e);
  }finally{release()}
}
