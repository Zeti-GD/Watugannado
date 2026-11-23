#!/usr/bin/env node
// Installs or refreshes Watugonnado for Claude Code, Codex and Antigravity on this machine.
//   node scripts/install.mjs [--dry-run] [--hosts claude,codex,antigravity] [--home <dir>]
//
// What it does, and nothing else:
//   1. copies the plugin into <home>/.agents/plugins/Watugonnado and lists it in the local
//      marketplace there (one manifest for Claude Code, one for Codex);
//   2. copies the plugin into Antigravity's plugin folder;
//   3. refreshes copies that Claude Code or Codex already cached;
//   4. installs the always-on rules: a file for Claude Code, a marked block in Codex's AGENTS.md.
// It never deletes a file and never edits text outside its own marked block.
// Registering the marketplace in each host is the user's step; the commands are printed at the end.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const flag = name => args.includes(name);
const value = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const dryRun = flag("--dry-run");
const home = path.resolve(value("--home", os.homedir()));
const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NAME = "Watugonnado";
const MARKET = "local-agents";
const ITEMS = [".claude-plugin", ".codex-plugin", "hooks", "rules", "skills", "scripts", "hooks.json", "plugin.json",
  "README.md", "README.ko.md", "README.ja.md", "README.zh.md", "README.es.md"];
const START = "<!-- watugonnado:start (managed by scripts/install.mjs; edits inside are overwritten) -->";
const END = "<!-- watugonnado:end -->";

const exists = p => { try { fs.statSync(p); return true; } catch { return false; } };
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const list = p => { try { return fs.readdirSync(p); } catch { return []; } };
const readJson = (p, fallback) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return fallback; } };
const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const done = [];
const todo = [];
const say = (what, target) => done.push(`${dryRun ? "(plan) " : ""}${what}: ${target}`);

