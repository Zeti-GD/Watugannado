#!/usr/bin/env node
// Writes the launcher into hooks/hooks.json (Claude Code and Codex).
//   node scripts/build-hooks.mjs          rewrite hooks/hooks.json
//   node scripts/build-hooks.mjs --check  exit 1 when hooks/hooks.json is out of date
//
// The hosts run each hook as one shell command, so the launcher is a `node -e` one-liner.
// It must find the installed plugin without knowing the marketplace name or the version
// folder, because both differ between machines and change on update.
// Keep the launcher free of double quotes, `$`, backticks and `%`: it sits inside double
// quotes and is passed through cmd.exe, PowerShell or sh depending on the host.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const launcher = [
  "const fs=require('fs'),os=require('os'),p=require('path'),u=require('url');",
  "const h=os.homedir(),g=p.join('hooks','watugonnado-guard.mjs'),n='watugonnado';",
  // Newest guard first, so a refreshed copy wins over a stale cache.
  "const at=d=>{try{return fs.statSync(p.join(d,g)).mtimeMs}catch(e){return 0}};",
  "const ls=d=>{try{return fs.readdirSync(d)}catch(e){return[]}};",
  "const env=[process.env.CLAUDE_PLUGIN_ROOT,process.env.PLUGIN_ROOT].filter(Boolean);",
  "const found=[];",
  // <home>/.codex|.claude/plugins/cache/<any marketplace>/Watugonnado/<any version>
  "for(const c of ['.codex','.claude']){const b=p.join(h,c,'plugins','cache');",
  "for(const m of ls(b))for(const d of ls(p.join(b,m)))if(d.toLowerCase()===n)",
  "for(const v of ls(p.join(b,m,d)))found.push(p.join(b,m,d,v));}",
  // <home>/.agents/plugins/Watugonnado and <home>/.gemini/config/plugins/Watugonnado
  "for(const b of [p.join(h,'.agents','plugins'),p.join(h,'.gemini','config','plugins')])",
  "for(const d of ls(b))if(d.toLowerCase()===n)found.push(p.join(b,d));",
  "found.sort((a,b)=>at(b)-at(a));",
  "const r=[...env,...found,'.'].find(d=>at(d));",
  "if(!r){process.stderr.write('Watugonnado guard not found. Reinstall the plugin or disable it.\\n');process.exit(2);}",
  "import(u.pathToFileURL(p.join(r,g)).href);",
].join("");

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "hooks", "hooks.json");

export function build(current) {
  if (/["$`%]/.test(launcher)) throw new Error("The launcher contains a character that a shell would expand.");
  const config = JSON.parse(current);
  for (const groups of Object.values(config.hooks)) {
    for (const group of groups) {
      for (const hook of group.hooks) {
        const event = hook.command.match(/ -- (--event=[A-Za-z]+)$/);
        if (!event) throw new Error("Unexpected hook command: " + hook.command.slice(0, 60));
        hook.command = 'node -e "' + launcher + '" -- ' + event[1];
      }
    }
  }
  return JSON.stringify(config, null, 2) + "\n";
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const current = fs.readFileSync(file, "utf8");
  const next = build(current);
  if (process.argv.includes("--check")) {
    // A Windows checkout with core.autocrlf=true turns LF into CRLF; that alone is not out of date.
    if (next !== current.replace(/\r\n/g, "\n")) { console.error("hooks/hooks.json is out of date. Run: node scripts/build-hooks.mjs"); process.exit(1); }
    console.log("hooks/hooks.json is up to date.");
  } else {
    fs.writeFileSync(file, next);
    console.log("Wrote " + file);
  }
}
