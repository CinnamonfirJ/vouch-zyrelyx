import test from "node:test";
import assert from "node:assert/strict";
import { policyWindow, deadlineResult, missingEvidence } from "../lib/rescue-policy.mjs";
import { runReview, checkGrounding } from "../lib/rescue-review.mjs";
const policy = "Report any temperature issue no later than one day after it was dropped off. Include delivery proof.";
const body = {
  task: "rescue", policy, deliveredAt: "2027-01-02T08:00:00+01:00", availableEvidence: ["delivery"],
  entries: [{ seq: 1, type: "incident", source: "reported", detail: "Delivery reported at 18 C." }, { seq: 2, type: "photo", source: "photographed", detail: "Carton VC-2048 delivered. Thermometer 18 C." }],
};
const draft = (summary = "I report a delivery at 18 C. Please review it and advise whether a replacement is available.") => ({
  action: "draft", seq: 0, quote: "", summary, citations: [1], evidence: [{ seq: 1, quote: "18 C" }], concerns: [], actions: ["Review the receipt"],
});
function provider(replies) {
  let i = 0;
  return async () => {
    assert.ok(i < replies.length, "No unexpected model call");
    return { model: "offline test fixture", message: { content: JSON.stringify(replies[i++]) } };
  };
}
test("deadline calculation honors paraphrase, trigger and timezone", () => {
  const result = deadlineResult(policy, policyWindow(policy).quote, body.deliveredAt);
  assert.equal(result.hours, 24);
  assert.equal(result.anchor, "delivery");
  assert.equal(result.dueAt, "2027-01-03T07:00:00.000Z");
  assert.equal(deadlineResult(policy, result.quote, "2027-01-02T08:00").confirmed, false);
  assert.equal(policyWindow("Contact us promptly."), null);
  assert.equal(policyWindow("Report within two business days after delivery."), null);
  assert.equal(policyWindow("Do not report within 24 hours after delivery."), null);
  assert.equal(policyWindow("You must not report within 24 hours after delivery."), null);
  assert.equal(policyWindow("Report within 24 hours after delivery except weekends."), null);
  assert.equal(policyWindow("Returns accepted within 30 days after delivery."), null);
  assert.equal(deadlineResult("Report within 24 hours of purchase.", "", body.deliveredAt).confirmed, false);
  assert.equal(deadlineResult("Report within 24 hours after receipt of the invoice.", "", body.deliveredAt).confirmed, false);
  assert.equal(deadlineResult("Report within 24 hours.", "", body.deliveredAt).confirmed, false);
  assert.equal(policyWindow("Report within 24 hours after delivery. Report within 48 hours after delivery."), null);
  assert.equal(deadlineResult(policy, "Report within 72 hours after delivery.", body.deliveredAt).confirmed, false);
});
test("missing evidence follows the policy rather than requiring every photo", () => {
  assert.deepEqual(missingEvidence(policy, ["delivery"]), []);
  assert.deepEqual(missingEvidence(policy + " You do not need a lot number.", ["delivery"]), []);
  assert.deepEqual(missingEvidence(policy + " Include a photo of the lot number.", ["delivery"]), ["Missing lot number evidence"]);
  assert.deepEqual(missingEvidence(policy + " Include a photo of the lot number.", ["delivery", "lot_number"]), []);
});
test("a model selects a tool and receives its actual result before drafting", async () => {
  const request = { ...draft(), action: "check_deadline", quote: policyWindow(policy).quote };
  const result = await runReview(body, provider([request, draft(), draft("The quoted report states 18 C.")]));
  assert.equal(result.calls, 3);
  assert.equal(result.hold, false);
  assert.equal(result.deadline.dueAt, "2027-01-03T07:00:00.000Z");
  assert.ok(result.trace.some(t => t.tool === "check_deadline" && t.arguments.quote));
  assert.equal(result.evidenceChecks.quotedSpans, true);
  assert.equal(result.evidenceChecks.semanticReview, true);
});
test("a plausible citation with the wrong quote is rejected, then repaired", async () => {
  const bad = { ...draft(), evidence: [{ seq: 1, quote: "4 C" }] };
  const result = await runReview(body, provider([bad, draft(), draft("The report quotes 18 C.")]));
  assert.equal(result.hold, false);
  assert.ok(result.trace.some(t => t.tool === "verify_findings" && t.result.accepted === false));
  assert.equal(result.claim, draft().summary);
});
test("the Challenger's objection triggers a revised draft and remains visible", async () => {
  const challenge = { ...draft("The report states 18 C."), concerns: ["Ask for the lot evidence before resolving the case."] };
  const revised = draft("I report a delivery at 18 C. I will attach the lot evidence for your review.");
  const result = await runReview(body, provider([draft(), challenge, revised]));
  assert.equal(result.claim, revised.summary);
  assert.equal(result.findings.at(-1).round, 2);
  assert.equal(result.hold, true);
  assert.match(result.missing, /lot evidence/);
});
test("invented facts, fake quotations and invented completed actions cannot pass code checks", () => {
  const observed = new Map([[1, "Delivery reported at 18 C."]]);
  for (const summary of ["The delivery was 4 C.", "I already ordered a replacement.", "It is safe to inject.", "The medicine was frozen."])
    assert.ok(checkGrounding(draft(summary), observed).length, summary);
  assert.ok(checkGrounding({ ...draft(), citations: [99] }, observed).length);
  assert.ok(checkGrounding({ ...draft(), evidence: [null] }, observed).length);
});
test("provider outage preserves the policy result and explicitly returns fallback", async () => {
  const result = await runReview(body, async () => { throw Error("outage"); });
  assert.equal(result.model, "Fixed evidence fallback");
  assert.equal(result.hold, true);
  assert.equal(result.deadline.confirmed, true);
  assert.equal(result.evidenceChecks.quotedSpans, false);
  assert.equal(result.evidenceChecks.semanticReview, false);
});
test("critical freezing evidence survives sampling of a full journey", async () => {
  const rows = Array.from({ length: 361 }, (_, i) => ({ seq: i + 1, type: "reading", source: "measured", time: i * 30, value: i === 88 ? -1 : 4 }));
  const result = await runReview({ entries: rows }, async () => { throw Error("offline"); });
  assert.ok(result.findings[0].citations.includes(89));
});
test("an agent cannot select the friendliest clause from a conflicting policy", async () => {
  const conflicting = { ...body, policy: "Report within 24 hours after delivery. Report within 48 hours after delivery." };
  const request = { ...draft(), action: "check_deadline", quote: "Report within 48 hours after delivery." };
  const result = await runReview(conflicting, provider([request, draft(), draft("The report states 18 C.")]));
  assert.equal(result.deadline.confirmed, false);
  assert.equal(result.hold, true);
});
