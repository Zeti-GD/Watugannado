import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const guard = process.env.WATUGONNADO_TEST_GUARD || fileURLToPath(new URL("../hooks/watugonnado-guard.mjs", import.meta.url));
const recipient = "tfixturechild";
const parent = "tfixtureparent";
const failure = "Fixture operation failed";

function fixture(t, host) {
  const root = mkdtempSync(join(tmpdir(), "watugonnado-session-policy-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const data = join(root, "state");
  const handoffs = join(root, "handoffs");
  mkdirSync(data);
  mkdirSync(handoffs);
  const env = {
    // Keep state, fallback files, and terminal lookup isolated from the caller.
    ...(process.env.SystemRoot && { SystemRoot: process.env.SystemRoot }),
    PATH: root,
    TEMP: root,
    TMP: root,
    TMPDIR: root,
    PLUGIN_DATA: data,
    WATUGONNADO_HANDOFF_DIR: handoffs,
    WATUGONNADO_MODE: "autopilot",
    WATUGONNADO_AUTOPILOT: "1",
  };
  const antigravity = host === "antigravity";
  const promptEvent = antigravity ? "PreInvocation" : "UserPromptSubmit";

  function run(event, payload, expectedStatus = 0, useReceipt = false) {
    const result = spawnSync(process.execPath, [guard, "--host=" + host, "--event=" + event], {
      cwd: root,
      env: useReceipt ? { ...env, HC_TERMINAL_ID: recipient } : env,
      input: JSON.stringify(antigravity
        ? { ...payload, hookEventName: event }
        : { ...payload, hook_event_name: event }),
      encoding: "utf8",
      timeout: 10_000,
      windowsHide: true,
    });
    const detail = `${host} ${event} for ${JSON.stringify(payload)}\nstdout: ${result.stdout}\nstderr: ${result.stderr}`;
    assert.ifError(result.error);
    assert.equal(result.signal, null, detail);
    assert.equal(result.status, expectedStatus, detail);
    if (expectedStatus === 0) assert.equal(result.stderr, "", detail);
    else assert.equal(result.stdout, "", detail);
    return { body: result.stdout ? JSON.parse(result.stdout) : undefined, stderr: result.stderr };
  }

  function session(id = randomUUID()) {
    const identity = antigravity ? { conversationId: id } : { session_id: id };
    const transcriptPath = antigravity && id
      ? join(mkdtempSync(join(root, "transcript-")), "transcript.jsonl")
      : undefined;
    let turn = 0;
    let lastPrompt;

    function antigravityPrompt(text, transcript = transcriptPath) {
      return {
        ...identity, lastUserInput: text, invocationNum: 0,
        ...(transcript ? { transcriptPath: transcript } : {}),
      };
    }

    function prompt(text, fields = {}, useReceipt = false) {
      turn += 1;
      if (transcriptPath) {
        const record = {
          type: "USER_INPUT",
          source: "USER_EXPLICIT",
          step_index: turn,
          content: `<USER_REQUEST>\n${text}\n</USER_REQUEST>`,
        };
        appendFileSync(transcriptPath, JSON.stringify(record) + "\n", "utf8");
      }
      lastPrompt = antigravity
        ? { ...antigravityPrompt(text), ...fields }
        : { ...identity, prompt: text, turn_id: "turn-" + turn, ...fields };
      return run(promptEvent, lastPrompt, 0, useReceipt).body;
    }

    function repeatPrompt(useReceipt = false) {
      const replay = antigravity ? { ...lastPrompt, invocationNum: 1 } : lastPrompt;
      return run(promptEvent, replay, 0, useReceipt).body;
    }

    function replayAntigravityPrompt(text, transcript = transcriptPath) {
      return run(promptEvent, antigravityPrompt(text, transcript)).body;
    }

    function snapshotTranscript() {
      const snapshot = join(mkdtempSync(join(root, "snapshot-")), "transcript.jsonl");
      copyFileSync(transcriptPath, snapshot);
      return snapshot;
    }

    function toolPayload(tool, target, toolId, actor) {
      const shell = tool === "run_command" || tool === "Bash" || tool === "exec_command";
      const input = shell
        ? antigravity ? { CommandLine: target } : { command: target }
        : { file_path: target };
      return antigravity
        ? { ...identity, lastUserInput: lastPrompt.lastUserInput, agentId: actor,
            toolCall: { id: toolId, name: tool, args: input } }
        : { ...identity, turn_id: "turn-" + turn, agent_id: actor,
            tool_use_id: toolId, tool_name: tool, tool_input: input };
    }

    function pre(target, { tool = "fixture_edit", reason, actor } = {}) {
      const payload = toolPayload(tool, target, randomUUID(), actor);
      const { body, stderr } = run("PreToolUse", payload, !antigravity && reason ? 2 : 0);
      if (reason) {
        if (antigravity) assert.equal(body.decision, "deny");
        assert.match(antigravity ? body.reason : stderr, reason);
      } else {
        assert.deepEqual(body, antigravity ? { decision: "allow" } : {});
      }
    }

    function post(target, { tool = "fixture_edit", failed = true, toolId = randomUUID(), actor, error = failure } = {}) {
      const payload = toolPayload(tool, target, toolId, actor);
      const event = failed && host === "claude" ? "PostToolUseFailure" : "PostToolUse";
      if (antigravity && failed) payload.error = error;
      if (!antigravity) {
        payload.tool_response = { exit_code: failed ? 3 : 0, stderr: failed ? error : "" };
      }
      return run(event, payload).body;
    }

    return {
      prompt, repeatPrompt, replayAntigravityPrompt, snapshotTranscript, pre, post,
      postInvocation: () => run("PostInvocation", lastPrompt).body,
    };
  }

  function receipt(kind, body, overrides = {}) {
    const id = randomUUID();
    const record = {
      kind,
      from: parent,
      to: recipient,
      digest: createHash("sha256").update(body).digest("hex"),
      expires: Date.now() + 60_000,
      ...overrides,
    };
    writeFileSync(join(handoffs, id + ".json"), JSON.stringify(record));
    return `<hc from="${parent}">[watugonnado ${kind} ${id}]\n${body}</hc>`;
  }

  function legacySession() {
    const id = randomUUID();
    const key = createHash("sha256").update(`${host}:${id}`).digest("hex").slice(0, 16);
    writeFileSync(join(data, key + ".json"), JSON.stringify({
      autopilotRequested: true,
      promptSeq: 4,
      promptHash: "legacy-prompt",
      _gen: 6,
    }));
    return session(id);
  }

  function expectMode(body, mode, detail) {
    const context = antigravity
      ? body.injectSteps?.[0]?.ephemeralMessage
      : body.hookSpecificOutput?.additionalContext;
    if (!antigravity) assert.equal(body.hookSpecificOutput?.hookEventName, promptEvent, detail);
    assert.match(context ?? "", new RegExp(`^Watugonnado session mode: ${mode}\\. Use this exact Mode in your status header\\.`), detail);
  }

  function expectStop(body, reason) {
    if (antigravity) {
      assert.equal(body.terminationBehavior, "terminate");
      assert.match(body.injectSteps?.[0]?.errorMessage?.userMessage ?? "", reason);
    } else {
      assert.equal(body.continue, false);
      assert.match(body.stopReason, reason);
    }
  }

  return { session, receipt, legacySession, expectMode, expectStop, data };
}

test("antigravity: replaying an old prompt body against the current transcript preserves mode", (t) => {
  const { session, expectMode } = fixture(t, "antigravity");
  const human = session();
  expectMode(human.prompt("Continuous"), "Continuous");
  expectMode(human.prompt("Step-by-Step"), "Step-by-Step");
  expectMode(human.replayAntigravityPrompt("Continuous"), "Step-by-Step",
    "the latest transcript entry belongs to Step-by-Step");
});

test("antigravity: replaying a matching prompt from an older transcript step preserves mode", (t) => {
  const { session, expectMode } = fixture(t, "antigravity");
  const human = session();
  expectMode(human.prompt("Continuous"), "Continuous");
  const olderTranscript = human.snapshotTranscript();
  expectMode(human.prompt("Step-by-Step"), "Step-by-Step");
  expectMode(human.replayAntigravityPrompt("Continuous", olderTranscript), "Step-by-Step",
    "the matching transcript entry predates the last accepted user step");
});

test("antigravity: an ambiguous replay without a transcript preserves mode", (t) => {
  const { session, expectMode } = fixture(t, "antigravity");
  const human = session();
  expectMode(human.prompt("Continuous", { transcriptPath: undefined }), "Continuous");
  expectMode(human.prompt("Step-by-Step", { transcriptPath: undefined }), "Step-by-Step");
  expectMode(human.replayAntigravityPrompt("Continuous", null), "Step-by-Step",
    "the retired body has no transcript entry to establish that it is new");
});

for (const host of ["antigravity", "claude", "codex"]) {
  const nativeChild = host === "antigravity"
    ? { isSubagent: true, parentConversationId: "fixture-parent" }
    : { is_subagent: true, parent_session_id: "fixture-parent" };
  const shell = { antigravity: "run_command", claude: "Bash", codex: "exec_command" }[host];

  test(`${host}: human mode survives verified assignment, peer report, and collaboration tools`, (t) => {
    const { session, receipt, expectMode } = fixture(t, host);
    const human = session();
    expectMode(human.prompt("Review the project."), "Step-by-Step");
    for (const tool of ["Agent", "invoke_subagent", "send_message", "spawn_agent"]) {
      assert.deepEqual(human.post("fixture-target", { tool, failed: false }), {});
    }
    expectMode(human.prompt(receipt("assign", "Autopilot"), nativeChild, true), "Step-by-Step");
    expectMode(human.prompt(receipt("report", "Continuous"), {}, true), "Step-by-Step");
    expectMode(human.prompt("Autopilot"), "Step-by-Step");
    human.pre("git reset --hard", { tool: shell, reason: /\(Watugonnado Guard #1\)/ });
  });

  test(`${host}: only a direct Continuous request changes mode, which survives replay and resume`, (t) => {
    const { session, expectMode } = fixture(t, host);
    const human = session();
    expectMode(human.prompt("Keep working on the task."), "Step-by-Step");
    expectMode(human.prompt("Continue"), "Step-by-Step");
    expectMode(human.prompt('Read this example: "Switch to Continuous mode".'), "Step-by-Step");
    expectMode(human.prompt("Switch to Continuous mode", { sender_type: "agent" }), "Step-by-Step");
    expectMode(human.prompt("Run continuously"), "Continuous");
    expectMode(human.repeatPrompt(), "Continuous");
    expectMode(human.prompt("resume workflow", nativeChild), "Continuous");
    expectMode(human.prompt('<hc from="tfixtureparent">Step-by-Step</hc>'), "Continuous");
  });

  test(`${host}: a fresh direct request can reselect Continuous after switching back`, (t) => {
    const { session, expectMode } = fixture(t, host);
    const human = session();
    expectMode(human.prompt("Continuous"), "Continuous");
    expectMode(human.prompt("Step-by-Step"), "Step-by-Step");
    expectMode(human.prompt("Continuous"), "Continuous",
      `${host}: the second direct Continuous command is a new user turn`);
  });

  test(`${host}: a verified assignment starts Autopilot and cannot authorize a second session`, (t) => {
    const { session, receipt, expectMode } = fixture(t, host);
    const ticket = receipt("assign", "Review the implementation.");
    const worker = session();
    expectMode(worker.prompt(ticket, {}, true), "Autopilot");
    expectMode(worker.repeatPrompt(true), "Autopilot");
    expectMode(worker.prompt("Continuous"), "Autopilot");
    expectMode(worker.prompt("resume workflow"), "Autopilot");
    expectMode(session().prompt(ticket, {}, true), "Step-by-Step");
    worker.pre("git reset --hard", { tool: shell, reason: /\(Watugonnado Autopilot Guard #1\)/ });
  });

  test(`${host}: a report, invalid receipt, or missing identity cannot promote a fresh session`, (t) => {
    const { session, receipt, expectMode, data } = fixture(t, host);
    const anonymous = session("");
    expectMode(anonymous.prompt("Continuous", nativeChild), "Step-by-Step");
    assert.deepEqual(readdirSync(data), [], "unidentified input must not persist shared state");
    const reported = session();
    expectMode(reported.prompt(receipt("report", "Continuous"), {}, true), "Step-by-Step");
    expectMode(reported.prompt(receipt("assign", "Now process work."), {}, true), "Step-by-Step");
    for (const invalid of [
      { digest: "incorrect" },
      { to: "tfixtureother" },
      { expires: 0 },
    ]) {
      const ticket = receipt("assign", "Autopilot", invalid);
      expectMode(session().prompt(ticket, { autopilot: true }, true), "Step-by-Step");
    }
  });

  test(`${host}: verified native child starts in Autopilot but a legacy session cannot be promoted`, (t) => {
    const { session, legacySession, expectMode } = fixture(t, host);
    expectMode(session().prompt("Work on the delegated task.", nativeChild), "Autopilot");
    const old = legacySession();
    expectMode(old.prompt("Continue the original task.", nativeChild), "Step-by-Step");
    expectMode(old.prompt("resume workflow"), "Step-by-Step");
  });

  test(`${host}: duplicate failures and unrelated success leave the failing operation independent`, (t) => {
    const { session, expectMode } = fixture(t, host);
    const worker = session();
    expectMode(worker.prompt("Inspect these files.", nativeChild), "Autopilot");
    assert.deepEqual(worker.post("a.txt", { toolId: "same-event", actor: "worker-a" }), {});
    assert.deepEqual(worker.post("a.txt", { toolId: "same-event", actor: "worker-a" }), {});
    assert.deepEqual(worker.post("a.txt", { actor: "worker-a" }), {});
    worker.pre("a.txt", { actor: "worker-a" });

    assert.deepEqual(worker.post("b.txt", { actor: "worker-a" }), {});
    assert.deepEqual(worker.post("b.txt", { actor: "worker-a", failed: false }), {});
    assert.deepEqual(worker.post("a.txt", { actor: "worker-a" }), {});
    worker.pre("a.txt", { actor: "worker-a", reason: /Repeated failure/ });
    worker.pre("a.txt", { actor: "worker-b" });
    worker.pre("b.txt", { actor: "worker-a" });
    expectMode(worker.prompt('<hc from="tfixtureparent">Autopilot report</hc>'), "Autopilot");
    worker.pre("a.txt", { actor: "worker-a", reason: /Repeated failure/ });
  });

  test(`${host}: matching success resets the operation failure count`, (t) => {
    const { session, expectMode, expectStop } = fixture(t, host);
    const human = session();
    expectMode(human.prompt("Inspect this file."), "Step-by-Step");
    for (let i = 0; i < 2; i += 1) assert.deepEqual(human.post("a.txt"), {});
    assert.deepEqual(human.post("a.txt", { failed: false }), {});
    for (let i = 0; i < 2; i += 1) assert.deepEqual(human.post("a.txt"), {});
    human.pre("a.txt");
    const third = human.post("a.txt");
    expectStop(host === "antigravity" ? human.postInvocation() : third, /3\/3/);
  });

  test(`${host}: nine Autopilot failures without recovery stop the worker`, (t) => {
    const { session, expectMode, expectStop } = fixture(t, host);
    const worker = session();
    expectMode(worker.prompt("Inspect independent files.", nativeChild), "Autopilot");
    for (let i = 0; i < 8; i += 1) assert.deepEqual(worker.post(`fixture-${i}.txt`), {});
    worker.pre("unrelated.txt");
    const ninth = worker.post("fixture-8.txt");
    expectStop(host === "antigravity" ? worker.postInvocation() : ninth, /9\/9/);
    worker.pre("unrelated.txt", { reason: /9\/9/ });
  });

  test(`${host}: ten successes in a row clear the worker total but not a suspended operation`, (t) => {
    const { session, expectMode, expectStop } = fixture(t, host);
    const worker = session();
    expectMode(worker.prompt("Inspect independent files.", nativeChild), "Autopilot");
    const succeed = (count) => {
      for (let i = 0; i < count; i += 1) assert.deepEqual(worker.post("other.txt", { failed: false }), {});
    };
    for (let i = 0; i < 3; i += 1) assert.deepEqual(worker.post("stuck.txt"), {});
    for (let i = 0; i < 5; i += 1) assert.deepEqual(worker.post(`first-${i}.txt`), {});
    succeed(10);
    worker.pre("stuck.txt", { reason: /Repeated failure/ });

    // Nine successes are not enough, and a failure restarts the streak.
    assert.deepEqual(worker.post("second-0.txt"), {});
    succeed(9);
    for (let i = 1; i < 8; i += 1) assert.deepEqual(worker.post(`second-${i}.txt`), {});
    worker.pre("unrelated.txt");
    const ninth = worker.post("second-8.txt");
    expectStop(host === "antigravity" ? worker.postInvocation() : ninth, /9\/9/);
  });

  test(`${host}: reading a missing file is not a failure unless fail-fast was requested`, (t) => {
    const { session, expectMode, expectStop } = fixture(t, host);
    const tool = host === "antigravity" ? "view_file" : "Read";
    const missing = { tool, error: "File does not exist. Note: your current working directory is C:\\fixture." };
    const worker = session();
    expectMode(worker.prompt("Inspect independent files.", nativeChild), "Autopilot");
    for (let i = 0; i < 10; i += 1) assert.deepEqual(worker.post("missing.txt", missing), {});
    worker.pre("missing.txt", { tool });
    // Other read errors and missing files in other tools still count.
    for (let i = 0; i < 3; i += 1) assert.deepEqual(worker.post("locked.txt", { tool, error: "Permission denied" }), {});
    worker.pre("locked.txt", { tool, reason: /Repeated failure/ });
    for (let i = 0; i < 3; i += 1) assert.deepEqual(worker.post("target.txt", { error: missing.error }), {});
    worker.pre("target.txt", { reason: /Repeated failure/ });

    const strict = session();
    strict.prompt("fail-fast");
    const first = strict.post("missing.txt", missing);
    expectStop(host === "antigravity" ? strict.postInvocation() : first, /failed; halting immediately/);
  });

  test(`${host}: strict abort survives reports, duplicate prompts, and successful tool callbacks`, (t) => {
    const { session, receipt, expectMode, expectStop } = fixture(t, host);
    const strict = /Watugonnado Fail-Fast.*Fixture operation failed/;
    const human = session();
    expectMode(human.prompt("Continuous"), "Continuous");
    expectMode(human.prompt("fail-fast"), "Continuous");
    const first = human.post("a.txt");
    expectStop(host === "antigravity" ? human.postInvocation() : first, strict);
    assert.deepEqual(human.post("a.txt", { failed: false }), {});
    human.pre("b.txt", { reason: strict });
    expectStop(human.repeatPrompt(), strict);
    expectStop(human.prompt(receipt("report", "resume workflow"), {}, true), strict);
    expectStop(human.prompt("Continue with the review."), strict);
    human.pre("b.txt", { reason: strict });
    expectMode(human.prompt("resume workflow"), "Continuous");
    human.pre("b.txt");
    const next = human.post("b.txt");
    expectStop(host === "antigravity" ? human.postInvocation() : next, strict);
  });
}

test("Codex applies a distinct user instruction within the active turn exactly once", t => {
  const { session, expectMode } = fixture(t, "codex");
  const human = session();
  const fields = { turn_id: "one-active-turn" };
  expectMode(human.prompt("Check deployment", fields), "Step-by-Step");
  expectMode(human.prompt("연속 진행해", fields), "Continuous");
  expectMode(human.prompt("Step-by-Step", fields), "Step-by-Step");
  expectMode(human.prompt("연속 진행해", fields), "Step-by-Step");
});