const version = readJson(path.join(source, ".claude-plugin", "plugin.json"), {}).version || "1.0.0";
const description = readJson(path.join(source, ".claude-plugin", "plugin.json"), {}).description || NAME;
const wanted = value("--hosts", "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
const detected = { claude: isDir(path.join(home, ".claude")), codex: isDir(path.join(home, ".codex")), antigravity: isDir(path.join(home, ".gemini")) };
const use = host => (wanted.length ? wanted.includes(host) : detected[host]);

function copyPlugin(target) {
  if (same(source, target)) { say("kept (this is the source)", target); return; }
  if (!dryRun) {
    fs.mkdirSync(target, { recursive: true });
    for (const item of ITEMS) {
      const from = path.join(source, item);
      if (exists(from)) fs.cpSync(from, path.join(target, item), { recursive: true, force: true });
    }
  }
  say("copied plugin to", target);
}

function writeJson(file, data, what) {
  if (!dryRun) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n"); }
  say(what, file);
}

// 1. Local marketplace -----------------------------------------------------------
const marketRoot = path.join(home, ".agents", "plugins");
const pluginDir = path.join(marketRoot, NAME);
copyPlugin(pluginDir);

const claudeMarket = path.join(marketRoot, ".claude-plugin", "marketplace.json");
const cm = readJson(claudeMarket, { name: MARKET, owner: { name: os.userInfo().username }, plugins: [] });
cm.plugins = [...(cm.plugins || []).filter(p => p.name !== NAME), { name: NAME, source: "./" + NAME, description, version }];
writeJson(claudeMarket, cm, "listed in Claude Code marketplace");

const codexMarket = path.join(marketRoot, ".agents", "plugins", "marketplace.json");
const xm = readJson(codexMarket, { name: MARKET, interface: { displayName: "Local Agents Plugins" }, plugins: [] });
xm.plugins = [...(xm.plugins || []).filter(p => p.name !== NAME), { name: NAME, version, source: { source: "local", path: "./" + NAME },
  policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" }, category: "Productivity" }];
writeJson(codexMarket, xm, "listed in Codex marketplace");

// 2. Antigravity reads plugins and their rules/ folder from its own plugin directory.
if (use("antigravity")) copyPlugin(path.join(home, ".gemini", "config", "plugins", NAME));

// 3. Copies the hosts cached at install time, under any marketplace name and version.
for (const host of ["claude", "codex"]) {
  if (!use(host)) continue;
  const cache = path.join(home, "." + host, "plugins", "cache");
  let cached = 0;
  for (const market of list(cache)) {
    for (const dir of list(path.join(cache, market)).filter(d => d.toLowerCase() === NAME.toLowerCase())) {
      for (const v of list(path.join(cache, market, dir))) { copyPlugin(path.join(cache, market, dir, v)); cached++; }
    }
  }
  const marketName = readJson(host === "claude" ? claudeMarket : codexMarket, { name: MARKET }).name || MARKET;
  if (host === "claude") {
    if (!cached) todo.push(`Claude Code: run  /plugin marketplace add ${marketRoot}  then  /plugin install ${NAME}@${marketName}`);
    else todo.push("Claude Code: restart the session so the refreshed hooks load.");
  } else {
    if (!cached) todo.push(`Codex: add the marketplace and enable the plugin in ${path.join(home, ".codex", "config.toml")}:\n` +
      `      [marketplaces.${marketName}]\n      source_type = "local"\n      source = '${marketRoot}'\n\n      [plugins."${NAME}@${marketName}"]\n      enabled = true`);
    todo.push("Codex: open /hooks and approve the Watugonnado hooks. Codex asks again after every update.");
  }
}

// 4. Always-on rules --------------------------------------------------------------
const rules = fs.readFileSync(path.join(source, "rules", "AGENTS.md"), "utf8").trim() + "\n";
if (use("claude")) {
  const file = path.join(home, ".claude", "rules", "watugonnado.md");
  if (!dryRun) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, rules); }
  say("wrote rules", file);
}
if (use("codex")) {
  const file = path.join(home, ".codex", "AGENTS.md");
  const current = exists(file) ? fs.readFileSync(file, "utf8") : "";
  const block = START + "\n" + rules + END + "\n";
  // The current markers, then the older `<!-- BEGIN Watugonnado -->` pair, which is converted.
  const pairs = [[START, END], ["<!-- BEGIN Watugonnado -->", "<!-- END Watugonnado -->"]];
  const pair = pairs.find(([s, e]) => current.indexOf(s) >= 0 && current.indexOf(e) > current.indexOf(s));
  if (pair) {
    const a = current.indexOf(pair[0]), b = current.indexOf(pair[1]);
    if (!dryRun) fs.writeFileSync(file, current.slice(0, a) + block + current.slice(b + pair[1].length).replace(/^\r?\n/, ""));
    say(pair[0] === START ? "replaced rules block in" : "replaced older marked rules block in", file);
  } else if (/^#+ .*Watugonnado/m.test(current)) {
    // Rules pasted by hand earlier. Replacing unmarked text could remove something the user wrote.
    todo.push(`Codex: ${file} already has a Watugonnado section without markers. Replace that section by hand with rules/AGENTS.md, ` +
      "or delete it and run this script again.");
    say("left unchanged (unmarked Watugonnado section found)", file);
  } else {
    if (!dryRun) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, current + (current && !current.endsWith("\n") ? "\n" : "") + (current ? "\n" : "") + block); }
    say("added rules block to", file);
  }
}
if (use("antigravity")) todo.push("Antigravity: start a new conversation so the plugin and its rules load.");

console.log(`Watugonnado ${version} ${dryRun ? "(dry run, nothing written)" : "installed"} for home ${home}`);
console.log("Hosts: " + (["claude", "codex", "antigravity"].filter(use).join(", ") || "none found (use --hosts)"));
for (const line of done) console.log("  - " + line);
if (todo.length) { console.log("Next steps:"); for (const line of todo) console.log("  * " + line); }
console.log("Check: node " + path.join(pluginDir, "scripts", "doctor.mjs"));
