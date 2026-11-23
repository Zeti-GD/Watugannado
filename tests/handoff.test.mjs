import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const guard = process.env.WATUGONNADO_TEST_GUARD || fileURLToPath(new URL("../hooks/watugonnado-guard.mjs", import.meta.url));

test("a receipt is bound to the first recipient session and the actual message", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "watu-receipt-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const id = crypto.randomUUID();
  const task = "inspect\nproject";
  fs.writeFileSync(path.join(directory, id + ".json"), JSON.stringify({
    kind: "assign", from: "t1", to: "t2", expires: Date.now() + 60000,
    digest: crypto.createHash("sha256").update(task).digest("hex"),
  }));
  function prompt(session, terminal, body) {
    const result = spawnSync(process.execPath, [guard, "--host=claude", "--event=UserPromptSubmit"], {
      encoding: "utf8",
      input: JSON.stringify({ session_id: session, prompt: body }),
      env: { ...process.env, PLUGIN_DATA: directory, WATUGONNADO_HANDOFF_DIR: directory, HC_TERMINAL_ID: terminal },
    });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout).hookSpecificOutput.additionalContext;
  }
  const message = "[watugonnado assign " + id + "]\r\n" + task.replace("\n", "\r\n");
  assert.match(prompt("wrong-target", "t3", message), /Step-by-Step/);
  assert.match(prompt("altered", "t2", message + "!"), /Step-by-Step/);
  assert.match(prompt("valid", "t2", '<hc from="t1">' + message + "</hc>"), /Autopilot/);
  assert.match(prompt("replay", "t2", message), /Step-by-Step/);
  assert.match(prompt("valid", "t2", "continue"), /Autopilot/);
});

test("a missing optional PowerShell directory can be queried without a shell failure", {
  skip: process.platform !== "win32",
}, () => {
  const directory = path.join(os.tmpdir(), crypto.randomUUID());
  const result = spawnSync("powershell.exe", ["-NoProfile", "-Command",
    "if (Test-Path -LiteralPath $env:WATU_PROBE -PathType Container -ErrorAction Stop) { Get-ChildItem -LiteralPath $env:WATU_PROBE -ErrorAction Stop } else { 'absent' }"],
    { encoding: "utf8", env: { ...process.env, WATU_PROBE: directory } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "absent");
});

test("only a registered parent send can assign an unmarked Herdr message", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "watu-parent-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const binary = path.join(directory, process.platform === "win32" ? "hc.exe" : "hc");
  try { fs.linkSync(process.execPath, binary); } catch { fs.copyFileSync(process.execPath, binary); }
  const preload = path.join(directory, "terminal.cjs");
  fs.writeFileSync(preload, [
    'if (require("node:path").basename(process.argv[1] || "") === "get") {',
    '  const address = process.argv[2];',
    '  console.log(JSON.stringify({address, parent: address === "t2" ? "t1" : null,',
    '    state: "live", status: {app: "codex"}})); process.exit(0);',
    '}',
  ].join("\n"));
  function run(terminal, event, payload) {
    const env = { ...process.env, HC_TERMINAL_ID: terminal, WATUGONNADO_HANDOFF_DIR: directory,
      PLUGIN_DATA: directory, NODE_OPTIONS: '--require "' + preload.split(path.sep).join('/') + '"' };
    for (const k of Object.keys(env)) if (k.toUpperCase() === "PATH") env[k] = directory + path.delimiter + env[k];
    const result = spawnSync(process.execPath, [guard, "--host=claude", "--event=" + event], {
      env, input: JSON.stringify(payload), encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }
  const body = "Run the assigned checks.";
  const envelope = '<hc from="t1 lead" reach="hc send t1">' + body + "</hc>";
  function mode(session_id, prompt) {
    return run("t2", "UserPromptSubmit", {session_id, prompt}).hookSpecificOutput.additionalContext;
  }
  assert.match(mode("pasted", envelope), /Step-by-Step/);
  run("t1", "PreToolUse", {session_id: "parent", tool_name: "PowerShell", tool_input: {command: "hc send t2 '" + body + "'"}});
  assert.match(mode("assigned", body), /Autopilot/);
  assert.match(mode("replayed", envelope), /Step-by-Step/);
});
