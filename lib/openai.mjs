import { configured, cloud } from "./cloud.mjs";
import {
  mkdirSync,
  readFileSync,
  appendFileSync,
  openSync,
  closeSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
export const price = (input, output) => Math.ceil(input * 0.75 + output * 4.5); // microdollars
function debit(amount, dir, limit) {
  mkdirSync(dir, { recursive: true });
  const lock = join(dir, "budget.lock"),
    log = join(dir, "usage.txt");
  const fd = openSync(lock, "wx");
  try {
    appendFileSync(log, "");
    const spent = readFileSync(log, "utf8")
      .split("\n")
      .reduce((sum, line) => sum + Number(line), 0);
    if (
      !Number.isFinite(limit) ||
      !Number.isFinite(spent) ||
      spent + amount > limit
    )
      throw Error("Local API budget reached");
    appendFileSync(log, String(amount) + "\n");
  } finally {
    closeSync(fd);
    unlinkSync(lock);
  }
}
export async function openai(
  messages,
  schema,
  rescue,
  dir = process.env.VERCEL ? join(tmpdir(), "vouch") : ".vouch",
  request = fetch,
  gatewayToken = "",
  timeoutMs = 22000,
) {
  const model = "gpt-5.4-mini",
    start = Date.now();
  const budget = Number(process.env.VOUCH_BUDGET_USD ?? 1) * 1e6;
  const body = JSON.stringify({
    model: gatewayToken ? "openai/" + model : model,
    store: false,
    reasoning: { effort: "none" },
    max_output_tokens: rescue ? 450 : 160,
    input: messages,
    text: {
      format: { type: "json_schema", name: "vouch", strict: true, schema },
    },
  });
  if (Buffer.byteLength(body) > 16000) throw Error("Evidence context too large");
  // Reserve before dispatch. Keep the reservation if usage is unknown.
  const reserve = 12000;
  const charge = async (amount) => {
    if (configured() && process.env.VERCEL) {
      const ok = await cloud("rpc/reserve_vouch_budget", {
        method: "POST",
        signal: AbortSignal.timeout(Math.min(timeoutMs, 8000)),
        body: JSON.stringify({
          bucket: "openai-feedback-v1",
          delta: amount,
          limit_micro: budget,
        }),
      });
      if (!ok) throw Error("API budget reached");
    } else debit(amount, dir, budget);
  };
  await charge(reserve);
  const response = await request(
    gatewayToken
      ? "https://ai-gateway.vercel.sh/v1/responses"
      : "https://api.openai.com/v1/responses",
    {
      method: "POST",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Authorization: "Bearer " + (gatewayToken || process.env.OPENAI_API_KEY),
        "Content-Type": "application/json",
      },
      body,
    },
  );
  if (!response.ok) {
    if ([400, 401, 403, 404, 429].includes(response.status))
      await charge(-reserve);
    throw Error("Provider unavailable");
  }
  const data = await response.json();
  const cost = price(data.usage.input_tokens, data.usage.output_tokens);
  if (Number.isSafeInteger(cost) && cost >= 0) await charge(cost - reserve);
  const content = data.output
    .find((x) => x.type === "message")
    .content.find((x) => x.type === "output_text").text;
  return {
    model: gatewayToken ? model + " via Vercel AI Gateway" : model,
    message: { content },
    total_duration: (Date.now() - start) * 1e6,
  };
}
