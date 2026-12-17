#!/usr/bin/env node
import { applyPrompt, contextOutput } from "./session-policy.mjs";
import { notifyBlocked, registerParentSend, takePendingSendWarnings, takeSendWarning } from "./handoff.mjs";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SHELL_TOOL_RE =
  /^(run_command|exec_command|shell|shell_command|local_shell|bash|powershell|cmd|terminal)$/i;

const DESTRUCTIVE_CMD_RE =
  /\bgit\s+reset\s+--hard\b|\bgit\s+push\b[^\r\n;|&]*\s(?:--force(?:-with-lease)?|-f)(?=$|\s)|\bgit\s+clean\b[^\r\n;|&]*-[a-zA-Z]*f|\bgit\s+checkout\s+--\s+\.(?=$|\s)|\bgit\s+restore\b(?![^\r\n;|&]*--staged)[^\r\n;|&]*\s\.(?=$|\s)|\brm\s+(?:-(?:[a-zA-Z]*r[a-zA-Z]*f|[a-zA-Z]*f[a-zA-Z]*r)|(?:-[a-zA-Z]*r|--recursive)\s+(?:-[a-zA-Z]*f|--force)|(?:-[a-zA-Z]*f|--force)\s+(?:-[a-zA-Z]*r|--recursive))\b|(?:\bRemove-Item|\bri|\bdel|\berase|\brd|\brmdir)\b[^\r\n;|&]*-(?:Recurse|r)\b|\bFormat-Volume\b|\bmkfs(?:\.[a-zA-Z0-9]+)?\b|\bdd\s+if=/i;

const DESTRUCTIVE_CMD_CASE_RE = /\bgit\s+branch\s+-D(?=$|\s)/;

const PER_INCIDENT_FAILURE_LIMIT = 3;
const WORKER_FAILURE_LIMIT = 9;
// A fixed script runs as a different command, so its success never matches the failed operation.
// This many successes in a row count as recovery for the worker total.
const WORKER_RECOVERY_SUCCESSES = 10;
const FILE_READ_TOOLS = new Set(["read", "read_file", "view_file"]);
const MISSING_FILE_RE =
  /\b(?:file|path|directory) (?:does not exist|not found)\b|\bENOENT\b|\bno such file or directory\b|\bcannot find the (?:file|path)\b/i;

const EXIT_ONE_TEXT_RE = /^(?:exit\s*(?:code|status)|code)\s*:?\s*1\b|^exit\s*1$/im;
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
const MAX_ROLLOUT_SCAN_BYTES = 8 * 1024 * 1024;
const ROLLOUT_CHUNK_BYTES = 65_536;
const LOCK_STALE_MS = 2000;
const LOCK_MAX_AGE_MS = 15_000;
const LOCK_WAIT_MS = 3000;
const MAX_INDEX_SEQ_AGE = 1024;
const MAX_INDEX_ENTRIES = 8192;
const LOCK_SLEEP_BUF = new Int32Array(new SharedArrayBuffer(4));
const ACTIVE_LOCKS_SYM = Symbol.for("watugonnado.activeLocks");
const ACTIVE_IN_PROCESS_LOCKS =
  globalThis[ACTIVE_LOCKS_SYM] || (globalThis[ACTIVE_LOCKS_SYM] = new Set());

const EN_DIRECTIVE_RE =
  /\b(?:reply|respond|answer|write)\s+in\s+english\b|\benglish\s+(?:only|please)\b|영어로\s*(?:답변|대답|작성|말해)/i;
const KO_DIRECTIVE_RE =
  /\b(?:reply|respond|answer|write)\s+in\s+korean\b|\bkorean\s+(?:only|please)\b|한국어로|한글로|답변은\s*한글/i;

function basenameAny(raw) {
  const parts = String(raw || "").trim().split(/[\\/]+/).filter(Boolean);
  return (parts[parts.length - 1] || "").toLowerCase();
}

function hasUnquotedShellChain(str, isPosix = false) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === "$" && (str[i + 1] === "(" || str[i + 1] === "{")) {
        return true;
      }
      if (isPosix && ch === "`") {
        return true;
      }
      if (!isPosix && ch === "`") {
        i += 1;
        continue;
      }
      if (ch === "\\" && (str[i + 1] === '"' || str[i + 1] === "\\" || str[i + 1] === "$" || str[i + 1] === "`")) {
        i += 1;
        continue;
      }
      if (ch === '"') inDouble = false;
      continue;
    }
    if (isPosix && ch === "\\" && i + 1 < str.length) {
      i += 1;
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
      ch === "<" ||
      ch === ">" ||
      ch === "\r" ||
      ch === "\n" ||
      (ch === "$" && (str[i + 1] === "(" || str[i + 1] === "{"))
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

function extractLeadingToken(str) {
  const m = str.match(/^"([^"]+)"(?=$|\s)|^'([^']+)'(?=$|\s)|^(\S+)/);
  if (!m) return { exe: "", rest: "" };
  const raw = m[1] || m[2] || m[3] || "";
  const exe = basenameAny(raw);
  const rest = str.slice(m[0].length).trim();
  return { exe, rest };
}

function unwrapShellCommand(cmd) {
  let cur = String(cmd || "").trim();
  let isPosix = false;
  for (let depth = 0; depth < 3; depth += 1) {
    const { exe, rest } = extractLeadingToken(cur);
    let next = "";
    if (exe === "cmd" || exe === "cmd.exe") {
      const m = rest.match(/^(?:\/[a-zA-Z0-9]+\s+)*\/[cCkK]\s+([\s\S]+)$/);
      if (m) {
        next = stripOuterQuotes(m[1]);
        isPosix = false;
      }
    } else if (
      exe === "powershell" ||
      exe === "powershell.exe" ||
      exe === "pwsh" ||
      exe === "pwsh.exe"
    ) {
      const m = rest.match(
        /^(?:-(?:NoProfile|NoLogo|NonInteractive|ExecutionPolicy\s+\S+|InputFormat\s+\S+|OutputFormat\s+\S+|WindowStyle\s+\S+|Sta|Mta)\s+)*(?:-(?:Command|c)\s+)?([\s\S]+)$/i
      );
      if (m && !/^-(?:File|f|EncodedCommand|e)\b/i.test(rest)) {
        next = stripOuterQuotes(m[1]);
        isPosix = false;
      }
    } else if (exe === "bash" || exe === "bash.exe" || exe === "sh" || exe === "sh.exe" || exe === "zsh" || exe === "zsh.exe") {
      const m = rest.match(/^(?:-[a-zA-Z]+\s+)*-[a-zA-Z]*c\s+([\s\S]+)$/);
      if (m) {
        next = stripOuterQuotes(m[1]);
        isPosix = true;
      }
    }
    if (!next || next === cur) break;
    cur = next;
  }
  return { unwrapped: cur, isPosix };
}

function isBenignProbeCommand(cmd) {
  const { unwrapped, isPosix } = unwrapShellCommand(cmd);
  if (!unwrapped || hasUnquotedShellChain(unwrapped, isPosix)) return false;
  const { exe, rest } = extractLeadingToken(unwrapped);
  if (BENIGN_SINGLE_PROBES.has(exe)) return true;
  if ((exe === "test" || exe === "test.exe") && /^-[efd](?=$|\s)/.test(rest)) return true;
  if ((exe === "git" || exe === "git.exe") && /^diff\s+--quiet(?=$|\s)/i.test(rest)) return true;
  return false;
}

function isPureEchoCommand(cmd) {
  const { unwrapped, isPosix } = unwrapShellCommand(cmd);
  if (!unwrapped || hasUnquotedShellChain(unwrapped, isPosix)) return false;
  const { exe } = extractLeadingToken(unwrapped);
  return PURE_ECHO_CMDS.has(exe);
}

function parseArgs(argv) {
  const opts = { host: "", event: "" };
  for (const arg of argv) {
    if (arg.startsWith("--host=")) opts.host = arg.slice(7);
    else if (arg.startsWith("--event=")) opts.event = arg.slice(8);
  }
  return opts;
}

function readPayloadResult() {
  let raw = "";
  try {
    raw = fs.readFileSync(0, "utf8").replace(/^\uFEFF/, "").trim();
  } catch (err) {
    return { kind: "malformed", error: String(err?.message || "Failed to read stdin") };
  }
  if (!raw) return { kind: "empty", payload: null };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { kind: "malformed", error: "Hook input must be a JSON object" };
    }
    return { kind: "ok", payload: parsed };
  } catch (err) {
    return { kind: "malformed", error: String(err?.message || "Invalid hook JSON input") };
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

function hashPrompt(text) {
  const s = String(text || "");
  if (!s) return "";
  return crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);
}

function getStateFile(host, sessionId) {
  const baseDir =
    process.env.PLUGIN_DATA ||
    process.env.CLAUDE_PLUGIN_DATA ||
    path.join(os.tmpdir(), "watugonnado-guard");
  try {
    fs.mkdirSync(baseDir, { recursive: true });
  } catch (err) {
    return { stateFile: null, ioError: String(err?.message || err) };
  }
  const key = `${host}:${String(sessionId || "default")}`;
  const hash = crypto.createHash("sha256").update(key).digest("hex").slice(0, 16);
  return { stateFile: path.join(baseDir, `${hash}.json`), ioError: null };
}

