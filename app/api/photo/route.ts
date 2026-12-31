import { admit } from "../../../lib/limits.mjs";
export const maxDuration = 60;
import { createWorker } from "tesseract.js";
import path from "node:path";
export async function POST(req: Request) {
  if (
    !/^image\/(png|jpeg|webp)$/.test(req.headers.get("content-type") || "") ||
    Number(req.headers.get("content-length")) > 4000000
  )
    return new Response(null, { status: 400 });
  const bytes = Buffer.from(await req.arrayBuffer());
  if (bytes.length > 4000000) return new Response(null, { status: 413 });
  const release = admit(req, 5);
  if (!release)
    return Response.json(
      { error: "Please wait before uploading another photo." },
      { status: 429 },
    );
  let worker;
  try {
    worker = await createWorker("eng", 1, {
      langPath: path.join(
        process.cwd(),
        "node_modules/@tesseract.js-data/eng/4.0.0_best_int",
      ),
      cacheMethod: "none",
    });
    const { data } = await worker.recognize(bytes);
    return Response.json({
      text: data.text.slice(0, 800),
      confidence: data.confidence,
    });
  } finally {
    if (worker) await worker.terminate();
    release();
  }
}
