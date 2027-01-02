import { generate } from "../../../lib/provider";
import { admit } from "../../../lib/limits.mjs";
import { runReview } from "../../../lib/rescue-review.mjs";
import model from "../../../public/models/tamper.json";
import { anomalyScore, forecast, freezePattern } from "../../../lib/analytics.mjs";
export const maxDuration = 60;
export async function POST(req: Request) {
  const release = admit(req, 3);
  if (!release) return new Response(null, { status: 429 });
  let streaming = false;
  try {
    const body = await req.json();
    if (!Array.isArray(body.entries) || !body.entries.length || body.entries.length > 400 || JSON.stringify(body).length > 120000)
      return new Response(null, { status: 400 });
    const rows = body.entries;
    const readings = rows.filter(r => r?.type === "reading" && Number.isFinite(r.value));
    const last = readings.at(-1), prior = readings.at(-2);
    const analytics = {
      forecast: forecast(rows),
      freezePattern: freezePattern(rows),
      tamper: last && prior ? {
        score: anomalyScore(model, [last.value, last.value - prior.value, rows.filter(r => r.type === "movement").length, rows.some(r => r.type === "lid" && r.value) ? 1 : 0, last.time - prior.time]),
        threshold: model.threshold, training: model.training
      } : null
    };
    if (req.headers.get("accept")?.includes("application/x-ndjson")) {
      streaming = true;
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          const emit = event => { if (req.signal.aborted) throw Error("Client disconnected"); controller.enqueue(encoder.encode(JSON.stringify(event) + "\n")); };
          try {
            const result = await runReview(body, generate, undefined, analytics, emit);
            emit({ kind: "result", result });
          } catch { if (!req.signal.aborted) emit({ kind: "error", message: "Evidence review interrupted; your saved case is unchanged." }); }
          finally { release(); try { controller.close(); } catch {} }
        }
      });
      return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
    }
    const result = await runReview(body, generate, undefined, analytics);
    return Response.json(result);
  } catch {
    return Response.json({ error: "Could not review this evidence. Check the input and try again." }, { status: 400 });
  } finally { if (!streaming) release(); }
}