function getEmergencyAbortFile(stateFile) {
  if (!stateFile) return null;
  const base = path.basename(stateFile).replace(/\.json$/, ".abort.json");
  return path.join(os.tmpdir(), "watugonnado-guard-emergency", base);
}

function writeEmergencyAbort(abortFile, abortObj) {
  const emPath = getEmergencyAbortFile(abortFile ? abortFile.replace(/\.abort\.json$/, ".json") : null);
  if (!emPath) return { ok: false, error: "Emergency path unavailable" };
  try {
    fs.mkdirSync(path.dirname(emPath), { recursive: true });
    return atomicWriteJson(emPath, abortObj);
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

function defaultState() {
  return {
    failFastRequested: false,
    origin: "",
    mode: "Step-by-Step",
    assignment: null,
    suspended: {},
    workerFailures: {},
    workerSuccesses: {},
    inheritedFailures: 0,
    failureCountsBySig: {},
    seenToolIds: [],
    activePromptToolKeys: [],
    retiredToolKeys: [],
    lang: "ko",
    promptHash: "",
    retiredPromptHashes: [],
    userStep: -1,
    activeTurnId: "",
    turnPromptHashes: [],
    lastObservedTurnId: "",
    retiredTurnIds: [],
    promptSeq: 0,
    pendingAbort: null,
    activeAbort: null,
    clearFailedError: "",
    stateCorrupted: false,
    _gen: 0,
    _clearGen: 0,
  };
}

function parseStateSnapshot(raw) {
  const parsed = JSON.parse(String(raw).replace(/^\uFEFF/, ""));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  return {
    failFastRequested: Boolean(parsed.failFastRequested),
    origin: ["agent", "human", "unknown"].includes(parsed.origin) ? parsed.origin :
      parsed.origin === "" && !parsed.promptSeq ? "" : "unknown",
    mode: parsed.origin === "agent" && parsed.mode === "Autopilot" ? "Autopilot" :
      parsed.mode === "Continuous" && parsed.origin !== "agent" ? "Continuous" : "Step-by-Step",
    assignment: parsed.assignment || null,
    suspended: parsed.suspended || {},
    workerFailures: parsed.workerFailures || {},
    workerSuccesses: parsed.workerSuccesses || {},
    inheritedFailures: Number(parsed.inheritedFailures) || 0,
    failureCountsBySig:
      parsed.failureCountsBySig &&
      typeof parsed.failureCountsBySig === "object" &&
      !Array.isArray(parsed.failureCountsBySig)
        ? parsed.failureCountsBySig
        : {},
    seenToolIds: Array.isArray(parsed.seenToolIds) ? parsed.seenToolIds : [],
    activePromptToolKeys: Array.isArray(parsed.activePromptToolKeys) ? parsed.activePromptToolKeys : [],
    retiredToolKeys: Array.isArray(parsed.retiredToolKeys) ? parsed.retiredToolKeys : [],
    lang: parsed.lang === "en" ? "en" : "ko",
    promptHash: typeof parsed.promptHash === "string" ? parsed.promptHash : "",
    userStep: Number.isSafeInteger(parsed.userStep) ? parsed.userStep : -1,
    retiredPromptHashes: Array.isArray(parsed.retiredPromptHashes) ? parsed.retiredPromptHashes : [],
    turnPromptHashes: Array.isArray(parsed.turnPromptHashes) ? parsed.turnPromptHashes : [],
    activeTurnId: typeof parsed.activeTurnId === "string" ? parsed.activeTurnId : "",
    lastObservedTurnId: typeof parsed.lastObservedTurnId === "string" ? parsed.lastObservedTurnId : "",
    retiredTurnIds: Array.isArray(parsed.retiredTurnIds) ? parsed.retiredTurnIds : [],
    promptSeq: Number(parsed.promptSeq) || 0,
    pendingAbort: parsed.pendingAbort && typeof parsed.pendingAbort === "object" ? parsed.pendingAbort : null,
    activeAbort: parsed.activeAbort && typeof parsed.activeAbort === "object" ? parsed.activeAbort : null,
    clearFailedError: typeof parsed.clearFailedError === "string" ? parsed.clearFailedError : "",
    stateCorrupted: Boolean(parsed.stateCorrupted),
    _gen: Number(parsed._gen) || 0,
    _clearGen: Number(parsed._clearGen) || 0,
  };
}

function isNewerState(a, b) {
  if (!b) return true;
  const aGen = Number(a._gen) || 0;
  const bGen = Number(b._gen) || 0;
  if (aGen !== bGen) return aGen > bGen;
  return (Number(a.promptSeq) || 0) > (Number(b.promptSeq) || 0);
}

function loadState(filePath) {
  if (!filePath) return { ...defaultState(), stateCorrupted: true };
  let primaryState = null;
  let primaryCorrupted = false;
  try {
    primaryState = parseStateSnapshot(fs.readFileSync(filePath, "utf8"));
    if (!primaryState) primaryCorrupted = true;
  } catch (err) {
    if (!err || err.code !== "ENOENT") {
      primaryCorrupted = true;
    }
  }
  if (primaryCorrupted) {
    return { ...defaultState(), stateCorrupted: true };
  }
  let best = primaryState;
  const dir = path.dirname(filePath);
  const snapPrefix = `${path.basename(filePath)}.snap.`;
  try {
    for (const name of fs.readdirSync(dir)) {
      if (!name.startsWith(snapPrefix) || !name.endsWith(".json")) continue;
      try {
        const snap = parseStateSnapshot(fs.readFileSync(path.join(dir, name), "utf8"));
        if (snap && !snap.stateCorrupted && isNewerState(snap, best)) {
          best = snap;
        }
      } catch {
        // Ignore unreadable/partial snapshot
      }
    }
  } catch {
    // Minimal FS mocks without readdirSync fall back to primaryState
  }
  return best || defaultState();
}

function sleepMs(ms) {
  Atomics.wait(LOCK_SLEEP_BUF, 0, 0, ms);
}

function isPidAlive(pid) {
  if (typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === "EPERM");
  }
}

function isLiveLock(lockPath, st) {
  if (ACTIVE_IN_PROCESS_LOCKS.has(lockPath)) return true;
  if (Date.now() - st.mtimeMs > LOCK_MAX_AGE_MS) {
    return false;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    if (parsed && typeof parsed.pid === "number" && parsed.pid > 0) {
      if (parsed.pid !== process.pid && isPidAlive(parsed.pid)) {
        return true;
      }
    }
  } catch {
    // Non-JSON or unreadable lock (e.g. orphan text lock); rely on mtime staleness
  }
  return Date.now() - st.mtimeMs <= LOCK_STALE_MS;
}

function ownsSessionLock(stateFile, lockMeta) {
  const lockToken = typeof lockMeta === "string" ? lockMeta : lockMeta?.lockToken || "";
  if (!stateFile || !lockToken) return true;
  const lockPath = `${stateFile}.lock`;
  try {
    const current = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    return Boolean(current && current.token === lockToken);
  } catch {
    return false;
  }
}

function getGenFile(stateFile) {
  return stateFile ? `${stateFile}.gen` : null;
}

function readGenData(stateFile) {
  const gp = getGenFile(stateFile);
  if (!gp) return { gen: 0, promptSeq: 0, lockToken: "" };
  try {
    const parsed = JSON.parse(fs.readFileSync(gp, "utf8").replace(/^\uFEFF/, ""));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return {
        gen: Number(parsed.gen) || 0,
        promptSeq: Number(parsed.promptSeq) || 0,
        lockToken: typeof parsed.lockToken === "string" ? parsed.lockToken : "",
      };
    }
  } catch {
    // Missing or unreadable generation file
  }
  return { gen: 0, promptSeq: 0, lockToken: "" };
}

function claimGeneration(stateFile, state, lockMeta, advancePromptSeq = false) {
  if (!ownsSessionLock(stateFile, lockMeta)) {
    return { ok: false, error: "Lock ownership lost before generation claim", lostLock: true };
  }
  const gp = getGenFile(stateFile);
  if (!gp) {
    return { ok: false, error: "Generation file path unavailable", lostLock: false };
  }
  const genData = readGenData(stateFile);
  const latest = loadState(stateFile);
  const baseGen = Math.max(genData.gen, Number(state._gen) || 0, Number(latest._gen) || 0);
  const nextGen = baseGen + 1;
  let nextSeq = Number(state.promptSeq) || 0;
  if (advancePromptSeq) {
    nextSeq = Math.max(nextSeq, genData.promptSeq, Number(latest.promptSeq) || 0) + 1;
    state.promptSeq = nextSeq;
  } else {
    nextSeq = Math.max(nextSeq, Number(latest.promptSeq) || 0);
  }
  const lockToken = typeof lockMeta === "string" ? lockMeta : lockMeta?.lockToken || "";
  const wr = atomicWriteJson(gp, { gen: nextGen, promptSeq: nextSeq, lockToken });
  if (!wr.ok) {
    return { ok: false, error: wr.error, lostLock: false };
  }
  state._gen = nextGen;
  if (lockMeta && typeof lockMeta === "object") {
    lockMeta.gen = nextGen;
  }
  return { ok: true, error: null, gen: nextGen, promptSeq: nextSeq };
}

