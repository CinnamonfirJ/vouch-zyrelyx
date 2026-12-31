import { createWorker } from "tesseract.js";
import path from "node:path";
export async function POST(req: Request) {
  if (
    !/^image\/(png|jpeg|webp)$/.test(req.headers.get("content-type") || "") ||
    Number(req.headers.get("content-length")) > 6000000
  )
    return new Response(null, { status: 400 });
  const bytes = Buffer.from(await req.arrayBuffer());
  if (bytes.length > 6000000) return new Response(null, { status: 413 });
  const worker = await createWorker("eng", 1, {
    langPath: path.join(
      process.cwd(),
      "node_modules/@tesseract.js-data/eng/4.0.0_best_int",
    ),
    cacheMethod: "none",
  });
  try {
    const { data } = await worker.recognize(bytes);
    return Response.json({
      text: data.text.slice(0, 800),
      confidence: data.confidence,
    });
  } finally {
    await worker.terminate();
  }
}
