import { cloud, digest, verifyPoint, problem } from "../../../../lib/cloud.mjs";
export async function POST(req: Request) {
  try {
    const { payload, signature, public_key } = await req.json(),
      data = JSON.parse(payload);
    if (
      typeof payload !== "string" ||
      payload.length > 2000 ||
      !/^vch_[0-9a-f]{12}$/.test(data.device_id) ||
      !verifyPoint(public_key, payload, signature) ||
      (!Number.isFinite(data.time) || Math.abs(data.time * 1000 - Date.now()) > 90000)
    )
      return new Response(null, { status: 400 });
    const devices = await cloud(
      "devices?device_id=eq." + data.device_id + "&approved=eq.true",
    );
    const d = devices[0];
    if (
      !d ||
      d.public_key !== public_key ||
      d.source!==data.source ||
      digest(
        (req.headers.get("authorization") || "").replace("Bearer ", ""),
      ) !== d.token_hash
    )
      return new Response(null, { status: 403 });
    const update = {
      device_id: d.device_id,
      payload: { payload, signature, public_key },
      received_at: new Date().toISOString(),
    };
    await cloud("board_snapshots?on_conflict=device_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify(update),
    });
    const pending = await cloud(
      "board_commands?device_id=eq." +
        d.device_id +
        "&completed=eq.false&expires_at=gt." +
        encodeURIComponent(new Date().toISOString()) +
        "&order=created_at.asc&limit=1",
    );
    if (data.nonce && data.nonce !== "relay")
      await cloud(
        "board_commands?nonce=eq." +
          data.nonce +
          "&device_id=eq." +
          d.device_id,
        { method: "PATCH", body: JSON.stringify({ completed: true }) },
      );
    return Response.json({
      command: pending[0]?.command || null,
      nonce: pending[0]?.nonce || null,
    });
  } catch (e) {
    return problem(e);
  }
}