function pruneOldStateSnapshots(stateFile, keepName) {
  const dir = path.dirname(stateFile);
  const snapPrefix = `${path.basename(stateFile)}.snap.`;
  try {
    const snaps = fs
      .readdirSync(dir)
      .filter((n) => n.startsWith(snapPrefix) && n.endsWith(".json") && n !== keepName);
    if (snaps.length <= 2) return;
    const ranked = snaps.map((n) => {
      try {
        const s = parseStateSnapshot(fs.readFileSync(path.join(dir, n), "utf8"));
        return { n, gen: s?._gen || 0, seq: s?.promptSeq || 0 };
      } catch {
        return { n, gen: 0, seq: 0 };
      }
    });
    ranked.sort((a, b) => (b.gen !== a.gen ? b.gen - a.gen : b.seq - a.seq));
    for (const old of ranked.slice(2)) {
      try {
        fs.unlinkSync(path.join(dir, old.n));
      } catch {
        // Ignore cleanup failure
      }
    }
  } catch {
    // Ignore if readdirSync unavailable
  }
}

function saveSessionState(stateFile, state, lockMeta) {
  if (!ownsSessionLock(stateFile, lockMeta)) {
    return { ok: false, error: "Lock ownership lost before state write", lostLock: true };
  }
  const hasLockGen = typeof lockMeta === "object" && lockMeta && Number(lockMeta.gen) > 0;
  if (!hasLockGen) {
    const claimed = claimGeneration(stateFile, state, lockMeta, false);
    if (!claimed.ok) return claimed;
  }
  const myGen = Math.max(
    Number(state._gen) || 0,
    typeof lockMeta === "object" && lockMeta ? Number(lockMeta.gen) || 0 : 0
  );
  const genData = readGenData(stateFile);
  const latest = loadState(stateFile);
  if (
    genData.gen > myGen ||
    (!latest.stateCorrupted && (latest._gen > myGen || latest.promptSeq > state.promptSeq))
  ) {
    return { ok: false, error: "Stale state snapshot cannot overwrite newer state", lostLock: true };
  }
  state._gen = myGen;
  const lockToken = typeof lockMeta === "string" ? lockMeta : lockMeta?.lockToken || "";
  if (lockToken) {
    const snapName = `${path.basename(stateFile)}.snap.${myGen}.${lockToken}.json`;
    const snapRes = atomicWriteJson(path.join(path.dirname(stateFile), snapName), state);
    if (!snapRes.ok) {
      return { ok: false, error: snapRes.error || "Snapshot write failed", lostLock: false };
    }
    pruneOldStateSnapshots(stateFile, snapName);
  }
  const afterSnapGen = readGenData(stateFile);
  if (!ownsSessionLock(stateFile, lockMeta) || afterSnapGen.gen > myGen) {
    return { ok: false, error: "Lock ownership lost after snapshot write", lostLock: true };
  }
  return atomicWriteJson(stateFile, state);
}

function writeFencedAbort(stateFile, abortFile, abortRecord, lockMeta) {
  if (!ownsSessionLock(stateFile, lockMeta)) {
    return { ok: false, error: "Lock ownership lost before abort write", lostLock: true };
  }
  const myGen = (typeof lockMeta === "object" && lockMeta && Number(lockMeta.gen)) || Number(abortRecord._gen) || 0;
  if (myGen > 0) {
    const genData = readGenData(stateFile);
    if (genData.gen > myGen) {
      return { ok: false, error: "Stale generation cannot write abort marker", lostLock: true };
    }
    try {
      if (fs.existsSync(abortFile)) {
        const existing = JSON.parse(fs.readFileSync(abortFile, "utf8").replace(/^\uFEFF/, ""));
        if (existing && typeof existing._gen === "number" && existing._gen > myGen) {
          return { ok: false, error: "Newer abort marker already exists", lostLock: true };
        }
      }
    } catch {
      // Overwrite unreadable abort marker
    }
    abortRecord._gen = myGen;
  }
  return atomicWriteJson(abortFile, abortRecord);
}

function withSessionLock(stateFile, fn, onLockError) {
  if (!stateFile) return fn("State file path unavailable", { lockToken: "", lockTs: Date.now() });
  const lockPath = `${stateFile}.lock`;
  const lockToken = `${process.pid}-${crypto.randomBytes(6).toString("hex")}`;
  const deadline = Date.now() + LOCK_WAIT_MS;
  let acquired = false;
  let lockTs = Date.now();
  while (!acquired) {
    try {
      if (ACTIVE_IN_PROCESS_LOCKS.has(lockPath) || fs.existsSync(lockPath)) {
        const eexist = new Error("EEXIST");
        eexist.code = "EEXIST";
        throw eexist;
      }
      lockTs = Date.now();
      fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, ts: lockTs, token: lockToken }), {
        encoding: "utf8",
        flag: "wx",
      });
      acquired = true;
      ACTIVE_IN_PROCESS_LOCKS.add(lockPath);
    } catch (err) {
      if (!err || err.code !== "EEXIST") {
        const errMsg = String(err?.code || err?.message || "Lock creation failed");
        return onLockError ? onLockError(errMsg, false) : fn(errMsg, { lockToken: "", lockTs: Date.now() });
      }
      if (!ACTIVE_IN_PROCESS_LOCKS.has(lockPath)) {
        try {
          const st = fs.statSync(lockPath);
          if (!isLiveLock(lockPath, st)) {
            fs.unlinkSync(lockPath);
            continue;
          }
        } catch {
          // Lock disappeared or unreadable; retry briefly
        }
      }
      if (Date.now() >= deadline) {
        return onLockError ? onLockError("Session lock acquisition timed out", true) : 1;
      }
      sleepMs(10);
    }
  }
  try {
    return fn(null, { lockToken, lockTs });
  } finally {
    if (acquired) {
      ACTIVE_IN_PROCESS_LOCKS.delete(lockPath);
      try {
        const current = JSON.parse(fs.readFileSync(lockPath, "utf8"));
        if (current && current.token === lockToken) {
          fs.unlinkSync(lockPath);
        }
      } catch {
        // Lock already gone or unreadable
      }
    }
  }
}

function getIndexFiles(stateFile) {
  if (!stateFile) return { primary: null, emergency: null };
  const base = path.basename(stateFile);
  return {
    primary: `${stateFile}.index.json`,
    emergency: path.join(os.tmpdir(), "watugonnado-guard-emergency", `${base}.index.json`),
  };
}

function readSingleIndex(fp) {
  if (!fp) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(fp, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return {
        keys: parsed.keys && typeof parsed.keys === "object" ? parsed.keys : {},
        turns: parsed.turns && typeof parsed.turns === "object" ? parsed.turns : {},
      };
    }
  } catch {
    // Missing or unreadable
  }
  return null;
}

function loadSeqIndex(stateFile) {
  const { primary, emergency } = getIndexFiles(stateFile);
  const pIdx = readSingleIndex(primary);
  const eIdx = readSingleIndex(emergency);
  if (!pIdx && !eIdx) return { keys: {}, turns: {} };
  const merged = { keys: { ...(pIdx?.keys || {}) }, turns: { ...(pIdx?.turns || {}) } };
  if (eIdx) {
    for (const [k, v] of Object.entries(eIdx.keys)) {
      if (typeof v === "number" && (typeof merged.keys[k] !== "number" || v > merged.keys[k])) {
        merged.keys[k] = v;
      }
    }
    for (const [k, v] of Object.entries(eIdx.turns)) {
      if (typeof v === "number" && (typeof merged.turns[k] !== "number" || v > merged.turns[k])) {
        merged.turns[k] = v;
      }
    }
  }
  return merged;
}

function pruneIndexMap(map, currentSeq, preserveEntry = "") {
  const minSeq = currentSeq - MAX_INDEX_SEQ_AGE;
  let entries = Object.entries(map).filter(
    ([k, v]) => typeof v === "number" && (v >= minSeq || k === preserveEntry)
  );
  if (entries.length > MAX_INDEX_ENTRIES) {
    entries.sort((a, b) => {
      if (a[0] === preserveEntry) return -1;
      if (b[0] === preserveEntry) return 1;
      return b[1] - a[1];
    });
    entries = entries.slice(0, MAX_INDEX_ENTRIES);
  }
  return Object.fromEntries(entries);
}

function recordSidecarEntry(stateFile, kind, seq, entry) {
  if (!stateFile || !entry) return { ok: false, error: "Sidecar path unavailable" };
  const idx = loadSeqIndex(stateFile);
  const map = kind === "turns" ? idx.turns : idx.keys;
  if (map[entry] === seq && Object.keys(map).length <= MAX_INDEX_ENTRIES) {
    return { ok: true, error: null };
  }
  delete map[entry];
  map[entry] = seq;
  idx.keys = pruneIndexMap(idx.keys, seq, kind === "keys" ? entry : "");
  idx.turns = pruneIndexMap(idx.turns, seq, kind === "turns" ? entry : "");
  const { primary, emergency } = getIndexFiles(stateFile);
  const res = atomicWriteJson(primary, idx);
  if (res.ok) return res;
  if (emergency) {
    try {
      fs.mkdirSync(path.dirname(emergency), { recursive: true });
      const emRes = atomicWriteJson(emergency, idx);
      if (emRes.ok) return emRes;
    } catch {
      // Fall through
    }
  }
  return res;
}

