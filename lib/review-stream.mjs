export async function readReview(response, onEvent = (_event) => {}) {
  if (!response.ok) throw Error("Review request failed");
  if (!response.headers.get("content-type")?.includes("ndjson")) return response.json();
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let pending = "", result;
  function line(text) {
    if (!text.trim()) return;
    const event = JSON.parse(text);
    if (event.kind === "error") throw Error(event.message || "Review interrupted");
    if (event.kind === "result") result = event.result;
    else onEvent(event);
  }
  try {
    while (true) {
      const { value, done } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      if (pending.length > 1000000) throw Error("Review response too large");
      let end;
      while ((end = pending.indexOf("\n")) >= 0) { line(pending.slice(0, end)); pending = pending.slice(end + 1); }
      if (done) break;
    }
    line(pending);
    if (!result) throw Error("Review interrupted before completion");
    return result;
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
