const words = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, seven: 7, fourteen: 14, thirty: 30 };
const normalize = (s) => String(s || "").replace(/\s+/g, " ").trim();
export function policyWindow(policy, selected = "") {
  if (typeof policy !== "string" || policy.length > 12000) return null;
  if (selected && !normalize(policy).includes(normalize(selected))) return null;
  const sentences = (selected || policy).match(/[^.!?\n]+[.!?]?/g) || [];
  const candidates = [];
  for (const sentence of sentences) {
    const quote = sentence.trim();
    if (!/\b(report|notify|contact|submit|file|claim|inform|temperature issue)\b/i.test(quote) &&
        (!/^(?:within|no later than|not later than|in under)\b/i.test(quote) || /\b(return|cancel|purchase|refund)\b/i.test(quote))) continue;
    // Never silently turn business days, before-delivery windows or negations into elapsed hours.
    if (/business|working|weekend|holiday|\b(?:except|excluding|unless|whichever|before)\b|\bnot\s+(?:required|necessary)\b|\b(?:do|must|should|may) not\b|\bdon't\b|\bno need\b/i.test(quote)) continue;
    const matches = [...quote.matchAll(/\b(?:within|no later than|not later than|in under)\s+(\d+|a|an|one|two|three|four|five|seven|fourteen|thirty)\s+(hours?|days?)\b/gi)];
    if (matches.length !== 1) continue;
    const m = matches[0], amount = words[m[1].toLowerCase()] ?? Number(m[1]);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 366) continue;
    const anchor = /invoice|payment|purchase|order date|ordering/i.test(quote) ? "purchase" : /after (?:your |the |it was )?(?:delivery|arrival|receipt|dropped off)|(?:of|from) (?:the |your )?(?:delivery|arrival|receipt)|after (?:you )?(?:receive|received)|of receiving/i.test(quote)
      ? "delivery" : /purchase|order date|ordering/i.test(quote) ? "purchase" : "unspecified";
    candidates.push({ quote, hours: amount * (/^day/i.test(m[2]) ? 24 : 1), anchor });
  }
  // Conflicting reporting windows require a person to identify the applicable clause.
  if (!candidates.length || new Set(candidates.map(c => c.hours + ":" + c.anchor)).size > 1) return null;
  return candidates[0];
}
export function deadlineResult(policy, quote, deliveredAt) {
  const window = policyWindow(policy, quote);
  if (!window) return { confirmed: false, reason: "No unambiguous supported reporting window in the cited policy." };
  // A timezone-bearing timestamp is required; a server must not guess the user's zone.
  const validTime = typeof deliveredAt === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(deliveredAt) && Number.isFinite(Date.parse(deliveredAt));
  if (window.anchor !== "delivery" || !validTime) return { ...window, confirmed: false, reason: window.anchor === "delivery" ? "Delivery time and timezone required." : "The reporting clock is not explicitly anchored to delivery." };
  return { ...window, confirmed: true, dueAt: new Date(Date.parse(deliveredAt) + window.hours * 3600000).toISOString() };
}
export function missingEvidence(policy, available = []) {
  const have = new Set(available);
  const requested = new Set();
  const requirements = String(policy || "").split(/[.!?\n]/).filter(s => /include|attach|provide|require|must|need/i.test(s) && !/optional|not required|do not (?:need|require)|no need/i.test(s)).join(" ");
  const fields = { delivery: /delivery proof|proof of delivery|receipt/i, lot_number: /lot|batch/i, thermometer: /thermometer|temperature (?:photo|proof|reading)/i, shipping_label: /shipping label|tracking label/i, ice_packs: /ice pack/i, box: /(?:box|packaging) photo|photo.*packaging/i };
  for (const [name, pattern] of Object.entries(fields)) if (pattern.test(requirements)) requested.add(name);
  if (!have.has("delivery")) requested.add("delivery");
  return [...requested].filter(k => !have.has(k)).map(k => "Missing " + k.replaceAll("_", " ") + " evidence");
}