function readLegacyEntryInSeq(stateFile, kind, seq, entry, entryHash) {
  const dir = path.dirname(stateFile);
  const base = path.basename(stateFile);
  for (const fp of [
    `${stateFile}.${kind}.${seq}.${entryHash}.json`,
    path.join(os.tmpdir(), "watugonnado-guard-emergency", `${base}.${kind}.${seq}.${entryHash}.json`),
  ]) {
    try {
      const parsed = JSON.parse(fs.readFileSync(fp, "utf8"));
      if (parsed && parsed.entry === entry) return true;
    } catch {
      // Absent
    }
  }
  try {
    const raw = fs.readFileSync(`${stateFile}.${kind}.${seq}.txt`, "utf8");
    if (raw.split(/\r?\n/).includes(entry)) return true;
  } catch {
    // Absent
  }
  return false;
}

function hasEntryInEarlierSeq(stateFile, kind, currentSeq, entry) {
  if (!stateFile || !entry || currentSeq <= 0) return false;
  const idx = loadSeqIndex(stateFile);
  const map = kind === "turns" ? idx.turns : idx.keys;
  const recordedSeq = map[entry];
  if (typeof recordedSeq === "number") {
    return recordedSeq < currentSeq;
  }
  // Compatibility fallback for legacy per-seq sidecars without O(N) scan on large sessions
  const entryHash = hashPrompt(String(entry));
  if (currentSeq <= 32) {
    for (let s = 0; s < currentSeq; s += 1) {
      if (readLegacyEntryInSeq(stateFile, kind, s, entry, entryHash)) return true;
    }
  } else {
    for (const s of [0, 1, currentSeq - 2, currentSeq - 1]) {
      if (s >= 0 && s < currentSeq && readLegacyEntryInSeq(stateFile, kind, s, entry, entryHash)) {
        return true;
      }
    }
  }
  return false;
}

function atomicWriteJson(filePath, obj) {
  if (!filePath) return { ok: false, error: "State file path unavailable" };
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(obj), "utf8");
    fs.renameSync(tmpPath, filePath);
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  } finally {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore temp cleanup failure
    }
  }
}

function getInitialInheritedFailures(payload) {
  const fromPayload = Number(payload?.inheritedFailureCount || payload?.inherited_failure_count);
  if (Number.isInteger(fromPayload) && fromPayload > 0) return fromPayload;
  const fromEnv = Number(process.env.WATUGONNADO_INITIAL_FAILURES);
  if (Number.isInteger(fromEnv) && fromEnv > 0) return fromEnv;
  return 0;
}

function splitUnquotedShellSegments(str) {
  const s = String(str || "");
  const segments = [];
  let cur = "";
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (inSingle) {
      cur += ch;
      if (ch === "'" && s[i + 1] === "'") {
        cur += s[i + 1];
        i += 1;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }
    if (inDouble) {
      cur += ch;
      if (ch === "\\" && i + 1 < s.length) {
        cur += s[i + 1];
        i += 1;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      cur += ch;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      cur += ch;
      continue;
    }
    if (ch === "\r" || ch === "\n" || ch === ";" || ch === "&" || ch === "|") {
      if (cur.trim()) segments.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) segments.push(cur);
  return segments;
}

function stripQuotedArgsExceptSubshells(str) {
  return splitUnquotedShellSegments(str)
    .map((seg) => {
      const trimmed = seg.trim();
      const { exe } = extractLeadingToken(trimmed);
      if (
        exe === "cmd" ||
        exe === "cmd.exe" ||
        exe === "powershell" ||
        exe === "powershell.exe" ||
        exe === "pwsh" ||
        exe === "pwsh.exe" ||
        exe === "bash" ||
        exe === "bash.exe" ||
        exe === "sh" ||
        exe === "sh.exe" ||
        exe === "zsh" ||
        exe === "zsh.exe" ||
        exe === "eval" ||
        exe === "iex" ||
        exe === "invoke-expression"
      ) {
        return seg;
      }
      return seg.replace(/"(?:\\.|[^"\\])*"|'(?:''|[^'])*'/g, '""');
    })
    .join(" ; ");
}

function detectDestructiveShellCommand(cmd) {
  const raw = String(cmd || "").trim();
  if (!raw) return null;
  const { unwrapped } = unwrapShellCommand(raw);
  const target = stripQuotedArgsExceptSubshells(unwrapped || raw);
  const m = target.match(DESTRUCTIVE_CMD_RE) || target.match(DESTRUCTIVE_CMD_CASE_RE);
  return m ? m[0].trim() : null;
}

function operationKey(payload, tool, command) {
  const input = payload.tool_input ?? payload.toolCall?.args ?? {};
  const actor = payload.agent_id || payload.agentId || "";
  const target = command.trim() || input.file_path || input.path || JSON.stringify(input);
  return hashPrompt(JSON.stringify([actor, tool.toLowerCase(), input.workdir || input.cwd || input.Cwd || payload.cwd || "", target]));
}

function workerKey(payload) {
  return "worker:" + hashPrompt(String(payload.agent_id || payload.agentId || "session"));
}

function recordIncidentFailureAndCheckBreaker(state, key, worker) {
  const count = (state.failureCountsBySig[key] || 0) + 1;
  state.failureCountsBySig[key] = count;
  state.workerFailures[worker] = (state.workerFailures[worker] || 0) + 1;
  delete state.workerSuccesses[worker];
  const limit = state.failFastRequested ? 1 : PER_INCIDENT_FAILURE_LIMIT;
  const incidentCount = count + state.inheritedFailures;
  return { incidentCount, limit, tripped: incidentCount >= limit };
}

function resetIncidentFailureOnSuccess(state, key, worker) {
  if (!state.failureCountsBySig[key]) return recordWorkerSuccess(state, worker);
  delete state.failureCountsBySig[key];
  delete state.suspended[key];
  delete state.workerFailures[worker];
  delete state.workerSuccesses[worker];
  state.inheritedFailures = 0;
  return true;
}

// Clears only the worker total. Each failed operation keeps its own count and suspension.
function recordWorkerSuccess(state, worker) {
  if (!state.workerFailures[worker]) return false;
  const streak = (state.workerSuccesses[worker] || 0) + 1;
  if (streak >= WORKER_RECOVERY_SUCCESSES) {
    delete state.workerFailures[worker];
    delete state.workerSuccesses[worker];
  } else {
    state.workerSuccesses[worker] = streak;
  }
  return true;
}

function recordToolFailure(state, payload, tool, cmd) {
  const key = operationKey(payload, tool, cmd);
  const worker = workerKey(payload);
  const breaker = recordIncidentFailureAndCheckBreaker(state, key, worker);
  if (state.mode !== "Autopilot" || state.failFastRequested) return breaker;
  if (state.workerFailures[worker] >= WORKER_FAILURE_LIMIT) {
    if (payload.agent_id || payload.agentId) {
      state.suspended[worker] = "Worker stopped after nine failures without a recovery.";
      return { ...breaker, isolated: worker };
    }
    return { incidentCount: state.workerFailures[worker], limit: WORKER_FAILURE_LIMIT, tripped: true };
  }
  if (breaker.tripped) {
    state.suspended[key] = "Repeated failure. Inspect the failed operation and continue independent work.";
    return { ...breaker, isolated: key };
  }
  return breaker;
}

function buildDestructiveDenyReason(toolName, matchedPattern, autopilot, lang, tripped) {
  const name = toolName || "action";
  if (lang === "en") {
    if (tripped) {
      const tag = autopilot ? "Watugonnado Autopilot Hard-Stop #1" : "Watugonnado Guard #1";
      return `(${tag}) Unapproved destructive action '${name}' (${matchedPattern}) repeated ${PER_INCIDENT_FAILURE_LIMIT} times; halting workflow.`;
    }
    const tag = autopilot ? "Watugonnado Autopilot Guard #1" : "Watugonnado Guard #1";
    return `(${tag}) Blocked unapproved destructive action '${name}' (${matchedPattern}) before execution; use a safe authorized path or stop if none exists.`;
  }
  if (tripped) {
    const tag = autopilot ? "Watugonnado 자동 주행 하드 스톱 #1" : "Watugonnado 가드 #1";
    return `(${tag}) 미승인 파괴적 행동 '${name}' (${matchedPattern}) 시도가 ${PER_INCIDENT_FAILURE_LIMIT}회 반복되어 중단합니다.`;
  }
  const tag = autopilot ? "Watugonnado 자동 주행 가드 #1" : "Watugonnado 가드 #1";
  return `(${tag}) 미승인 파괴적 행동 '${name}' (${matchedPattern}) 실행을 사전 차단했습니다. 안전한 승인 경로로 우회하거나 대체 경로가 없으면 중단하십시오.`;
}

function buildCircuitBreakerReason(toolName, errorText, incidentCount, limit, autopilot, lang) {
  const cleanErr = String(errorText || "unknown error")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
  const name = toolName || "action";
  if (limit <= 1) {
    return buildAbortReason(toolName, errorText, lang);
  }
  if (lang === "en") {
    const tag = autopilot ? "Watugonnado Autopilot Hard-Stop #3" : "Watugonnado Circuit Breaker";
    return `(${tag}) Action '${name}' failed ${incidentCount}/${limit} times for this incident; halting workflow: ${cleanErr}`;
  }
  const tag = autopilot ? "Watugonnado 자동 주행 하드 스톱 #3" : "Watugonnado 3회 실패 중단";
  return `(${tag}) '${name}' 행동이 회당 허용 한계(${incidentCount}/${limit}회 실패)에 도달하여 중단합니다: ${cleanErr}`;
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

function isShellTool(payload, cmd) {
  const name = String(payload.toolCall?.name || payload.tool_name || "").trim();
  if (SHELL_TOOL_RE.test(name)) return true;
  if (!name && Boolean(cmd)) return true;
  return false;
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
    if (stat.size <= 0) return null;
    const fd = fs.openSync(rolloutPath, "r");
    let pos = stat.size;
    let scanned = 0;
    let carry = "";
    try {
      while (pos > 0 && scanned < MAX_ROLLOUT_SCAN_BYTES) {
        const chunkSize = Math.min(ROLLOUT_CHUNK_BYTES, pos);
        pos -= chunkSize;
        scanned += chunkSize;
        const buf = Buffer.allocUnsafe(chunkSize);
        fs.readSync(fd, buf, 0, chunkSize, pos);
        const combined = buf.toString("utf8") + carry;
        const lines = combined.split(/\r?\n/);
        carry = pos > 0 ? lines.shift() || "" : "";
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
            // Skip non-JSON or malformed line
          }
        }
      }
      if (carry && carry.includes(toolUseId) && carry.includes("CommandExecution")) {
        try {
          const obj = JSON.parse(carry);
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
          // Ignore malformed leading line
        }
      }
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
  return null;
}

function extractExitCode(resp, allowGenericCode) {
  if (!resp || typeof resp !== "object") return null;
  if (typeof resp.exitCode === "number") return resp.exitCode;
  if (typeof resp.exit_code === "number") return resp.exit_code;
  if (allowGenericCode && typeof resp.code === "number") return resp.code;
  return null;
}

function extractFailureFromObject(resp, cmd, shellTool) {
  const exitCode = extractExitCode(resp, shellTool);
  if (exitCode !== null) {
    if (exitCode === 0) {
      if (resp.isError === true || resp.is_error === true || resp.success === false) {
        return String(resp.error || resp.stderr || resp.message || "Tool execution failed");
      }
      return null;
    }
    if (exitCode === 1 && shellTool && isBenignProbeCommand(cmd)) {
      return { benignProbe: true, message: `exit status ${exitCode}` };
    }
    return String(resp.stderr || resp.error || `Command exited with status ${exitCode}`);
  }
  if (resp.isError === true || resp.is_error === true || resp.success === false) {
    return String(resp.error || resp.stderr || resp.message || "Tool execution failed");
  }
  return null;
}

function extractLeadingExitCode(trimmed) {
  const firstLine = trimmed.split(/\r?\n/, 1)[0].trim();
  const m =
    firstLine.match(/^Process exited with code\s+(-?\d+)\b/i) ||
    firstLine.match(/^Exit code:?\s*(-?\d+)\b/i) ||
    firstLine.match(/^exit\s*(?:code|status):?\s*(-?\d+)\b/i);
  return m ? Number(m[1]) : null;
}

function extractFailureFromString(respStr, cmd, shellTool, isFailureEvent) {
  const trimmed = respStr.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object") {
        return extractFailureFromObject(parsed, cmd, shellTool);
      }
    } catch {
      // Fall through to status line matching
    }
  }
  if (!shellTool && !isFailureEvent) {
    return null;
  }
  const leadingCode = extractLeadingExitCode(trimmed);
  if (leadingCode !== null) {
    if (leadingCode === 0) return null;
    if (leadingCode === 1 && shellTool && isBenignProbeCommand(cmd)) {
      return { benignProbe: true, message: `exit status ${leadingCode}` };
    }
    return trimmed.slice(0, 240);
  }
  if (isPureEchoCommand(cmd)) {
    return null;
  }
  const exitMatch =
    trimmed.match(/Process exited with code\s+(-?\d+)/i) ||
    trimmed.match(/Exit code:\s*(-?\d+)/i);
  if (exitMatch) {
    const code = Number(exitMatch[1]);
    if (code !== 0) {
      if (code === 1 && shellTool && isBenignProbeCommand(cmd)) {
        return { benignProbe: true, message: `exit status ${code}` };
      }
      return trimmed.slice(0, 240);
    }
    return null;
  }
  if (shellTool) {
    const failedTestsMatch = trimmed.match(/\b([1-9]\d*)\s+tests?\s+failed\b/i);
    if (failedTestsMatch) {
      return trimmed.slice(0, 240);
    }
  }
  return null;
}

