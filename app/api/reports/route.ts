import {
  cloud,
  digest,
  token,
  problem,
  pharmacist,
  verifyPoint,
} from "../../../lib/cloud.mjs";
export async function POST(req: Request) {
  try {
    if (Number(req.headers.get("content-length")) > 2800000)
      return new Response(null, { status: 413 });
    const body = await req.json();
    if (body.action === "create") {
      if (!body.payload || JSON.stringify(body.payload).length > 2500000)
        return new Response(null, { status: 400 });
      const read = token(),
        manage = token(),
        expires = new Date(Date.now() + 7 * 86400000).toISOString();
      const result = await cloud("reports", {
        method: "POST",
        body: JSON.stringify({
          read_hash: digest(read),
          manage_hash: digest(manage),
          expires_at: expires,
          payload: body.payload,
        }),
      });
      return Response.json({ id: result[0].id, read, manage, expires });
    }
    if (!/^[a-f0-9]{64}$/.test(body.read || ""))
      return new Response(null, { status: 400 });
    const reports = await cloud(
      "reports?read_hash=eq." +
        digest(body.read) +
        "&revoked=eq.false&expires_at=gt." +
        encodeURIComponent(new Date().toISOString()),
    );
    if (!reports.length) return new Response(null, { status: 404 });
    const report = reports[0];
    if (body.action === "revoke") {
      if (digest(body.manage || "") !== report.manage_hash)
        return new Response(null, { status: 403 });
      await cloud("reports?id=eq." + report.id, {
        method: "PATCH",
        body: JSON.stringify({ revoked: true }),
      });
      return Response.json({ ok: true });
    }
    if (body.action === "decision") {
      const ph = await pharmacist(req);
      const { payload, signature } = body.decision || {};
      if (
        typeof payload !== "string" ||
        payload.length > 1500 ||
        !verifyPoint(ph.public_key, payload, signature)
      )
        return new Response(null, { status: 400 });
      const decision = JSON.parse(payload);
      if (
        decision.report_id !== report.id ||
        !["hold", "inspection", "replacement", "cleared"].includes(
          decision.action,
        ) ||
        typeof decision.reason !== "string" ||
        decision.reason.length < 3 ||
        decision.expires <= Date.now() ||
        decision.expires > Date.now() + 900000
      )
        return new Response(null, { status: 400 });
      if (body.override) {
        const box = report.payload.box;
        const fields = body.override.payload.split("|");
        if (
          decision.action !== "inspection" ||
          !box ||
          fields.length !== 7 ||
          fields[0] !== "VOUCH_OVERRIDE" ||
          fields[1] !== box.device_id ||
          fields[2] !== box.shipment ||
          fields[3] !== box.tip ||
          Number(fields[4]) * 1000 <= Date.now() ||
          Number(fields[4]) * 1000 > Date.now() + 900000 ||
          !verifyPoint(
            ph.public_key,
            body.override.payload,
            body.override.signature,
          )
        )
          return new Response(null, { status: 400 });
      }
      const signed = {
        payload,
        signature,
        point: ph.public_key,
        override: body.override || null,
      };
      await cloud("reports?id=eq." + report.id, {
        method: "PATCH",
        body: JSON.stringify({ decision: signed }),
      });
      return Response.json({ ok: true });
    }
    return Response.json({
      id: report.id,
      payload: report.payload,
      decision: report.decision,
      expires: report.expires_at,
    });
  } catch (e) {
    return problem(e);
  }
}
