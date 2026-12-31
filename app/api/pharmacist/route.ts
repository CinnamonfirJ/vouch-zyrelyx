import { cloud, user, problem } from "../../../lib/cloud.mjs";
export async function POST(req: Request) {
  try {
    const auth = await user(req),
      { point } = await req.json();
    if (!/^04[0-9a-f]{128}$/.test(point))
      return new Response(null, { status: 400 });
    const prior = await cloud(
      "pharmacists?auth_uid=eq." + encodeURIComponent(auth.id),
    );
    if (prior.length)
      return Response.json({
        approved: prior[0].approved,
        point: prior[0].public_key,
      });
    await cloud("pharmacists", {
      method: "POST",
      body: JSON.stringify({ auth_uid: auth.id, public_key: point }),
    });
    return Response.json({ approved: false, point });
  } catch (e) {
    return problem(e);
  }
}
