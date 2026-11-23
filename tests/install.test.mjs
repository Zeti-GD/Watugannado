// A fresh machine: the launcher must find the plugin under any marketplace name and version,
// and the installer must set up rules without touching what the user already has.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const script = name => path.join(root, "scripts", name);
const hooks = JSON.parse(fs.readFileSync(path.join(root, "hooks", "hooks.json"), "utf8")).hooks;
const ITEMS = [".claude-plugin", ".codex-plugin", "hooks", "rules", "skills", "scripts", "hooks.json", "plugin.json"];

function freshHome(t, hosts = [".claude", ".codex", ".gemini"]) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "watu-home-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  for (const h of hosts) fs.mkdirSync(path.join(home, h));
  return home;
}
function envFor(home) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, PLUGIN_DATA: path.join(home, "state"), WATUGONNADO_HANDOFF_DIR: path.join(home, "handoffs") };
  for (const k of ["CLAUDE_PLUGIN_ROOT", "PLUGIN_ROOT", "CLAUDE_PLUGIN_DATA", "HC_TERMINAL_ID", "WATUGONNADO_ASSIGNMENT"]) delete env[k];
  return env;
}
const node = (home, file, ...args) => spawnSync(process.execPath, [file, ...args], { encoding: "utf8", env: envFor(home) });
function launch(home, event, payload) {
  // The command string exactly as a host would run it, from a folder that is not the plugin.
  return spawnSync(hooks[event][0].hooks[0].command, { shell: true, cwd: home, input: JSON.stringify(payload), encoding: "utf8", env: envFor(home) });
}
function copyPlugin(target) {
  fs.mkdirSync(target, { recursive: true });
  for (const item of ITEMS) fs.cpSync(path.join(root, item), path.join(target, item), { recursive: true });
}

