// Delivery variants, acknowledgements, launch tokens and the assign CLI (2026-11-23 hardening).
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const hooks = fileURLToPath(new URL("../hooks/", import.meta.url));
const guard = process.env.WATUGONNADO_TEST_GUARD || path.join(hooks, "watugonnado-guard.mjs");
const helper = path.join(hooks, "handoff.mjs");
const sha = text => crypto.createHash("sha256").update(text).digest("hex");
const canon = text => sha(text.normalize("NFC").replace(/\s+/g, " ").trim());

// A fake `hc` on PATH: terminals t1 (parent, lead) and t2 (child, name m1), plus t3 (no relation).
function fakeHerdr(t, { started = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "watu-delivery-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const handoffs = path.join(root, "handoffs");
  const data = path.join(root, "state");
  fs.mkdirSync(handoffs); fs.mkdirSync(data);
  const binary = path.join(root, process.platform === "win32" ? "hc.exe" : "hc");
  try { fs.linkSync(process.execPath, binary); } catch { fs.copyFileSync(process.execPath, binary); }
  const preload = path.join(root, "hc.cjs");
  const log = path.join(root, "hc-log.jsonl");
  const lastSent = path.join(root, "last-sent.txt");
  fs.writeFileSync(preload, `
const fs = require("node:fs"), p = require("node:path");
const cmd = p.basename(process.argv[1] || "");
if (["get", "send", "keys", "read"].includes(cmd)) {
  const args = process.argv.slice(2);
  fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify([cmd, ...args]) + "\\n");
  const names = { lead: "t1", m1: "t2", other: "t3" };
  if (cmd === "get") {
    const address = names[args[0]] || args[0];
    if (!/^t[123]$/.test(address)) { console.log('{"error":{"kind":"not_found"}}'); process.exit(3); }
    console.log(JSON.stringify({ address, parent: address === "t2" ? "t1" : null, state: "live", status: { app: "codex", state: "idle" } }));
  } else if (cmd === "send") {
    fs.writeFileSync(${JSON.stringify(lastSent)}, args[args.length - 1]);
    console.log(JSON.stringify({ started: ${started}, status: "idle" }));
  } else if (cmd === "read") {
    try { console.log(fs.readFileSync(${JSON.stringify(lastSent)}, "utf8")); } catch {}
  }
  process.exit(0);
}`);
  function env(terminal, extra = {}) {
    const e = { ...process.env, WATUGONNADO_HANDOFF_DIR: handoffs, PLUGIN_DATA: data,
      NODE_OPTIONS: '--require "' + preload.split(path.sep).join("/") + '"', ...extra };
    if (terminal) e.HC_TERMINAL_ID = terminal; else delete e.HC_TERMINAL_ID;
    delete e.WATUGONNADO_ASSIGNMENT;
    if (extra.WATUGONNADO_ASSIGNMENT) e.WATUGONNADO_ASSIGNMENT = extra.WATUGONNADO_ASSIGNMENT;
    for (const k of Object.keys(e)) if (k.toUpperCase() === "PATH") e[k] = root + path.delimiter + e[k];
    return e;
  }
  function hook(terminal, event, payload, extra) {
    const r = spawnSync(process.execPath, [guard, "--host=claude", "--event=" + event],
      { env: env(terminal, extra), input: JSON.stringify({ hook_event_name: event, ...payload }), encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout ? JSON.parse(r.stdout) : {};
  }
  const context = (terminal, session_id, prompt, extra) =>
    hook(terminal, "UserPromptSubmit", { session_id, prompt }, extra).hookSpecificOutput?.additionalContext ?? "";
  function cli(terminal, args, extra) {
    return spawnSync(process.execPath, [helper, ...args], { env: env(terminal, extra), encoding: "utf8" });
  }
  function receipt(body, overrides = {}) {
    const id = crypto.randomUUID();
    fs.writeFileSync(path.join(handoffs, id + ".json"), JSON.stringify({ kind: "assign", from: "t1", to: "t2",
      digest: sha(body), canon: canon(body), expires: Date.now() + 60000, ...overrides }));
    return id;
  }
  const ack = id => { try { return JSON.parse(fs.readFileSync(path.join(handoffs, id + ".json.ack"), "utf8")); } catch { return null; } };
  const claimed = id => fs.existsSync(path.join(handoffs, id + ".json.claim"));
  const calls = () => { try { return fs.readFileSync(log, "utf8").trim().split("\n").map(l => JSON.parse(l)); } catch { return []; } };
  const sent = () => fs.readFileSync(lastSent, "utf8");
  return { root, data, handoffs, env, hook, context, cli, receipt, ack, claimed, calls, sent };
}

const body = "작업: 보고서를 정리해 줘.\n둘째 줄입니다.";

test("transport changes to a delivery still prove the assignment", t => {
  const h = fakeHerdr(t);
  const variants = {
    "extra envelope attribute": id => `<hc from="t1 lead" seq="3" reach="x">[watugonnado assign ${id}]\n${body}</hc>`,
    "newline after the marker became a space": id => `<hc from="t1">[watugonnado assign ${id}] ${body}</hc>`,
    "body newline became a space": id => `<hc from="t1">[watugonnado assign ${id}]\n${body.replace("\n", " ")}</hc>`,
    "trailing spaces and CRLF": id => `<hc from="t1">[watugonnado assign ${id}]\r\n${body.replace("\n", "  \r\n")}</hc>`,
    "decomposed Hangul (NFD)": id => `<hc from="t1">[watugonnado assign ${id}]\n${body.normalize("NFD")}</hc>`,
    "marker without envelope": id => `[watugonnado assign ${id}]\n${body}`,
    // Measured on Claude Code 2026-11-23: a pasted hc delivery arrives inside this wrapper.
    "Claude Code paste wrapper": id => `\n\n<pasted_content id="038a">\n<hc from="t1">[watugonnado assign ${id}]\n${body}</hc>\n</pasted_content id="038a">\n`,
  };
  for (const [name, make] of Object.entries(variants)) {
    const id = h.receipt(body);
    assert.match(h.context("t2", "s-" + name, make(id)), /^Watugonnado session mode: Autopilot\./, name);
    assert.equal(h.ack(id)?.result, "accepted", name);
    assert.ok(h.claimed(id), name);
  }
});

test("typed text in front of a delivery is not promoted and the receipt stays usable", t => {
  const h = fakeHerdr(t);
  const id = h.receipt(body);
  const message = `<hc from="t1">[watugonnado assign ${id}]\n${body}</hc>`;
  const first = h.context("t2", "mixed", "/" + message);
  assert.match(first, /^Watugonnado session mode: Step-by-Step\./);
  assert.match(first, /not accepted \(mixed-with-typed-text\)/);
  assert.equal(h.ack(id)?.reason, "mixed-with-typed-text");
  assert.equal(h.claimed(id), false);
  const wrapped = text => `<pasted_content id="9">\n${text}\n</pasted_content id="9">`;
  assert.match(h.context("t2", "typed-after", message + " 그리고 이것도"), /mixed-with-typed-text/);
  assert.match(h.context("t2", "typed-around-paste", "먼저 이것 " + wrapped(message)), /mixed-with-typed-text/);
  assert.equal(h.claimed(id), false);
  assert.match(h.context("t2", "after-clear", message), /^Watugonnado session mode: Autopilot\./);
  assert.equal(h.ack(id)?.result, "accepted");
});

test("every rejected receipt tells the sender why", t => {
  const h = fakeHerdr(t);
  const cases = [
    ["expired", { expires: 1 }, "t2", body],
    ["wrong-recipient", { to: "t3" }, "t2", body],
    ["body-mismatch", {}, "t2", body + " 그리고 하나 더."],
    ["wrong-sender", {}, "t2", body, "t3"],
  ];
  for (const [reason, overrides, terminal, text, envelopeFrom = "t1"] of cases) {
    const id = h.receipt(body, overrides);
    const context = h.context(terminal, "r-" + reason, `<hc from="${envelopeFrom}">[watugonnado assign ${id}]\n${text}</hc>`);
    assert.match(context, /^Watugonnado session mode: Step-by-Step\./, reason);
    assert.equal(h.ack(id)?.reason, reason, reason);
    assert.equal(h.claimed(id), false, reason);
  }
  // A replay in a second session is refused without hiding the first acceptance.
  const id = h.receipt(body);
  const message = `<hc from="t1">[watugonnado assign ${id}]\n${body}</hc>`;
  assert.match(h.context("t2", "first", message), /Autopilot/);
  assert.match(h.context("t2", "second", message), /not accepted \(already-claimed\)/);
  assert.equal(h.ack(id)?.result, "accepted");
  assert.equal(h.ack(id)?.session.length > 0, true);
});

test("an assignment to a session that already started is reported as not-first-message", t => {
  const h = fakeHerdr(t);
  assert.match(h.context("t2", "busy", "사람이 먼저 한 말"), /Step-by-Step/);
  const id = h.receipt(body);
  const context = h.context("t2", "busy", `<hc from="t1">[watugonnado assign ${id}]\n${body}</hc>`);
  assert.match(context, /^Watugonnado session mode: Step-by-Step\./);
  assert.match(context, /not accepted \(not-first-message\)/);
  assert.equal(h.ack(id)?.reason, "not-first-message");
  assert.equal(h.claimed(id), false);
});

test("a person can tighten an Autopilot session but not loosen it", t => {
  const h = fakeHerdr(t);
  const id = h.receipt(body);
  assert.match(h.context("t2", "w", `<hc from="t1">[watugonnado assign ${id}]\n${body}</hc>`), /Autopilot/);
  assert.match(h.context("t2", "w", "Continuous"), /^Watugonnado session mode: Autopilot\./);
  assert.match(h.context("t2", "w", '<hc from="t1">Step-by-Step</hc>'), /^Watugonnado session mode: Autopilot\./);
  assert.match(h.context("t2", "w", "fail-fast"), /Autopilot/);
  const states = fs.readdirSync(h.data).filter(n => /^[a-f0-9]{16}\.json$/.test(n))
    .map(n => JSON.parse(fs.readFileSync(path.join(h.data, n), "utf8")));
  assert.ok(states.some(s => s.failFastRequested === true), JSON.stringify(states));
  assert.match(h.context("t2", "w", "Step-by-Step"), /^Watugonnado session mode: Step-by-Step\./);
  assert.match(h.context("t2", "w", "Continuous"), /^Watugonnado session mode: Step-by-Step\./);
});

test("a launched process proves its assignment with a token outside Herdr", t => {
  const h = fakeHerdr(t);
  const task = "Summarize the changelog.\nKeep it short.";
  const made = h.cli(null, ["token", task]);
  assert.equal(made.status, 0, made.stderr);
  const id = made.stdout.trim().match(/^WATUGONNADO_ASSIGNMENT=([a-f0-9-]{36})$/)?.[1];
  assert.ok(id, made.stdout);
  const withToken = { WATUGONNADO_ASSIGNMENT: id };
  assert.match(h.context(null, "launched-wrong", "Something else entirely.", withToken), /not accepted \(body-mismatch\)/);
  assert.match(h.context(null, "launched", task, withToken), /^Watugonnado session mode: Autopilot\./);
  assert.match(h.context(null, "relaunched", task, withToken), /not accepted \(already-claimed\)/);
  assert.match(h.context(null, "plain", task), /^Watugonnado session mode: Step-by-Step\. Use this exact Mode in your status header\. Keep existing action permissions\.$/);
});

test("hc send parsing covers literal bodies and refuses shell-built ones", async () => {
  const { parseHcSend } = await import(pathToFileURL(helper).href);
  assert.deepEqual(parseHcSend("hc send m1 'it''s done'"), { target: "m1", body: "it's done" });
  assert.deepEqual(parseHcSend("hc send m1 @'\n첫 줄 $x `y`\n둘째 줄\n'@"), { target: "m1", body: "첫 줄 $x `y`\n둘째 줄" });
  assert.deepEqual(parseHcSend('hc send --if idle t2 "ok"; hc keys t2 enter'), { target: "t2", body: "ok" });
  assert.deepEqual(parseHcSend('hc send m1 "cost $5"'), { target: "m1", body: null });
  assert.deepEqual(parseHcSend('hc send m1 "a"; rm x'), { target: "m1", body: null });
  assert.equal(parseHcSend("echo hc send m1 'x'"), null);
});

test("a parent send by name registers, and an unprovable one warns the sender", t => {
  const h = fakeHerdr(t);
  const task = "팀장 lead 지시 [점검]: 시험을 돌리고\n결과를 보고해. $PATH 는 건드리지 말 것.";
  const send = "hc send m1 @'\n" + task + "\n'@\nhc keys m1 enter";
  h.hook("t1", "PreToolUse", { session_id: "lead", tool_name: "PowerShell", tool_input: { command: send } });
  assert.match(h.context("t2", "child", `<hc from="t1 lead">${task}</hc>`), /^Watugonnado session mode: Autopilot\./);
  const bad = 'hc send m1 "cost is $5 now"';
  h.hook("t1", "PreToolUse", { session_id: "lead", tool_name: "Bash", tool_input: { command: bad } });
  const post = h.hook("t1", "PostToolUse", { session_id: "lead", tool_name: "Bash", tool_input: { command: bad }, tool_response: { exit_code: 0 } });
  assert.match(post.hookSpecificOutput?.additionalContext ?? "", /cannot start Autopilot/);
  const again = h.hook("t1", "PostToolUse", { session_id: "lead", tool_name: "Bash", tool_input: { command: bad }, tool_response: { exit_code: 0 } });
  assert.deepEqual(again, {}, "the warning is shown once");
});

test("Antigravity gets the parent-send warning at its next model call", t => {
  const h = fakeHerdr(t);
  const bad = 'hc send m1 "cost is $5 now"';
  const agy = (event, payload) => {
    const r = spawnSync(process.execPath, [guard, "--host=antigravity", "--event=" + event], {
      env: h.env("t1"), input: JSON.stringify({ hookEventName: event, conversationId: "agy-lead", ...payload }), encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  assert.match(agy("PreInvocation", { lastUserInput: "start", invocationNum: 0 }).injectSteps[0].ephemeralMessage, /Step-by-Step\. Use this exact Mode in your status header\. Keep existing action permissions\.$/);
  assert.deepEqual(agy("PreToolUse", { lastUserInput: "start", toolCall: { id: "c1", name: "run_command", args: { CommandLine: bad } } }), { decision: "allow" });
  const next = agy("PreInvocation", { lastUserInput: "start", invocationNum: 1 }).injectSteps[0].ephemeralMessage;
  assert.match(next, /cannot start Autopilot/);
  const later = agy("PreInvocation", { lastUserInput: "start", invocationNum: 2 }).injectSteps[0].ephemeralMessage;
  assert.doesNotMatch(later, /cannot start Autopilot/, "the warning is shown once");
});

test("assign by name from a file, then status shows the receiver's verdict", t => {
  const h = fakeHerdr(t);
  const taskFile = path.join(h.root, "task.md");
  const task = "검토해 줘: `npm test` 결과와 $HOME 경로\n두 줄째 \"따옴표\"";
  fs.writeFileSync(taskFile, task);
  const r = h.cli("t1", ["assign", "m1", "--file", taskFile, "--wait", "1"]);
  assert.equal(r.status, 4, r.stdout + r.stderr);
  const id = r.stdout.match(/handoff ([a-f0-9-]{36}) to t2: sent, not yet acknowledged/)?.[1];
  assert.ok(id, r.stdout);
  assert.match(h.context("t2", "worker", `<hc from="t1 lead">${h.sent()}</hc>`), /^Watugonnado session mode: Autopilot\./);
  const s = JSON.parse(h.cli("t1", ["status", id]).stdout);
  assert.equal(s.ack?.result, "accepted");
  assert.equal(s.to, "t2");
});

test("assign presses Enter once only when its text is still waiting in the input", t => {
  const h = fakeHerdr(t, { started: false });
  const r = h.cli("t1", ["assign", "m1", "short task", "--wait", "1"]);
  assert.equal(r.status, 4, r.stdout + r.stderr);
  assert.match(r.stdout, /pressed Enter once/);
  assert.equal(h.calls().filter(c => c[0] === "keys").length, 1);
  const h2 = fakeHerdr(t, { started: true });
  h2.cli("t1", ["assign", "m1", "short task", "--wait", "1"]);
  assert.equal(h2.calls().filter(c => c[0] === "keys").length, 0, "a started turn is never touched");
});
