#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CRITICAL_TOOL_RE =
  /^(invoke_subagent|run_workflow|swarm|manage_subagents|agent|task|spawn_agent|send_input|write_file|edit_file|write_to_file|replace_file_content|multi_replace_file_content|write|edit|multiedit|apply_patch|notebookedit)$/i;

const FATAL_ERROR_RE =
  /model|slug|quota|capacity|rate.?limit|unauthorized|forbidden|permission\s+denied|not\s+supported|unsupported/i;

const FAIL_FAST_PROMPT_RE =
  /실패\s*(시|하면|할\s*때).*(중단|멈춰|정지|스톱)|안\s*되면.*(멈춰|중단|정지)|fail[- ]?fast|stop\s+on\s+fail/i;

const EXIT_ONE_TEXT_RE = /(?:exit\s*(?:code|status)|code)\s*:?\s*1\b|^exit\s*1$/i;
const BENIGN_SINGLE_PROBES = new Set([
  "grep",
  "grep.exe",
  "rg",
  "rg.exe",
  "findstr",
  "findstr.exe",
  "select-string",
  "test-path",
  "where",
  "where.exe",
  "which",
  "which.exe",
]);
const PURE_ECHO_CMDS = new Set(["echo", "printf", "write-output", "write-host"]);

function hasUnquotedShellChain(str) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === "`" || (ch === "\\" && (str[i + 1] === '"' || str[i + 1] === "\\"))) {
        i += 1;
        continue;
      }
      if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
    } else if (ch === '"') {
      inDouble = true;
    } else if (
      ch === ";" ||
      ch === "&" ||
      ch === "|" ||
      ch === "`" ||
      ch === "\r" ||
      ch === "\n" ||
      (ch === "$" && str[i + 1] === "(")
    ) {
      return true;
    }
  }
  return inSingle || inDouble;
}

function stripOuterQuotes(s) {
  const t = s.trim();
  if (
    (t.startsWith('"') && t.endsWith('"') && t.length >= 2) ||
    (t.startsWith("'") && t.endsWith("'") && t.length >= 2)
  ) {
    return t.slice(1, -1).trim();
  }
  return t;
}

function unwrapShellCommand(cmd) {
  let cur = String(cmd || "").trim();
  for (let depth = 0; depth < 3; depth += 1) {
    let next = cur;
    const cmdMatch = next.match(/^(?:cmd(?:\.exe)?)\s+(?:\/[a-zA-Z0-9]+\s+)*\/[cCkK]\s+([\s\S]+)$/i);
    const psMatch = next.match(
      /^(?:powershell(?:\.exe)?|pwsh(?:\.exe)?)\s+(?:-(?:NoProfile|NoLogo|NonInteractive|ExecutionPolicy\s+\S+|InputFormat\s+\S+|OutputFormat\s+\S+|WindowStyle\s+\S+|Sta|Mta)\s+)*(?:-(?:Command|c)\s+)?([\s\S]+)$/i
    );
    const shMatch = next.match(/^(?:bash|sh|zsh)(?:\.exe)?\s+(?:-[a-zA-Z]+\s+)*-c\s+([\s\S]+)$/i);
    if (cmdMatch) {
      next = stripOuterQuotes(cmdMatch[1]);
    } else if (psMatch && /^(?:powershell|pwsh)/i.test(next)) {
      next = stripOuterQuotes(psMatch[1]);
    } else if (shMatch) {
      next = stripOuterQuotes(shMatch[1]);
    } else {
      break;
    }
    if (next === cur) break;
    cur = next;
  }
  return cur;
}

function extractLeadingToken(str) {
  const m = str.match(/^"([^"]+)"(?=$|\s)|^'([^']+)'(?=$|\s)|^(\S+)/);
  if (!m) return { exe: "", rest: "" };
  const raw = m[1] || m[2] || m[3] || "";
  const exe = path.basename(raw).toLowerCase();
  const rest = str.slice(m[0].length).trim();
  return { exe, rest };
}

function isBenignProbeCommand(cmd) {
  const unwrapped = unwrapShellCommand(cmd);
  if (!unwrapped || hasUnquotedShellChain(unwrapped)) return false;
  const { exe, rest } = extractLeadingToken(unwrapped);
  if (BENIGN_SINGLE_PROBES.has(exe)) return true;
  if ((exe === "test" || exe === "test.exe") && /^-[efd](?=$|\s)/.test(rest)) return true;
  if ((exe === "git" || exe === "git.exe") && /^diff\s+--quiet(?=$|\s)/i.test(rest)) return true;
  return false;
}

