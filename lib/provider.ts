import { getVercelOidcToken } from "@vercel/oidc";
import { openai } from "./openai.mjs";
export async function generate(
  system: string,
  data: any,
  schema: any,
  localOnly = false,
) {
  const messages = [
    { role: "system", content: system },
    { role: "user", content: JSON.stringify(data) },
  ];
  if (process.env.VERCEL) {
    if (process.env.OPENAI_API_KEY) return openai(messages, schema, true);
    return openai(
      messages,
      schema,
      true,
      undefined,
      fetch,
      await getVercelOidcToken(),
    );
  }
  if (process.env.OPENAI_API_KEY && !localOnly)
    return openai(messages, schema, true);
  const r = await fetch("http://127.0.0.1:11434/api/chat", {
    method: "POST",
    signal: AbortSignal.timeout(90000),
    body: JSON.stringify({
      model: process.env.VOUCH_MODEL || "qwen2.5-3b-local:latest",
      stream: false,
      format: schema,
      options: { num_predict: 350, temperature: 0 },
      messages,
    }),
  });
  if (!r.ok) throw Error("Provider unavailable");
  return r.json();
}
