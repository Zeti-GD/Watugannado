#!/usr/bin/env node
// Checks a Watugonnado install on this machine. Changes nothing outside a temp folder.
//   node scripts/doctor.mjs [--home <dir>]
// It runs the hooks the way the hosts do, so a pass means the guard really loads and decides.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const i = args.indexOf("--home");
const home = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : os.homedir());
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NAME = "watugonnado";
const list = p => { try { return fs.readdirSync(p); } catch { return []; } };
const read = p => { try { return fs.readFileSync(p, "utf8"); } catch { return null; } };
const hashOf = dir => {
  const h = crypto.createHash("sha256");
  for (const f of ["watugonnado-guard.mjs", "handoff.mjs", "session-policy.mjs"]) h.update(read(path.join(dir, "hooks", f)) ?? "missing:" + f);
  return h.digest("hex").slice(0, 12);
};
let failed = 0;
const report = (ok, name, detail = "") => { if (ok === false) failed++; console.log(`${ok === true ? "PASS" : ok === false ? "FAIL" : "NOTE"}  ${name}${detail ? "  " + detail : ""}`); };

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "watugonnado-doctor-"));
// The child sees the chosen home and no host-provided plugin root, like a hook started by a host
// that passes none. It runs from a neutral folder so the `.` fallback cannot hide a broken lookup.
const baseEnv = { ...process.env, HOME: home, USERPROFILE: home, PLUGIN_DATA: path.join(temp, "state"), WATUGONNADO_HANDOFF_DIR: path.join(temp, "handoffs") };
for (const k of ["CLAUDE_PLUGIN_ROOT", "PLUGIN_ROOT", "CLAUDE_PLUGIN_DATA", "HC_TERMINAL_ID", "WATUGONNADO_ASSIGNMENT"]) delete baseEnv[k];

// 1. Requirements
const major = Number(process.versions.node.split(".")[0]);
report(major >= 18, "Node.js 18 or newer", "found " + process.versions.node);
const hc = spawnSync("hc", ["--version"], { encoding: "utf8", timeout: 3000, windowsHide: true });
report(hc.status === 0 ? true : null, "Herdr (hc)", hc.status === 0 ? (hc.stdout || "").trim() : "not found: terminal handoff (assign) is unavailable, the launch token still works");

// 2. Installed copies
const copies = [];
for (const c of [".codex", ".claude"]) {
  const base = path.join(home, c, "plugins", "cache");
  for (const m of list(base)) for (const d of list(path.join(base, m))) if (d.toLowerCase() === NAME) for (const v of list(path.join(base, m, d))) copies.push(path.join(base, m, d, v));
}
for (const base of [path.join(home, ".agents", "plugins"), path.join(home, ".gemini", "config", "plugins")]) {
  for (const d of list(base)) if (d.toLowerCase() === NAME) copies.push(path.join(base, d));
}
const mine = hashOf(here);
report(copies.length > 0, "installed copies found", String(copies.length));
for (const c of copies) report(hashOf(c) === mine ? true : null, "copy", `${c}  ${hashOf(c) === mine ? "same as this folder" : "DIFFERS from this folder (run scripts/install.mjs)"}`);

// 3. The Claude Code / Codex launcher, exactly as written in hooks/hooks.json
function runHook(command, payload, extraEnv = {}) {
  const r = spawnSync(command, { shell: true, cwd: temp, input: JSON.stringify(payload), encoding: "utf8", timeout: 15000, env: { ...baseEnv, ...extraEnv } });
  return { status: r.status, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
const hooks = JSON.parse(read(path.join(here, "hooks", "hooks.json")) || "{}").hooks || {};
const promptCmd = hooks.UserPromptSubmit?.[0]?.hooks?.[0]?.command;
if (!promptCmd) report(false, "hooks/hooks.json has a UserPromptSubmit command");
else {
  let r = runHook(promptCmd, { session_id: "doctor-" + crypto.randomUUID(), prompt: "doctor check" });
  report(r.status === 0 && /Watugonnado session mode: Step-by-Step\./.test(r.out), "launcher finds the plugin and the guard answers", r.status === 0 ? "" : `exit ${r.status} ${r.err}`);

  // 4. Handoff: a launch token must start Autopilot, a wrong task must not.
  const task = "Doctor check task.\nSecond line.";
  const t = spawnSync(process.execPath, [path.join(here, "hooks", "handoff.mjs"), "token", task], { encoding: "utf8", env: baseEnv });
  const id = (t.stdout || "").trim().split("=")[1];
  report(Boolean(id), "handoff helper creates a receipt", id ? "" : (t.stderr || "").trim());
  if (id) {
    r = runHook(promptCmd, { session_id: "doctor-" + crypto.randomUUID(), prompt: "A different task." }, { WATUGONNADO_ASSIGNMENT: id });
    report(/Step-by-Step\./.test(r.out) && /body-mismatch/.test(r.out), "an unproven task stays in Step-by-Step with a reason");
    r = runHook(promptCmd, { session_id: "doctor-" + crypto.randomUUID(), prompt: task }, { WATUGONNADO_ASSIGNMENT: id });
    report(/Watugonnado session mode: Autopilot\./.test(r.out), "a verified assignment starts Autopilot", r.out.slice(0, 80));
  }
  const pre = hooks.PreToolUse?.[0]?.hooks?.[0]?.command;
  if (pre) {
    r = runHook(pre, { session_id: "doctor-" + crypto.randomUUID(), tool_name: "Bash", tool_input: { command: "git reset --hard" } });
    report(r.status === 2, "a destructive command is blocked", "exit " + r.status);
  }
}

// 5. Always-on rules
const rules = (read(path.join(here, "rules", "AGENTS.md")) || "").trim();
const flat = s => (s || "").replace(/\r\n/g, "\n").trim();
if (fs.existsSync(path.join(home, ".claude"))) {
  const got = read(path.join(home, ".claude", "rules", "watugonnado.md"));
  report(got === null ? false : flat(got) === flat(rules) ? true : null, "Claude Code rules", got === null ? "missing: run scripts/install.mjs" : flat(got) === flat(rules) ? "current" : "present but different from rules/AGENTS.md");
}
if (fs.existsSync(path.join(home, ".codex"))) {
  const got = read(path.join(home, ".codex", "AGENTS.md")) || "";
  const m = got.match(/<!-- watugonnado:start[^>]*-->\r?\n([\s\S]*?)<!-- watugonnado:end -->/);
  report(m ? (flat(m[1]) === flat(rules) ? true : null) : /Watugonnado/.test(got) ? null : false, "Codex rules",
    m ? (flat(m[1]) === flat(rules) ? "current" : "block present but different") : /Watugonnado/.test(got) ? "present without markers: cannot tell whether it is current" : "missing: run scripts/install.mjs");
}
if (fs.existsSync(path.join(home, ".gemini"))) {
  const got = read(path.join(home, ".gemini", "config", "plugins", "Watugonnado", "rules", "AGENTS.md"));
  report(got === null ? false : flat(got) === flat(rules) ? true : null, "Antigravity plugin rules", got === null ? "missing: run scripts/install.mjs" : flat(got) === flat(rules) ? "current" : "present but different");
}

try { fs.rmSync(temp, { recursive: true, force: true }); } catch {}
console.log(failed ? `\n${failed} check(s) failed.` : "\nNo failed checks.");
process.exitCode = failed ? 1 : 0;