test("hooks/hooks.json carries the current launcher", () => {
  const r = spawnSync(process.execPath, [script("build-hooks.mjs"), "--check"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("the launcher finds the plugin under any marketplace name and version", t => {
  for (const [host, market, version, folder] of [[".codex", "some-other-market", "7.0.0", "Watugonnado"], [".claude", "github-zeti", "2.3.4", "watugonnado"]]) {
    const home = freshHome(t);
    copyPlugin(path.join(home, host, "plugins", "cache", market, folder, version));
    const r = launch(home, "UserPromptSubmit", { session_id: "fresh", prompt: "hello" });
    assert.equal(r.status, 0, `${host}: ${r.stderr}`);
    assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /^Watugonnado session mode: Step-by-Step\./, host);
  }
});

test("a missing plugin fails loudly instead of running nothing", t => {
  const home = freshHome(t);
  const r = launch(home, "PreToolUse", { session_id: "none", tool_name: "Bash", tool_input: { command: "echo hi" } });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Watugonnado guard not found/);
});

test("install sets up three hosts and keeps what the user already had", t => {
  const home = freshHome(t);
  const mine = "# My Codex notes\n\nKeep answers short.\n";
  fs.writeFileSync(path.join(home, ".codex", "AGENTS.md"), mine);
  const market = path.join(home, ".agents", "plugins", ".claude-plugin", "marketplace.json");
  fs.mkdirSync(path.dirname(market), { recursive: true });
  fs.writeFileSync(market, JSON.stringify({ name: "my-market", owner: { name: "me" }, plugins: [{ name: "other", source: "./other" }] }));
  // Copies the hosts cached earlier, under names this repository never mentions.
  const cached = path.join(home, ".claude", "plugins", "cache", "my-market", "Watugonnado", "0.9.0");
  fs.mkdirSync(cached, { recursive: true });

  const first = node(home, script("install.mjs"), "--home", home);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  for (const dir of [path.join(home, ".agents", "plugins", "Watugonnado"), path.join(home, ".gemini", "config", "plugins", "Watugonnado"), cached]) {
    for (const f of ["hooks/watugonnado-guard.mjs", "hooks/handoff.mjs", "hooks/session-policy.mjs", "hooks/hooks.json", "rules/AGENTS.md", "skills/watugonnado/SKILL.md"]) {
      assert.ok(fs.existsSync(path.join(dir, f)), path.join(dir, f));
    }
  }
  const listed = JSON.parse(fs.readFileSync(market, "utf8"));
  assert.equal(listed.name, "my-market");
  assert.deepEqual(listed.plugins.map(p => p.name).sort(), ["Watugonnado", "other"]);
  assert.match(first.stdout, /Watugonnado@my-market|restart the session/);
  const rules = fs.readFileSync(path.join(root, "rules", "AGENTS.md"), "utf8").trim();
  assert.equal(fs.readFileSync(path.join(home, ".claude", "rules", "watugonnado.md"), "utf8").trim(), rules);
  let codex = fs.readFileSync(path.join(home, ".codex", "AGENTS.md"), "utf8");
  assert.ok(codex.startsWith(mine), "the user's own notes stay first and unchanged");
  assert.ok(codex.includes(rules));

  const second = node(home, script("install.mjs"), "--home", home);
  assert.equal(second.status, 0, second.stderr);
  codex = fs.readFileSync(path.join(home, ".codex", "AGENTS.md"), "utf8");
  assert.equal(codex.split("<!-- watugonnado:start").length - 1, 1, "a second run replaces the block, it does not add another");
  assert.ok(codex.startsWith(mine));

  const check = node(home, script("doctor.mjs"), "--home", home);
  assert.equal(check.status, 0, check.stdout + check.stderr);
  assert.doesNotMatch(check.stdout, /^FAIL/m);
  assert.match(check.stdout, /PASS {2}a verified assignment starts Autopilot/);
  assert.match(check.stdout, /PASS {2}a destructive command is blocked/);
});

test("install leaves a hand-pasted Codex section alone and says so", t => {
  const home = freshHome(t, [".codex"]);
  const pasted = "# Notes\n\n# Watugonnado — Persistent Todo\n\nold pasted rules\n";
  fs.writeFileSync(path.join(home, ".codex", "AGENTS.md"), pasted);
  const r = node(home, script("install.mjs"), "--home", home);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.readFileSync(path.join(home, ".codex", "AGENTS.md"), "utf8"), pasted);
  assert.match(r.stdout, /already has a Watugonnado section without markers/);
});

test("install converts an older marked block and keeps the text around it", t => {
  const home = freshHome(t, [".codex"]);
  const before = "Answer truthfully.\n\n---\n\n";
  const after = "\n## My other notes\n";
  fs.writeFileSync(path.join(home, ".codex", "AGENTS.md"), before + "<!-- BEGIN Watugonnado -->\n# Watugonnado — old\nold rules\n<!-- END Watugonnado -->\n" + after);
  const r = node(home, script("install.mjs"), "--home", home);
  assert.equal(r.status, 0, r.stderr);
  const got = fs.readFileSync(path.join(home, ".codex", "AGENTS.md"), "utf8");
  assert.ok(got.startsWith(before), got.slice(0, 80));
  assert.ok(got.endsWith(after));
  assert.doesNotMatch(got, /old rules|BEGIN Watugonnado/);
  assert.ok(got.includes(fs.readFileSync(path.join(root, "rules", "AGENTS.md"), "utf8").trim()));
  assert.match(r.stdout, /replaced older marked rules block/);
});

test("a dry run writes nothing", t => {
  const home = freshHome(t);
  const r = node(home, script("install.mjs"), "--home", home, "--dry-run");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /dry run, nothing written/);
  assert.equal(fs.existsSync(path.join(home, ".agents")), false);
  assert.equal(fs.existsSync(path.join(home, ".claude", "rules")), false);
  assert.equal(fs.existsSync(path.join(home, ".codex", "AGENTS.md")), false);
});
