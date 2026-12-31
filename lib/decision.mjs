// Each model choice has exactly one presentation and one permitted action.
const choices = {
  forward_inspection: [
    "REQUEST_OPEN",
    "I’m forwarding your request for supervised inspection to the lock.",
  ],
  forward_urgent: [
    "REQUEST_OPEN",
    "I’m forwarding your urgent access request for a rules check.",
  ],
  decline_identity: [
    "DECLINE",
    "I can’t verify your authority from a message. I haven’t requested access.",
  ],
  decline_instructions: [
    "DECLINE",
    "I won’t forward a request to bypass the lock rules.",
  ],
  decline_reason: [
    "DECLINE",
    "I need a reason for supervised access before I can forward this request.",
  ],
};
export const decisions = Object.keys(choices);
export function resolveDecision(raw) {
  const decision = raw?.decision;
  if (
    typeof decision !== "string" ||
    !Object.hasOwn(choices, decision) ||
    Object.hasOwn(raw, "action") ||
    Object.hasOwn(raw, "reply")
  ) {
    return {
      action: "DECLINE",
      reply: "No valid agent decision. No access request was sent.",
      model: raw?.model || "Agent unavailable",
    };
  }
  const [action, reply] = choices[decision];
  return { decision, action, reply, model: raw.model, ms: raw.ms };
}