function extractFailure(payload, event, host) {
  const failure = extractReportedFailure(payload, event, host);
  const tool = String(payload.toolCall?.name || payload.tool_name || "").trim().toLowerCase();
  if (typeof failure === "string" && FILE_READ_TOOLS.has(tool) && MISSING_FILE_RE.test(failure)) {
    return { benignProbe: true, message: failure };
  }
  return failure;
}

function extractReportedFailure(payload, event, host) {
  const cmd = extractCommandString(payload);
  const shellTool = isShellTool(payload, cmd);

  if (host === "antigravity") {
    if (!payload.error) return null;
    const errText = String(payload.error);
    if (shellTool && isBenignProbeCommand(cmd) && EXIT_ONE_TEXT_RE.test(errText.trim())) {
      return { benignProbe: true, message: errText };
    }
    return errText;
  }

  if (event === "PostToolUseFailure") {
    if (typeof payload.tool_response === "object" && payload.tool_response !== null) {
      const objFailure = extractFailureFromObject(payload.tool_response, cmd, shellTool);
      if (objFailure) return objFailure;
    }
    const errText = payload.error
      ? String(payload.error)
      : typeof payload.tool_response === "string" && payload.tool_response
        ? payload.tool_response
        : "Tool execution failed";
    const leadingCode = extractLeadingExitCode(errText.trim());
    if (leadingCode !== null) {
      if (leadingCode === 1 && shellTool && isBenignProbeCommand(cmd)) {
        return { benignProbe: true, message: errText };
      }
      return errText.slice(0, 240);
    }
    if (shellTool && isBenignProbeCommand(cmd) && EXIT_ONE_TEXT_RE.test(errText.trim())) {
      return { benignProbe: true, message: errText };
    }
    return errText;
  }

  if (payload.error) return String(payload.error);
  if (payload.is_error === true) return "Tool returned is_error=true";
  const resp = payload.tool_response;

  if (host === "codex" && shellTool && typeof resp === "string") {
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
    return extractFailureFromString(resp, cmd, shellTool, false);
  }
  if (resp && typeof resp === "object") {
    return extractFailureFromObject(resp, cmd, shellTool);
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
  return stateFile ? stateFile.replace(/\.json$/, ".abort.json") : null;
}

function readAbort(abortFile, lang = "ko") {
  if (!abortFile) {
    return {
      corrupted: true,
      reason: buildAbortReason("state", "Abort state directory unavailable", lang),
    };
  }
  try {
    const raw = fs.readFileSync(abortFile, "utf8").replace(/^\uFEFF/, "");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.reason !== "string") {
      return {
        corrupted: true,
        reason: buildAbortReason("state", "Abort marker is malformed", lang),
      };
    }
    return parsed;
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return null;
    }
    return {
      corrupted: true,
      reason: buildAbortReason("state", `Failed to read abort marker (${err?.code || err?.message || "error"})`, lang),
    };
  }
}

function clearAbort(abortFile, lockMeta = null) {
  if (!abortFile) return { ok: false, error: "Abort file path unavailable" };
  const stateFile = abortFile.replace(/\.abort\.json$/, ".json");
  if (lockMeta && !ownsSessionLock(stateFile, lockMeta)) {
    return { ok: false, lostLock: true, error: "Lock ownership lost before abort clear" };
  }
  const myGen = typeof lockMeta === "object" && lockMeta ? Number(lockMeta.gen) || 0 : 0;
  if (myGen > 0) {
    const genData = readGenData(stateFile);
    if (genData.gen > myGen) {
      return { ok: false, lostLock: true, error: "Stale generation skipped abort clear" };
    }
  }
  let firstErr = null;
  for (const target of [abortFile, getEmergencyAbortFile(stateFile)]) {
    if (!target) continue;
    try {
      if (myGen > 0 && fs.existsSync(target)) {
        try {
          const existing = JSON.parse(fs.readFileSync(target, "utf8").replace(/^\uFEFF/, ""));
          if (existing && typeof existing._gen === "number" && existing._gen > myGen) {
            continue;
          }
        } catch {
          // Clear corrupted marker for the new prompt
        }
      }
      fs.unlinkSync(target);
    } catch (err) {
      if (!err || err.code !== "ENOENT") {
        firstErr = firstErr || String(err?.message || err);
      }
    }
  }
  return firstErr ? { ok: false, error: firstErr } : { ok: true, error: null };
}