const EN_DIRECTIVE_RE =
  /\b(?:reply|respond|answer|write)\s+in\s+english\b|\benglish\s+(?:only|please)\b|영어로\s*(?:답변|대답|작성|말해)/i;
const KO_DIRECTIVE_RE =
  /\b(?:reply|respond|answer|write)\s+in\s+korean\b|\bkorean\s+(?:only|please)\b|한국어로|한글로|답변은\s*한글/i;

function parseArgs(argv) {
  const opts = { host: "", event: "" };
  for (const arg of argv) {
    if (arg.startsWith("--host=")) opts.host = arg.slice(7);
    else if (arg.startsWith("--event=")) opts.event = arg.slice(8);
  }
  return opts;
}

function readPayload() {
  try {
    const raw = fs.readFileSync(0, "utf8").replace(/^\uFEFF/, "").trim();
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function detectHost(cli, payload) {
  if (cli.host === "antigravity" || cli.host === "claude" || cli.host === "codex") {
    return cli.host;
  }
  if (typeof payload.hookEventName === "string") {
    return "antigravity";
  }
  if (typeof payload.turn_id === "string" || payload.tool_name === "exec_command") {
    return "codex";
  }
  if (
    process.env.CLAUDECODE ||
    process.env.CLAUDE_PROJECT_DIR ||
    payload.hook_event_name === "PostToolUseFailure"
  ) {
    return "claude";
  }
  if (process.env.CODEX_HOME || process.env.CODEX_THREAD_ID) {
    return "codex";
  }
  return "claude";
}

function getStateFile(sessionId) {
  const baseDir =
    process.env.PLUGIN_DATA ||
    process.env.CLAUDE_PLUGIN_DATA ||
    path.join(os.tmpdir(), "watugonnado-guard");
  fs.mkdirSync(baseDir, { recursive: true });
  const hash = crypto
    .createHash("sha256")
    .update(String(sessionId || "default"))
    .digest("hex")
    .slice(0, 16);
  return path.join(baseDir, `${hash}.json`);
}

function loadState(filePath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
    return {
      failFastRequested: Boolean(parsed.failFastRequested),
      consecutiveFailures: Number(parsed.consecutiveFailures) || 0,
      seenToolIds: Array.isArray(parsed.seenToolIds) ? parsed.seenToolIds : [],
      lang: parsed.lang === "en" ? "en" : "ko",
      lastUserInput: typeof parsed.lastUserInput === "string" ? parsed.lastUserInput : "",
    };
  } catch {
    return {
      failFastRequested: false,
      consecutiveFailures: 0,
      seenToolIds: [],
      lang: "ko",
      lastUserInput: "",
    };
  }
}

function saveState(filePath, state) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(state), "utf8");
  } catch {
    // Ignore state persistence failures rather than crashing host hooks
  }
}

