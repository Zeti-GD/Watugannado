import { parseDelivery, receive, claimReceipt, acknowledge } from "./handoff.mjs";

const modes = {
  continuous: /^(?:(?:switch to |enable |use |run in )?continuous(?: mode)?|run continuously|연속\s*진행(?:\s*모드)?(?:으로|로)?(?:\s*(?:전환|변경|진행))?(?:해\s*줘|해|해주세요|해줘요)?)[.!]?$/i,
  step: /^(?:step-by-step(?: mode)?|단계별(?:\s*승인|\s*진행)?(?:\s*모드)?(?:로)?(?:\s*전환해줘)?)[.!]?$/i,
  strict: /^(?:fail[- ]fast|stop on fail(?:ure)?|실패\s*(?:시|하면)\s*(?:즉시\s*)?(?:중단|멈춰)(?:해줘)?)[.!]?$/i,
  relaxed: /^(?:disable fail[- ]fast|fail[- ]fast 해제|실패해도 계속)[.!]?$/i,
  resume: /^(?:resume(?: workflow)?|retry blocked task|차단 해제|다시 진행(?:해줘)?|작업 재개(?:해줘)?)[.!]?$/i,
};

// The first sentence is a fixed contract (tests and skills match it). A note, when present,
// explains why a delivered assignment did not change the mode.
export function contextOutput(host, mode, note = "") {
  const context = "Watugonnado session mode: " + mode + ". Use this exact Mode in your status header. Keep existing action permissions." +
    (note ? " " + note : "");
  return host === "antigravity" ? { injectSteps: [{ ephemeralMessage: context }] } :
    { hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: context } };
}

function rejected(receipt, reason, mode, session) {
  acknowledge(receipt, { result: "rejected", reason, mode, session });
  return receipt?.id ? `Assignment ${receipt.id} was not accepted (${reason}); this session stays in ${mode}.` : "";
}

// Decides the session origin on its first prompt and applies direct mode commands.
// Looser modes need proof (a verified receipt or a host-declared child session).
// Stricter modes never do. Returns { resume, peer, note }.
export function applyPrompt(state, payload, text, session, legacy) {
  const delivery = parseDelivery(text);
  const receipt = receive(delivery, session);
  const valid = receipt?.ok ? receipt : null;
  const peer = Boolean(valid) || delivery.peer || Boolean(payload.sender?.type === "agent" || payload.sender_type === "agent") ||
    text.trimStart().startsWith("[Watugonnado report]");
  let note = "";

  if (!state.origin) {
    const nativeChild = payload.isSubagent === true || payload.is_subagent === true ||
      [payload.parentConversationId, payload.parent_session_id].some(id => typeof id === "string" && id.trim());
    let delegated = false;
    let claimLost = false;
    if (!legacy && valid?.kind === "assign") {
      delegated = claimReceipt(valid, session);
      claimLost = !delegated;
    }
    if (!legacy && !delegated && !peer && nativeChild) delegated = true;
    state.origin = delegated ? "agent" : legacy || peer ? "unknown" : "human";
    state.mode = delegated ? "Autopilot" : "Step-by-Step";
    if (delegated && valid) state.assignment = { kind: valid.kind, id: valid.id, from: valid.from };
    if (valid?.kind === "assign") {
      if (delegated) acknowledge(valid, { result: "accepted", mode: state.mode, session });
      else note = rejected(valid, legacy ? "legacy-session" : claimLost ? "already-claimed" : "not-accepted", state.mode, session);
    }
  } else if (valid?.kind === "assign") {
    // The origin is decided once. A worker already in Autopilot keeps it; any other session stays as it is.
    if (state.origin === "agent" && state.mode === "Autopilot" && claimReceipt(valid, session)) {
      acknowledge(valid, { result: "accepted", mode: state.mode, session, note: "session was already in Autopilot" });
    } else {
      note = rejected(valid, "not-first-message", state.mode, session);
    }
  }
  if (valid?.kind === "report" && claimReceipt(valid, session)) {
    acknowledge(valid, { result: "accepted", mode: state.mode, session, note: "peer report" });
  }
  if (receipt && !receipt.ok) note = rejected(receipt, receipt.reason, state.mode, session) || note;

  // Control phrases must be the entire direct instruction. Logs, examples, reports and
  // the body of a delegated task are data, even when they contain a literal command.
  // Inside an agent-started session a person may still tighten the mode, never loosen it.
  const command = peer ? "" : text.trim();
  const humanSession = state.origin !== "agent";
  if (humanSession && modes.continuous.test(command)) state.mode = "Continuous";
  if (modes.step.test(command)) state.mode = "Step-by-Step";
  if (modes.strict.test(command)) state.failFastRequested = true;
  if (humanSession && modes.relaxed.test(command)) state.failFastRequested = false;
  return { resume: !peer && modes.resume.test(text.trim()), peer, note };
}