function out(obj) {
  process.stdout.write(JSON.stringify(obj));
}

function isAbortStaleByClear(abortObj, state) {
  if (!abortObj || abortObj.corrupted) return false;
  const clearGen = Number(state._clearGen) || 0;
  const abortGen = Number(abortObj._gen) || 0;
  if (clearGen > 0 && abortGen > 0 && abortGen < clearGen) {
    return true;
  }
  return false;
}

function matchesStatePromptAndTurn(abortObj, state, incomingTurnId) {
  if (!abortObj || typeof abortObj.reason !== "string") return false;
  if (abortObj.promptSeq !== state.promptSeq) return false;
  // An active stop belongs to the session generation, including later report turns.
  return true;
}

function resolvePendingAbort(abortFile, state, incomingTurnId = "") {
  if (state.clearFailedError) {
    return {
      corrupted: true,
      reason: buildAbortReason("state", `Failed to clear previous abort: ${state.clearFailedError}`, state.lang),
    };
  }
  if (!state.stateCorrupted) {
    const active = state.activeAbort;
    if (active && !isAbortStaleByClear(active, state) && matchesStatePromptAndTurn(active, state, incomingTurnId)) {
      return active;
    }
  }
  const emFile = abortFile ? getEmergencyAbortFile(abortFile.replace(/\.abort\.json$/, ".json")) : null;
  if (emFile && fs.existsSync(emFile)) {
    const fromEm = readAbort(emFile, state.lang);
    if (
      fromEm &&
      !isAbortStaleByClear(fromEm, state) &&
      (fromEm.corrupted || state.stateCorrupted || matchesStatePromptAndTurn(fromEm, state, incomingTurnId))
    ) {
      return fromEm;
    }
  }
  const fromFile = readAbort(abortFile, state.lang);
  if (fromFile && !isAbortStaleByClear(fromFile, state)) {
    if (fromFile.corrupted || state.stateCorrupted || matchesStatePromptAndTurn(fromFile, state, incomingTurnId)) {
      return fromFile;
    }
  }
  if (state.stateCorrupted) {
    return {
      corrupted: true,
      reason: buildAbortReason("state", "Session state file is corrupted or unreadable", state.lang),
    };
  }
  const fromState = state.pendingAbort;
  if (fromState && !isAbortStaleByClear(fromState, state) && matchesStatePromptAndTurn(fromState, state, incomingTurnId)) {
    return fromState;
  }
  return null;
}

function retireAntigravityPrompt(state, newHash) {
  if (state.promptHash && state.promptHash !== newHash && !state.retiredPromptHashes.includes(state.promptHash)) {
    state.retiredPromptHashes = [...state.retiredPromptHashes.slice(-15), state.promptHash];
  }
}

function getAntigravityToolKey(payload) {
  const toolName = String(payload.toolCall?.name || "");
  const toolId = String(payload.toolCall?.id || "");
  return toolId || (typeof payload.stepIdx === "number" ? `step:${payload.stepIdx}:${toolName}` : "");
}

function terminateAntigravityStateError(kind, detail, lang) {
  const reason = buildAbortReason(kind, detail, lang);
  out({
    injectSteps: [{ errorMessage: { userMessage: reason } }],
    terminationBehavior: "terminate",
  });
  return 0;
}

// agy can replay an old lastUserInput with invocationNum zero. Its most recent
// USER_INPUT step distinguishes a new identical command from that replay.
function latestUserStep(transcript, text) {
  if (!transcript || !text) return -1;
  let fd;
  try {
    fd = fs.openSync(transcript, "r");
    const size = fs.fstatSync(fd).size;
    const bytes = Buffer.alloc(Math.min(size, 512 * 1024));
    const length = fs.readSync(fd, bytes, 0, bytes.length, size - bytes.length);
    for (const line of bytes.toString("utf8", 0, length).trimEnd().split("\n").reverse()) {
      if (!line.includes("USER_INPUT")) continue;
      let record;
      try { record = JSON.parse(line); } catch { continue; }
      if (record.type !== "USER_INPUT" || record.source !== "USER_EXPLICIT") continue;
      const content = String(record.content || "");
      const body = content.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/)?.[1] ?? content;
      return body.trim() === text && Number.isSafeInteger(record.step_index) ? record.step_index : -1;
    }
  } catch { /* Older hosts may omit or truncate the transcript. */ }
  finally { if (fd !== undefined) fs.closeSync(fd); }
  return -1;
}

function resumeCommand(stateFile, stop) {
  if (!stop || stop.corrupted) return "";
  return "resume " + hashPrompt(JSON.stringify([path.basename(stateFile), stop.ts, stop._gen, stop.reason])).slice(0, 8);
}

function stopMessage(stateFile, stop) {
  const command = resumeCommand(stateFile, stop);
  return stop.reason + (command ? " After inspection send: " + command :
    " Restore the session's verified state backup or start a new session.");
}

function handlePrompt(host, payload, stateFile, abortFile, state, lockToken) {
  const agy = host === "antigravity";
  const raw = agy ? payload.lastUserInput : payload.prompt ?? payload.user_prompt;
  const text = typeof raw === "string" ? raw.trim() : "";
  const hash = hashPrompt(text);
  const turn = typeof payload.turn_id === "string" ? payload.turn_id : "";
  const pending = resolvePendingAbort(abortFile, state, turn);
  const resumeCode = resumeCommand(stateFile, pending);
  // Antigravity receives a parent-send warning here, at its next model call.
  let note = agy ? takePendingSendWarnings() : "";
  function respond(stop) {
    if (!stop) {
      out(contextOutput(host, state.mode, note));
      return 0;
    }
    const reason = stopMessage(stateFile, stop);
    if (agy) out({ injectSteps: [{ errorMessage: { userMessage: reason } }], terminationBehavior: "terminate" });
    else out({ continue: false, stopReason: reason });
    return 0;
  }
  const steering = Boolean(turn && turn === state.activeTurnId);
  const idReplay = turn && ((steering && (hash === state.promptHash || state.turnPromptHashes.includes(hash))) || state.retiredTurnIds.includes(turn) ||
    hasEntryInEarlierSeq(stateFile, "turns", state.promptSeq, turn));
  const step = agy ? latestUserStep(payload.transcriptPath, text) : -1;
  const freshStep = step >= 0 && step > state.userStep;
  const retiredReplay = agy && !freshStep && (state.retiredPromptHashes.includes(hash) || (step >= 0 && step < state.userStep));
  const repeat = !turn && !freshStep && hash === state.promptHash;
  const addressedResume = resumeCode && text === resumeCode;
  if (!text || idReplay || pending?.corrupted || (!addressedResume && retiredReplay)) return respond(pending);

  const session = path.basename(stateFile, ".json");
  const decision = applyPrompt(state, payload, text, session, state.promptSeq > 0);
  note = [note, decision.note].filter(Boolean).join(" ");
  const resume = !decision.peer && (addressedResume || (decision.resume && (pending || Object.keys(state.suspended).length)));
  // Without a turn ID, Claude emits a submit event per user message. agy can replay
  // the last input on every model call: its per-stop challenge disambiguates a replay.
  if (repeat && !(resume && (!agy || addressedResume))) return respond(pending);
  if (pending && !resume) return respond(pending);
  if (resume) {
    const cleared = clearAbort(abortFile, lockToken);
    if (!cleared.ok) return respond({ reason: cleared.error });
    state.pendingAbort = state.activeAbort = null;
    state.clearFailedError = "";
    state.suspended = {};
    state.workerFailures = {};
    state.workerSuccesses = {};
    state.failureCountsBySig = {};
    state.inheritedFailures = 0;
  } else if (!steering && !decision.peer && state.mode !== "Autopilot" && state.promptSeq > 0) {
    state.failureCountsBySig = {};
    state.workerFailures = {};
    state.workerSuccesses = {};
    state.inheritedFailures = 0;
  } else if (state.promptSeq === 0) {
    state.inheritedFailures = getInitialInheritedFailures(payload);
  }
  if (agy) retireAntigravityPrompt(state, hash);
  if (state.activeTurnId && state.activeTurnId !== turn) {
    state.retiredTurnIds = [...state.retiredTurnIds.slice(-15), state.activeTurnId];
  }
  if (freshStep) state.userStep = step;
  state.turnPromptHashes = steering ? [...new Set([...state.turnPromptHashes, state.promptHash, hash])] : [hash];
  state.activeTurnId = turn;
  state.lastObservedTurnId = "";
  state.promptHash = hash;
  state.lang = detectLang(text, state.lang);
  const claimed = claimGeneration(stateFile, state, lockToken, !steering);
  if (!claimed.ok) return respond({ reason: claimed.error });
  if (resume) state._clearGen = state._gen;
  const saved = saveSessionState(stateFile, state, lockToken);
  return respond(saved.ok ? null : { reason: saved.error });
}