function detectLang(text, fallback = "ko") {
  const s = String(text || "").trim();
  if (!s) return fallback;
  const stripped = s
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/"[^"\r\n]*[\\/][^"\r\n]*"|'[^'\r\n]*[\\/][^'\r\n]*'/g, " ")
    .replace(/(?:[A-Za-z]:)?(?:[\\/][^\s"'`<>]+)+/g, " ")
    .replace(/[^\s"'`<>]+\.[A-Za-z0-9]{1,8}(?=[\s.,;!?)'"`]|$)/g, " ");
  if (EN_DIRECTIVE_RE.test(stripped)) return "en";
  if (KO_DIRECTIVE_RE.test(stripped)) return "ko";
  const hangulCount = (stripped.match(/[가-힣]/g) || []).length;
  const enWords = (stripped.match(/\b[A-Za-z]{2,}\b/g) || []).length;
  if (hangulCount > 0 && (enWords === 0 || hangulCount >= enWords)) return "ko";
  if (enWords > 0) return "en";
  return fallback;
}

function extractCommandString(payload) {
  const args = payload.toolCall?.args || payload.tool_input || {};
  return String(args.CommandLine || args.command || args.cmd || "");
}

function isPureEchoCommand(cmd) {
  const unwrapped = unwrapShellCommand(cmd);
  if (!unwrapped || hasUnquotedShellChain(unwrapped)) return false;
  const { exe } = extractLeadingToken(unwrapped);
  return PURE_ECHO_CMDS.has(exe);
}

function findCodexRolloutFile(payload) {
  if (typeof payload.transcript_path === "string" && payload.transcript_path) {
    if (fs.existsSync(payload.transcript_path)) return payload.transcript_path;
  }
  const sessionId = String(payload.session_id || "");
  if (!/^[a-zA-Z0-9_-]{8,}$/.test(sessionId)) return null;
  const codexHome = process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  const sessionsDir = path.join(codexHome, "sessions");
  if (!fs.existsSync(sessionsDir)) return null;
  const suffix = `-${sessionId}.jsonl`;
  const stack = [{ dir: sessionsDir, depth: 0 }];
  while (stack.length > 0) {
    const { dir, depth } = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isFile() && ent.name.endsWith(suffix)) {
        return full;
      }
      if (ent.isDirectory() && depth < 4) {
        stack.push({ dir: full, depth: depth + 1 });
      }
    }
  }
  return null;
}

function lookupCodexExitCode(payload) {
  const toolUseId = String(payload.tool_use_id || "");
  if (!toolUseId) return null;
  const rolloutPath = findCodexRolloutFile(payload);
  if (!rolloutPath) return null;
  try {
    const stat = fs.statSync(rolloutPath);
    const readBytes = Math.min(stat.size, 131_072);
    if (readBytes <= 0) return null;
    const fd = fs.openSync(rolloutPath, "r");
    let tail = "";
    try {
      const buf = Buffer.allocUnsafe(readBytes);
      fs.readSync(fd, buf, 0, readBytes, stat.size - readBytes);
      tail = buf.toString("utf8");
    } finally {
      fs.closeSync(fd);
    }
    const lines = tail.split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const line = lines[i];
      if (!line || !line.includes(toolUseId) || !line.includes("CommandExecution")) {
        continue;
      }
      try {
        const obj = JSON.parse(line);
        const item = obj?.payload?.item;
        if (
          obj?.payload?.type === "item_completed" &&
          item?.type === "CommandExecution" &&
          item?.id === toolUseId &&
          typeof item.exit_code === "number"
        ) {
          return item.exit_code;
        }
      } catch {
        // Ignore partial line at slice boundary
      }
    }
  } catch {
    return null;
  }
  return null;
}

function extractExitCode(resp) {
  if (!resp || typeof resp !== "object") return null;
  if (typeof resp.exitCode === "number") return resp.exitCode;
  if (typeof resp.exit_code === "number") return resp.exit_code;
  if (typeof resp.code === "number") return resp.code;
  return null;
}

function extractFailureFromObject(resp, cmd) {
  if (resp.isError === true || resp.is_error === true || resp.success === false) {
    return String(resp.error || resp.stderr || resp.message || "Tool execution failed");
  }
  const exitCode = extractExitCode(resp);
  if (exitCode !== null && exitCode !== 0) {
    if (exitCode === 1 && isBenignProbeCommand(cmd)) {
      return { benignProbe: true, message: `exit status ${exitCode}` };
    }
    return String(resp.stderr || resp.error || `Command exited with status ${exitCode}`);
  }
  return null;
}

function extractFailureFromString(respStr, cmd) {
  const trimmed = respStr.trim();
  if (!trimmed) return null;
  if (isPureEchoCommand(cmd)) {
    return null;
  }
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object") {
        return extractFailureFromObject(parsed, cmd);
      }
    } catch {
      // Fall through to structured exit text matching
    }
  }
  const exitMatch =
    trimmed.match(/Process exited with code\s+(-?\d+)/i) ||
    trimmed.match(/Exit code:\s*(-?\d+)/i);
  if (exitMatch) {
    const code = Number(exitMatch[1]);
    if (code !== 0) {
      if (code === 1 && isBenignProbeCommand(cmd)) {
        return { benignProbe: true, message: `exit status ${code}` };
      }
      return trimmed.slice(0, 240);
    }
  }
  const failedTestsMatch = trimmed.match(/\b([1-9]\d*)\s+tests?\s+failed\b/i);
  if (failedTestsMatch) {
    return trimmed.slice(0, 240);
  }
  return null;
}

function extractFailure(payload, event, host) {
  const cmd = extractCommandString(payload);
  if (host === "antigravity") {
    if (!payload.error) return null;
    const errText = String(payload.error);
    if (isBenignProbeCommand(cmd) && EXIT_ONE_TEXT_RE.test(errText)) {
      return { benignProbe: true, message: errText };
    }
    return errText;
  }
  if (event === "PostToolUseFailure") {
    if (typeof payload.tool_response === "object" && payload.tool_response !== null) {
      const objFailure = extractFailureFromObject(payload.tool_response, cmd);
      if (objFailure) return objFailure;
    }
    const errText = payload.error
      ? String(payload.error)
      : typeof payload.tool_response === "string" && payload.tool_response
        ? payload.tool_response
        : "Tool execution failed";
    if (isBenignProbeCommand(cmd) && EXIT_ONE_TEXT_RE.test(errText)) {
      return { benignProbe: true, message: errText };
    }
    return errText;
  }
  if (payload.error) return String(payload.error);
  if (payload.is_error === true) return "Tool returned is_error=true";
  const resp = payload.tool_response;
  if (host === "codex" && typeof resp === "string") {
    const exactExitCode = lookupCodexExitCode(payload);
    if (exactExitCode !== null) {
      if (exactExitCode === 0) return null;
      if (exactExitCode === 1 && isBenignProbeCommand(cmd)) {
        return { benignProbe: true, message: `exit status ${exactExitCode}` };
      }
      return resp.trim() ? resp.trim().slice(0, 240) : `Command exited with status ${exactExitCode}`;
    }
  }
  if (typeof resp === "string") {
    return extractFailureFromString(resp, cmd);
  }
  if (resp && typeof resp === "object") {
    return extractFailureFromObject(resp, cmd);
  }
  return null;
}

function buildAbortReason(toolName, errorText, lang) {
  const cleanErr = String(errorText || "unknown error")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
  const name = toolName || "action";
  if (lang === "en") {
    return `(Watugonnado Fail-Fast) Action '${name}' failed; halting immediately without fallback: ${cleanErr}`;
  }
  return `(Watugonnado 즉시 중단) '${name}' 행동이 실패하여 임의 우회 없이 즉시 중단합니다: ${cleanErr}`;
}

function getAbortFile(stateFile) {
  return stateFile.replace(/\.json$/, ".abort.json");
}

function readAbort(abortFile) {
  try {
    const parsed = JSON.parse(fs.readFileSync(abortFile, "utf8").replace(/^\uFEFF/, ""));
    return parsed && typeof parsed.reason === "string" ? parsed : null;
  } catch {
    return null;
  }
}

function writeAbort(abortFile, abortObj) {
  try {
    fs.writeFileSync(abortFile, JSON.stringify(abortObj), "utf8");
  } catch {
    // Ignore abort persistence failures
  }
}

function clearAbort(abortFile) {
  try {
    if (fs.existsSync(abortFile)) fs.unlinkSync(abortFile);
  } catch {
    // Ignore abort cleanup failures
  }
}

function getPendingAbort(abortFile) {
  return readAbort(abortFile);
}

function out(obj) {
  process.stdout.write(JSON.stringify(obj));
}

function handleAntigravity(event, payload, stateFile, abortFile, state) {
  if (event === "PreInvocation") {
    const invNum =
      typeof payload.invocationNum === "number" ? payload.invocationNum : null;
    const userText =
      typeof payload.lastUserInput === "string" ? payload.lastUserInput : "";
    const pending = getPendingAbort(abortFile);
    const activeInput = pending?.lastUserInput || state.lastUserInput;
    const isNewPrompt =
      invNum === 0 || (userText !== "" && userText !== activeInput);
    if (isNewPrompt) {
      state.consecutiveFailures = 0;
      state.seenToolIds = [];
      state.failFastRequested = FAIL_FAST_PROMPT_RE.test(userText);
      state.lang = detectLang(userText, state.lang);
      state.lastUserInput = userText;
      clearAbort(abortFile);
      saveState(stateFile, state);
      out({});
      return;
    }
    if (pending) {
      // Keep abort active until a new user turn (invocationNum === 0 or changed lastUserInput)
      out({
        injectSteps: [{ errorMessage: { userMessage: pending.reason } }],
        terminationBehavior: "terminate",
      });
      return;
    }
    out({});
    return;
  }

  if (event === "PostInvocation") {
    const userText =
      typeof payload.lastUserInput === "string" ? payload.lastUserInput : "";
    const pending = getPendingAbort(abortFile);
    const activeInput = pending?.lastUserInput || state.lastUserInput;
    if (userText !== "" && userText !== activeInput) {
      state.consecutiveFailures = 0;
      state.seenToolIds = [];
      state.failFastRequested = FAIL_FAST_PROMPT_RE.test(userText);
      state.lang = detectLang(userText, state.lang);
      state.lastUserInput = userText;
      clearAbort(abortFile);
      saveState(stateFile, state);
      out({});
      return;
    }
    if (pending) {
      out({
        injectSteps: [{ errorMessage: { userMessage: pending.reason } }],
        terminationBehavior: "terminate",
      });
      return;
    }
    out({});
    return;
  }

  if (event === "PostToolUse") {
    const toolId = String(payload.toolCall?.id || "");
    const toolName = String(payload.toolCall?.name || "");
    if (toolId && state.seenToolIds.includes(toolId)) {
      out({});
      return;
    }
    const failure = extractFailure(payload, event, "antigravity");
    if (!failure) {
      // Read-only on success so a late success from an earlier turn can never race with state/abort
      out({});
      return;
    }
    if (typeof failure === "object" && failure.benignProbe && !state.failFastRequested) {
      out({});
      return;
    }
    if (toolId) {
      state.seenToolIds = [...state.seenToolIds.slice(-31), toolId];
    }
    state.consecutiveFailures += 1;
    const userText = String(payload.lastUserInput || "");
    if (FAIL_FAST_PROMPT_RE.test(userText)) {
      state.failFastRequested = true;
    }
    if (userText.trim()) {
      state.lang = detectLang(userText, state.lang);
      state.lastUserInput = userText;
    }
    const errMsg = typeof failure === "string" ? failure : failure.message;
    if (
      state.failFastRequested ||
      CRITICAL_TOOL_RE.test(toolName) ||
      FATAL_ERROR_RE.test(errMsg) ||
      state.consecutiveFailures >= 1
    ) {
      writeAbort(abortFile, {
        reason: buildAbortReason(toolName, errMsg, state.lang),
        ts: Date.now(),
        lastUserInput: state.lastUserInput,
      });
    }
    saveState(stateFile, state);
    out({});
    return;
  }

  out({});
}

function handleClaudeOrCodex(host, event, payload, stateFile, abortFile, state) {
  if (event === "UserPromptSubmit") {
    const promptText = String(payload.prompt || payload.user_prompt || "");
    state.consecutiveFailures = 0;
    state.seenToolIds = [];
    state.failFastRequested = FAIL_FAST_PROMPT_RE.test(promptText);
    state.lang = detectLang(promptText, state.lang);
    state.lastUserInput = promptText;
    clearAbort(abortFile);
    saveState(stateFile, state);
    out({});
    return;
  }

  if (event === "PreToolUse") {
    const pending = getPendingAbort(abortFile);
    if (pending) {
      process.stderr.write(pending.reason + "\n");
      process.exit(2);
    }
    out({});
    return;
  }

  if (event === "PostToolUseFailure" || event === "PostToolUse") {
    const toolId = String(payload.tool_use_id || "");
    const toolName = String(payload.tool_name || "");
    if (toolId && state.seenToolIds.includes(toolId)) {
      out({});
      return;
    }
    const failure = extractFailure(payload, event, host);
    if (!failure) {
      // Read-only on success so a late success from an earlier turn can never race with state/abort
      out({});
      return;
    }
    if (typeof failure === "object" && failure.benignProbe && !state.failFastRequested) {
      out({});
      return;
    }
    if (toolId) {
      state.seenToolIds = [...state.seenToolIds.slice(-31), toolId];
    }
    state.consecutiveFailures += 1;
    const errMsg = typeof failure === "string" ? failure : failure.message;
    const shouldAbort =
      state.failFastRequested ||
      CRITICAL_TOOL_RE.test(toolName) ||
      FATAL_ERROR_RE.test(errMsg) ||
      state.consecutiveFailures >= 1;

    if (shouldAbort) {
      const reason = buildAbortReason(toolName, errMsg, state.lang);
      writeAbort(abortFile, { reason, ts: Date.now() });
      saveState(stateFile, state);
      out({
        continue: false,
        stopReason: reason,
      });
      return;
    }

    saveState(stateFile, state);
    out({});
    return;
  }

  out({});
}

function main() {
  const cli = parseArgs(process.argv.slice(2));
  const payload = readPayload();
  if (!payload) {
    out({});
    return;
  }

  const host = detectHost(cli, payload);
  const event = payload.hookEventName || payload.hook_event_name || cli.event || "";
  const sessionId = payload.conversationId || payload.session_id || "default";
  const stateFile = getStateFile(sessionId);
  const abortFile = getAbortFile(stateFile);
  const state = loadState(stateFile);

  if (host === "antigravity") {
    handleAntigravity(event, payload, stateFile, abortFile, state);
  } else {
    handleClaudeOrCodex(host, event, payload, stateFile, abortFile, state);
  }
}

main();