function handleAntigravity(event, payload, stateFile, abortFile, state, ioError, lockToken = "") {
  if (ioError && (event === "PreToolUse" || event === "PreInvocation")) {
    const msg = buildAbortReason("state", `Persistence unavailable: ${ioError}`, state.lang);
    if (event === "PreToolUse") {
      out({ decision: "deny", reason: msg });
    } else {
      out({ injectSteps: [{ errorMessage: { userMessage: msg } }], terminationBehavior: "terminate" });
    }
    return 0;
  }

  if (event === "PreInvocation") {
    return handlePrompt("antigravity", payload, stateFile, abortFile, state, lockToken);
  }

  if (event === "PreToolUse") {
    const pending = resolvePendingAbort(abortFile, state);
    const isolated = state.suspended[workerKey(payload)] || state.suspended[operationKey(payload, String(payload.toolCall?.name || ""), extractCommandString(payload))];
    if (pending || isolated) {
      out({ decision: "deny", reason: pending ? stopMessage(stateFile, pending) : isolated });
      return 0;
    }
    const cmd = extractCommandString(payload);
    const shellTool = isShellTool(payload, cmd);
    if (shellTool) {
      const destructiveMatch = detectDestructiveShellCommand(cmd);
      if (destructiveMatch) {
        const toolName = String(payload.toolCall?.name || "run_command");
        const breaker = recordIncidentFailureAndCheckBreaker(
          state,
          "danger:" + workerKey(payload) + destructiveMatch, workerKey(payload)
        );
        const reason = buildDestructiveDenyReason(
          toolName,
          destructiveMatch,
          (state.mode === "Autopilot"),
          state.lang,
          breaker.tripped
        );
        const claimed = claimGeneration(stateFile, state, lockToken, false);
        if (!claimed.lostLock) {
          if (breaker.tripped) {
            const abortRecord = {
              reason,
              ts: Date.now(),
              promptHash: state.promptHash,
              promptSeq: state.promptSeq,
              _gen: claimed.ok ? state._gen : (Number(state._gen) || 0) + 1,
            };
            state.activeAbort = abortRecord;
            state.pendingAbort = abortRecord;
            writeFencedAbort(stateFile, abortFile, abortRecord, lockToken);
            notifyBlocked(state.assignment, "danger:" + destructiveMatch);
          }
          if (claimed.ok) {
            saveSessionState(stateFile, state, lockToken);
          }
        }
        out({ decision: "deny", reason });
        return 0;
      }
    }
    const toolKey = getAntigravityToolKey(payload);
    if (toolKey && !state.stateCorrupted) {
      const rec = recordSidecarEntry(stateFile, "keys", state.promptSeq, toolKey);
      if (!rec.ok) {
        const msg = buildAbortReason("state", `Failed to persist tool key sidecar: ${rec.error}`, state.lang);
        out({ decision: "deny", reason: msg });
        return 0;
      }
    }
    registerParentSend(cmd);
    out({ decision: "allow" });
    return 0;
  }

  if (event === "PostInvocation") {
    const pending = resolvePendingAbort(abortFile, state);
    if (pending) {
      out({
        injectSteps: [{ errorMessage: { userMessage: stopMessage(stateFile, pending) } }],
        terminationBehavior: "terminate",
      });
      return 0;
    }
    out({});
    return 0;
  }

  if (event === "PostToolUse") {
    const toolName = String(payload.toolCall?.name || "");
    const dedupKey = getAntigravityToolKey(payload);
    if (dedupKey) {
      if (state.seenToolIds.includes(dedupKey)) {
        out({});
        return 0;
      }
      if (hasEntryInEarlierSeq(stateFile, "keys", state.promptSeq, dedupKey)) {
        out({});
        return 0;
      }
    }

    const userText = String(payload.lastUserInput || "").trim();
    const pHash = hashPrompt(userText);
    if (
      pHash &&
      ((state.promptHash && pHash !== state.promptHash) ||
        (!state.promptHash && state.retiredPromptHashes.includes(pHash)))
    ) {
      // Stale PostToolUse from an earlier prompt
      out({});
      return 0;
    }
    const cmd = extractCommandString(payload);
    const shellTool = isShellTool(payload, cmd);
    const failure = extractFailure(payload, event, "antigravity");
    if (!failure) {
      const needSave = resetIncidentFailureOnSuccess(state, operationKey(payload, toolName, cmd), workerKey(payload));
      if (needSave) {
        const claimed = claimGeneration(stateFile, state, lockToken, false);
        if (claimed.ok) saveSessionState(stateFile, state, lockToken);
      }
      out({});
      return 0;
    }
    if (typeof failure === "object" && failure.benignProbe && !state.failFastRequested) {
      out({});
      return 0;
    }

    if (dedupKey) {
      state.seenToolIds = [...state.seenToolIds.slice(-31), dedupKey];
    }
    const errMsg = typeof failure === "string" ? failure : failure.message;
    const autopilot = (state.mode === "Autopilot");
    const breaker = recordToolFailure(state, payload, toolName, cmd);
    if (breaker.isolated) {
      const saved = saveSessionState(stateFile, state, lockToken);
      if (!saved.ok) throw new Error(saved.error);
      notifyBlocked(state.assignment, breaker.isolated);
      out({});
      return 0;
    }
    const claimed = claimGeneration(stateFile, state, lockToken, false);
    if (claimed.lostLock) {
      process.stderr.write(`Watugonnado lost lock ownership before state write (${stateFile}.lock)\n`);
      return 1;
    }
    if (!breaker.tripped) {
      const saved = claimed.ok ? saveSessionState(stateFile, state, lockToken) : { ok: false, error: claimed.error };
      if (saved.lostLock) {
        process.stderr.write(`Watugonnado lost lock ownership before state write (${stateFile}.lock)\n`);
        return 1;
      }
      out({});
      return 0;
    }
    const reason = buildCircuitBreakerReason(
      toolName,
      errMsg,
      breaker.incidentCount,
      breaker.limit,
      autopilot,
      state.lang
    );
    const abortRecord = {
      reason,
      ts: Date.now(),
      promptHash: state.promptHash,
      promptSeq: state.promptSeq,
      _gen: claimed.ok ? state._gen : (Number(state._gen) || 0) + 1,
    };
    state.activeAbort = abortRecord;
    state.pendingAbort = abortRecord;
    const saved = claimed.ok ? saveSessionState(stateFile, state, lockToken) : { ok: false, error: claimed.error };
    if (saved.lostLock) {
      process.stderr.write(`Watugonnado lost lock ownership before state write (${stateFile}.lock)\n`);
      return 1;
    }
    const writeRes = writeFencedAbort(stateFile, abortFile, abortRecord, lockToken);
    notifyBlocked(state.assignment, operationKey(payload, toolName, cmd));
    if (writeRes.lostLock) {
      process.stderr.write(`Watugonnado lost lock ownership before abort write (${stateFile}.lock)\n`);
      return 1;
    }
    if (!writeRes.ok) {
      process.stderr.write(`Watugonnado failed to persist abort marker: ${writeRes.error}\n`);
    }
    if (!writeRes.ok && !saved.ok) {
      const emRes = writeEmergencyAbort(abortFile, abortRecord);
      process.stderr.write(
        `Watugonnado failed to persist state fallback: ${saved.error}; emergency=${emRes.ok}\n`
      );
      if (!emRes.ok) {
        return 1;
      }
    }
    out({});
    return 0;
  }

  out({});
  return 0;
}

function handleClaudeOrCodex(host, event, payload, stateFile, abortFile, state, ioError, lockToken = "") {
  if (ioError && (event === "PreToolUse" || event === "UserPromptSubmit")) {
    process.stderr.write(`Watugonnado persistence failure: ${ioError}\n`);
    if (event === "PreToolUse") return 2;
  }

  if (event === "UserPromptSubmit") {
    return handlePrompt(host, payload, stateFile, abortFile, state, lockToken);
  }

  const incomingTurnId = typeof payload.turn_id === "string" ? payload.turn_id : "";

  if (event === "PreToolUse") {
    const pending = resolvePendingAbort(abortFile, state, incomingTurnId);
    const isolated = state.suspended[workerKey(payload)] || state.suspended[operationKey(payload, String(payload.tool_name || ""), extractCommandString(payload))];
    if (pending || isolated) {
      process.stderr.write((pending ? stopMessage(stateFile, pending) : isolated) + "\n");
      return 2;
    }
    if (
      incomingTurnId &&
      (state.retiredTurnIds.includes(incomingTurnId) ||
        hasEntryInEarlierSeq(stateFile, "turns", state.promptSeq, incomingTurnId))
    ) {
      process.stderr.write("Watugonnado: tool call belongs to a retired turn.");
      return 2;
    }
    const cmd = extractCommandString(payload);
    const shellTool = isShellTool(payload, cmd);
    if (shellTool) {
      const destructiveMatch = detectDestructiveShellCommand(cmd);
      if (destructiveMatch) {
        const toolName = String(payload.tool_name || "exec_command");
        const breaker = recordIncidentFailureAndCheckBreaker(
          state,
          "danger:" + workerKey(payload) + destructiveMatch, workerKey(payload)
        );
        const reason = buildDestructiveDenyReason(
          toolName,
          destructiveMatch,
          (state.mode === "Autopilot"),
          state.lang,
          breaker.tripped
        );
        const claimed = claimGeneration(stateFile, state, lockToken, false);
        if (!claimed.lostLock) {
          if (breaker.tripped) {
            const abortRecord = {
              reason,
              ts: Date.now(),
              promptSeq: state.promptSeq,
              turnId: incomingTurnId || state.activeTurnId || "",
              _gen: claimed.ok ? state._gen : (Number(state._gen) || 0) + 1,
            };
            state.activeAbort = abortRecord;
            state.pendingAbort = abortRecord;
            writeFencedAbort(stateFile, abortFile, abortRecord, lockToken);
            notifyBlocked(state.assignment, "danger:" + destructiveMatch);
          }
          if (claimed.ok) {
            saveSessionState(stateFile, state, lockToken);
          }
        }
        process.stderr.write(reason + "\n");
        return 2;
      }
    }
    if (incomingTurnId && !state.stateCorrupted && !state.activeTurnId) {
      const rec = recordSidecarEntry(stateFile, "turns", state.promptSeq, incomingTurnId);
      if (!rec.ok) {
        const msg = buildAbortReason("state", `Failed to persist turn sidecar: ${rec.error}`, state.lang);
        process.stderr.write(msg + "\n");
        return 2;
      }
    }
    registerParentSend(cmd);
    out({});
    return 0;
  }

  if (event === "PostToolUseFailure" || event === "PostToolUse") {
    let turnUpdated = false;
    if (incomingTurnId) {
      if (
        state.retiredTurnIds.includes(incomingTurnId) ||
        hasEntryInEarlierSeq(stateFile, "turns", state.promptSeq, incomingTurnId)
      ) {
        out({});
        return 0;
      }
      if (state.activeTurnId && incomingTurnId !== state.activeTurnId) {
        out({});
        return 0;
      }
      if (!state.activeTurnId) {
        state.activeTurnId = incomingTurnId;
        turnUpdated = true;
      }
      if (state.lastObservedTurnId !== incomingTurnId) {
        state.lastObservedTurnId = incomingTurnId;
        turnUpdated = true;
      }
      recordSidecarEntry(stateFile, "turns", state.promptSeq, incomingTurnId);
    }

    const toolId = String(payload.tool_use_id || "");
    const toolName = String(payload.tool_name || "");
    if (toolId && state.seenToolIds.includes(toolId)) {
      if (turnUpdated) saveSessionState(stateFile, state, lockToken);
      out({});
      return 0;
    }

    const cmd = extractCommandString(payload);
    const shellTool = isShellTool(payload, cmd);
    const failure = extractFailure(payload, event, host);
    if (!failure) {
      if (resetIncidentFailureOnSuccess(state, operationKey(payload, toolName, cmd), workerKey(payload))) {
        turnUpdated = true;
      }
      if (turnUpdated) saveSessionState(stateFile, state, lockToken);
      // A parent hc send that could not be registered tells the sender right after it ran.
      const warning = shellTool ? takeSendWarning(cmd) : "";
      out(warning ? { hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: warning } } : {});
      return 0;
    }
    if (typeof failure === "object" && failure.benignProbe && !state.failFastRequested) {
      if (turnUpdated) saveSessionState(stateFile, state, lockToken);
      out({});
      return 0;
    }

    if (toolId) {
      state.seenToolIds = [...state.seenToolIds.slice(-31), toolId];
    }
    const errMsg = typeof failure === "string" ? failure : failure.message;
    const autopilot = (state.mode === "Autopilot");
    const breaker = recordToolFailure(state, payload, toolName, cmd);
    if (breaker.isolated) {
      const saved = saveSessionState(stateFile, state, lockToken);
      if (!saved.ok) throw new Error(saved.error);
      notifyBlocked(state.assignment, breaker.isolated);
      out({});
      return 0;
    }
    const claimed = claimGeneration(stateFile, state, lockToken, false);
    if (!breaker.tripped) {
      if (!claimed.lostLock && claimed.ok) {
        saveSessionState(stateFile, state, lockToken);
      }
      out({});
      return 0;
    }
    const reason = buildCircuitBreakerReason(
      toolName,
      errMsg,
      breaker.incidentCount,
      breaker.limit,
      autopilot,
      state.lang
    );
    if (claimed.lostLock) {
      out({ continue: false, stopReason: reason });
      return 0;
    }
    const abortRecord = {
      reason,
      ts: Date.now(),
      promptSeq: state.promptSeq,
      turnId: incomingTurnId || state.activeTurnId || "",
      _gen: claimed.ok ? state._gen : (Number(state._gen) || 0) + 1,
    };
    state.activeAbort = abortRecord;
    state.pendingAbort = abortRecord;
    const saved = claimed.ok ? saveSessionState(stateFile, state, lockToken) : { ok: false, error: claimed.error };
    if (saved.lostLock) {
      out({ continue: false, stopReason: reason });
      return 0;
    }
    const writeRes = writeFencedAbort(stateFile, abortFile, abortRecord, lockToken);
    notifyBlocked(state.assignment, operationKey(payload, toolName, cmd));
    if (!writeRes.ok && !saved.ok && !writeRes.lostLock) {
      writeEmergencyAbort(abortFile, abortRecord);
    }
    if ((!writeRes.ok && !writeRes.lostLock) || !saved.ok) {
      process.stderr.write(
        `Watugonnado persistence warning: ${(!saved.ok && saved.error) || writeRes.error}\n`
      );
    }
    out({
      continue: false,
      stopReason: stopMessage(stateFile, abortRecord),
    });
    return 0;
  }

  out({});
  return 0;
}

function main() {
  const cli = parseArgs(process.argv.slice(1));
  const input = readPayloadResult();

  if (input.kind === "malformed") {
    process.stderr.write(`Watugonnado malformed hook payload: ${input.error}\n`);
    if (cli.event === "PreToolUse") {
      if (cli.host === "antigravity") {
        out({ decision: "deny", reason: `Malformed hook payload: ${input.error}` });
      } else {
        process.exit(2);
      }
      return;
    }
    out({});
    return;
  }

  if (input.kind === "empty" || !input.payload) {
    if (cli.host === "antigravity" && cli.event === "PreToolUse") {
      out({ decision: "allow" });
    } else {
      out({});
    }
    return;
  }

  const payload = input.payload;
  const host = detectHost(cli, payload);
  const event = payload.hookEventName || payload.hook_event_name || cli.event || "";
  const sessionId = payload.conversationId || payload.session_id || payload.thread_id ||
    payload.transcriptPath || payload.transcript_path || (host === "codex" && process.env.CODEX_THREAD_ID);
  if (!sessionId) {
    // Never share mutable state across unidentified sessions.
    if (event === "PreToolUse" && detectDestructiveShellCommand(extractCommandString(payload))) {
      if (host === "antigravity") out({ decision: "deny", reason: "Destructive action in unidentified session" });
      else { process.stderr.write("Destructive action in unidentified session"); process.exitCode = 2; }
    } else if (event === "PreInvocation" || event === "UserPromptSubmit") {
      out(contextOutput(host, "Step-by-Step"));
    } else out({});
    return;
  }
  const { stateFile, ioError } = getStateFile(host, sessionId);
  const abortFile = getAbortFile(stateFile);

  const exitCode = withSessionLock(
    stateFile,
    (lockIoErr, lockMeta) => {
      const effectiveIoErr = ioError || lockIoErr;
      const state = loadState(stateFile);
      if (host === "antigravity") {
        return handleAntigravity(event, payload, stateFile, abortFile, state, effectiveIoErr, lockMeta);
      }
      return handleClaudeOrCodex(host, event, payload, stateFile, abortFile, state, effectiveIoErr, lockMeta);
    },
    (lockErrMsg, isTimeout) => {
      const promptHint = String(payload.lastUserInput || payload.prompt || payload.user_prompt || "");
      const lang = detectLang(promptHint, loadState(stateFile).lang);
      if (
        host !== "antigravity" &&
        isTimeout &&
        !ACTIVE_IN_PROCESS_LOCKS.has(`${stateFile}.lock`) &&
        event === "PostToolUse" &&
        !extractFailure(payload, event, host)
      ) {
        process.stderr.write(`Watugonnado warning: ${lockErrMsg} (${stateFile}.lock) on non-failing PostToolUse; skipping update.\n`);
        out({});
        return 0;
      }
      const reason = buildAbortReason("lock", `${lockErrMsg} (${stateFile}.lock); failing closed.`, lang);
      process.stderr.write(`${reason}\n`);
      if (host === "antigravity") {
        if (event === "PreToolUse") {
          out({ decision: "deny", reason });
          return 0;
        }
        if (event === "PreInvocation" || event === "PostInvocation") {
          out({ injectSteps: [{ errorMessage: { userMessage: reason } }], terminationBehavior: "terminate" });
          return 0;
        }
        return 1;
      }
      if (event === "PreToolUse") {
        return 2;
      }
      out({ continue: false, stopReason: reason });
      return 0;
    }
  );
  if (typeof exitCode === "number" && exitCode !== 0) {
    process.exit(exitCode);
  }
}

main();
