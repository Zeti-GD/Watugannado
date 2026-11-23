import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

// Handoff receipts prove that an agent sent a message. The receiver never trusts the shape
// of a message: it only looks for a receipt id and then compares the body with the receipt
// on disk. Every outcome is written next to the receipt (`<id>.json.ack`) so the sender can
// read it. Anything unproven falls back to human mode.

const directory = process.env.WATUGONNADO_HANDOFF_DIR || path.join(os.homedir(), ".watugonnado", "handoffs");
const terminal = /^t[a-z0-9]+$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const markerPattern = /\[watugonnado (assign|report) ([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\]/i;
const agentApps = new Set(["codex", "claude-code", "antigravity"]);
const PARENT_SEND_TTL = 10 * 60 * 1000;
const HANDOFF_TTL = 24 * 60 * 60 * 1000;
const PRUNE_AFTER = 7 * 24 * 60 * 60 * 1000;
// A process started with this variable set may claim the matching `token` receipt.
export const LAUNCH_TOKEN_ENV = "WATUGONNADO_ASSIGNMENT";

const sha = text => crypto.createHash("sha256").update(text).digest("hex");
// Raw form: only line endings are normalized. Kept for receipts written by older versions.
const digest = text => sha(String(text).replace(/\r\n?/g, "\n"));
// Canonical form survives what terminals do to pasted text: NFD/NFC Hangul, CRLF, trailing
// spaces, and newlines turned into spaces (or the reverse).
export const canonical = text => String(text).normalize("NFC").replace(/\s+/g, " ").trim();
const canonDigest = text => sha(canonical(text));
const file = id => path.join(directory, id + ".json");
const ackFile = id => file(id) + ".ack";
const claimFile = id => file(id) + ".claim";

function writeAtomic(target, data) {
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  const tmp = target + "." + crypto.randomBytes(6).toString("hex") + ".tmp";
  fs.writeFileSync(tmp, data, { flag: "wx", mode: 0o600 });
  fs.renameSync(tmp, target);
}
const readJson = target => { try { return JSON.parse(fs.readFileSync(target, "utf8")); } catch { return null; } };

function hcGet(target) {
  if (!target || !/^[A-Za-z0-9][\w./-]*$/.test(target)) return null;
  // hc prints JSON when its output is not a terminal, as here.
  const result = spawnSync("hc", ["get", target], { encoding: "utf8", timeout: 1200, windowsHide: true });
  if (result.status !== 0) return null;
  try { return JSON.parse(result.stdout); } catch { return null; }
}
// A live agent terminal, looked up by address (`t7`) or by name (`m1`).
export function resolveTerminal(target) {
  const info = hcGet(target);
  return info && terminal.test(info.address || "") && info.state === "live" && agentApps.has(info.status?.app) ? info : null;
}

// ---- receiving ---------------------------------------------------------------

// Splits a prompt into what was typed around the delivery and the delivered body.
// The `<hc …>` envelope may carry any attributes; the marker may sit anywhere in it.
export function parseDelivery(text) {
  let raw = String(text ?? "").trim();
  // Hosts may wrap pasted input, e.g. Claude Code's `<pasted_content id="…">…</pasted_content id="…">`.
  // Only a wrapper around the whole prompt is removed; anything typed next to it stays visible below.
  for (let w; (w = raw.match(/^<pasted_content\b[^>]*>([\s\S]*)<\/pasted_content\b[^>]*>$/));) raw = w[1].trim();
  const envelope = raw.match(/<hc\b([^>]*)>([\s\S]*)<\/hc>/);
  const typedBefore = envelope ? (raw.slice(0, envelope.index) + " " + raw.slice(envelope.index + envelope[0].length)).trim() : "";
  const inner = (envelope ? envelope[2] : raw).trim();
  const fromAttr = envelope?.[1].match(/\bfrom="([^"\n]*)"/)?.[1] ?? "";
  const sender = fromAttr.split(/\s+/).find(part => terminal.test(part)) || "";
  const found = inner.match(markerPattern);
  let body = inner;
  let marker = null;
  let mixed = typedBefore;
  if (found) {
    marker = { kind: found[1].toLowerCase(), id: found[2].toLowerCase(), text: found[0] };
    mixed = mixed || inner.slice(0, found.index).trim();
    body = inner.slice(found.index + found[0].length).replace(/^[ \t]*\r?\n/, "").trim();
  }
  return { peer: Boolean(envelope || marker), envelope: Boolean(envelope), sender, marker, body, mixed };
}

const pendingFile = (to, key) => path.join(directory, "send-" + sha(JSON.stringify([to, key])) + ".json");

function matchesBody(record, body) {
  return record.canon === canonDigest(body) || record.digest === digest(body) || record.digest === canonDigest(body);
}

// Finds and checks the receipt behind a prompt. It never claims it: the session policy
// claims a receipt only when it accepts it, so a rejected one can be retried.
// Returns { ok, reason, id, kind, from, record, ackable } or null when no delivery is present.
export function receive(delivery, session) {
  const to = process.env.HC_TERMINAL_ID || "";
  const token = process.env[LAUNCH_TOKEN_ENV] || "";
  let id = delivery.marker?.id || "";
  let via = id ? "marker" : "";
  if (!id && terminal.test(to)) {
    for (const key of [canonDigest(delivery.body), digest(delivery.body)]) {
      const pointer = readJson(pendingFile(to, key));
      if (pointer && uuid.test(pointer.id || "")) { id = pointer.id; via = "parent-send"; break; }
    }
  }
  if (!id && uuid.test(token.toLowerCase())) { id = token.toLowerCase(); via = "launch-token"; }
  if (!id) return delivery.peer ? { ok: false, reason: "no-receipt", ackable: false } : null;
  const fail = (reason, ackable = true) => ({ ok: false, reason, id, via, ackable });
  if (!session) return fail("no-session", false);
  const record = readJson(file(id));
  if (!record) return fail("unknown-receipt", false);
  const kind = record.kind;
  if (!["assign", "report"].includes(kind) || (delivery.marker && delivery.marker.kind !== kind)) return fail("wrong-kind");
  if (via === "launch-token") {
    if (record.to !== "process" || kind !== "assign") return fail("wrong-recipient");
  } else {
    if (!terminal.test(to)) return fail("no-terminal-id", false);
    if (record.to !== to) return fail("wrong-recipient");
    if (!terminal.test(record.from || "")) return fail("bad-sender");
    if (delivery.sender && delivery.sender !== record.from) return fail("wrong-sender");
  }
  if (Date.now() > record.expires) return fail("expired");
  if (!matchesBody(record, delivery.body)) return fail("body-mismatch");
  if (delivery.mixed) return fail("mixed-with-typed-text");
  const holder = (() => { try { return fs.readFileSync(claimFile(id), "utf8"); } catch { return ""; } })();
  if (holder && holder !== session) return fail("already-claimed");
  return { ok: true, id, kind, via, from: record.from, record, ackable: true, claimed: holder === session };
}

// Marks a receipt as used by this session. False when another session got there first.
export function claimReceipt(receipt, session) {
  if (!receipt?.ok) return false;
  try {
    fs.writeFileSync(claimFile(receipt.id), session, { flag: "wx", mode: 0o600 });
    return true;
  } catch (error) {
    try { return error.code === "EEXIST" && fs.readFileSync(claimFile(receipt.id), "utf8") === session; } catch { return false; }
  }
}

// The receiver's verdict, readable by the sender (`handoff.mjs status <id>` or `assign --wait`).
export function acknowledge(receipt, result) {
  if (!receipt?.id || !receipt.ackable || !uuid.test(receipt.id)) return;
  // A later rejection (a replay in another session) must not hide that the handoff was accepted.
  const previous = readJson(ackFile(receipt.id));
  if (previous?.result === "accepted" && result.result !== "accepted" && previous.session !== result.session) return;
  try {
    writeAtomic(ackFile(receipt.id), JSON.stringify({ id: receipt.id, time: Date.now(), terminal: process.env.HC_TERMINAL_ID || "", ...result }));
  } catch { /* the mode decision stands even when the ack cannot be written */ }
}

// ---- parent sends seen by the sender's own hook --------------------------------

// Reads `hc send [options] <target> <body>` plus optional `hc keys <target> enter` tails.
// Returns { target, body } for a literal body, { target, body: null } when the body is
// computed by the shell (cannot be proven), or null when this is not an hc send.
export function parseHcSend(command) {
  const text = String(command ?? "").trim();
  const head = text.match(/^hc(?:\.exe)?\s+send\s+((?:--[a-z-]+(?:[ =](?:idle|working|\d+))?\s+)*)([A-Za-z0-9][\w./-]*)\s+/i);
  if (!head) return null;
  const target = head[2];
  let rest = text.slice(head[0].length);
  let body = null;
  let m;
  if ((m = rest.match(/^@'\r?\n([\s\S]*?)\r?\n'@/))) body = m[1];                     // PowerShell literal here-string
  else if ((m = rest.match(/^'((?:[^']|'')*)'/))) body = m[1].replace(/''/g, "'");    // single quotes
  else if ((m = rest.match(/^"([^"`$\\]*)"/))) body = m[1];                            // double quotes, nothing expanded
  if (body === null) return { target, body: null };
  rest = rest.slice(m[0].length);
  const tail = /^(?:\s*(?:;|&&|\r?\n)\s*hc(?:\.exe)?\s+keys\s+[A-Za-z0-9][\w./-]*\s+enter\s*)*$/i;
  return tail.test(rest) ? { target, body: body.trim() } : { target, body: null };
}

const warnFile = (from, command) => path.join(directory, "warn-" + from + "-" + sha(canonical(command)).slice(0, 32) + ".txt");

// Registers an ordinary parent-to-child `hc send` before the child reads it. A send to a
// child whose body cannot be proven leaves a warning for the sender's PostToolUse.
export function registerParentSend(command) {
  const from = process.env.HC_TERMINAL_ID;
  if (!from || !/^\s*hc(?:\.exe)?\s+send\s/i.test(command || "")) return "skipped";
  const parsed = parseHcSend(command);
  if (!parsed) return "skipped";
  try {
    const target = resolveTerminal(parsed.target);
    const sender = resolveTerminal(from);
    if (!target || !sender) return "skipped";
    const kind = target.parent === from ? "assign" : sender.parent === target.address ? "report" : null;
    if (!kind) return "skipped";
    if (parsed.body === null || !parsed.body) {
      if (kind === "assign") {
        writeAtomic(warnFile(from, command), "[Watugonnado] This hc send to " + target.address +
          " cannot start Autopilot: the message is built by the shell, so its text cannot be checked. " +
          "Use: node <plugin-root>/hooks/handoff.mjs assign " + target.address + " --file <task file>");
      }
      return "unregistrable";
    }
    const id = crypto.randomUUID();
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    fs.writeFileSync(file(id), JSON.stringify({ kind, from, to: target.address, digest: digest(parsed.body),
      canon: canonDigest(parsed.body), expires: Date.now() + PARENT_SEND_TTL, created: Date.now(), via: "parent-send" }),
      { flag: "wx", mode: 0o600 });
    writeAtomic(pendingFile(target.address, canonDigest(parsed.body)), JSON.stringify({ id }));
    return "registered";
  } catch {
    return "unregistrable";
  }
}

// The warning left by registerParentSend for this exact command, removed once read.
export function takeSendWarning(command) {
  const from = process.env.HC_TERMINAL_ID;
  if (!from || !/^\s*hc(?:\.exe)?\s+send\s/i.test(command || "")) return "";
  const target = warnFile(from, command);
  try {
    const text = fs.readFileSync(target, "utf8");
    fs.unlinkSync(target);
    return text;
  } catch { return ""; }
}

// Every warning waiting for this terminal, removed once read. Antigravity cannot add context
// right after a tool call, so it collects them at its next model call instead.
export function takePendingSendWarnings() {
  const from = process.env.HC_TERMINAL_ID;
  if (!terminal.test(from || "")) return "";
  const found = [];
  try {
    for (const name of fs.readdirSync(directory)) {
      if (!name.startsWith("warn-" + from + "-") || !name.endsWith(".txt")) continue;
      const target = path.join(directory, name);
      try { found.push(fs.readFileSync(target, "utf8")); fs.unlinkSync(target); } catch {}
    }
  } catch {}
  return [...new Set(found)].join(" ");
}

// A durable sender-readable record is written before attempting terminal delivery.
export function notifyBlocked(assignment, incident) {
  if (!assignment || !terminal.test(assignment.from || "") || !uuid.test(assignment.id || "")) return;
  const notice = file(assignment.id) + "." + digest(incident).slice(0, 16) + ".blocked";
  try {
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    fs.writeFileSync(notice, JSON.stringify({ id: assignment.id, time: Date.now(), incident }), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (error.code !== "EEXIST") process.stderr.write("Watugonnado could not persist the incident notice.\n");
    return;
  }
  // Bound notification time so an unavailable parent cannot hold the hook lock.
  const result = spawnSync("hc", ["send", assignment.from, "[Watugonnado report] Worker blocked on task " + assignment.id + ". Inspect the worker or its local handoff record."],
    { timeout: 1200, windowsHide: true, stdio: "ignore" });
  if (result.status !== 0) process.stderr.write("Watugonnado incident saved; parent delivery is unconfirmed.\n");
}

// ---- sending (CLI) ---------------------------------------------------------------

function prune() {
  try {
    const cutoff = Date.now() - PRUNE_AFTER;
    for (const name of fs.readdirSync(directory)) {
      if (!/^(?:[a-f0-9-]{36}\.json|send-|warn-)/.test(name)) continue;
      const target = path.join(directory, name);
      try { if (fs.statSync(target).mtimeMs < cutoff) fs.unlinkSync(target); } catch {}
    }
  } catch {}
}

const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function readMessage(args) {
  const i = args.indexOf("--file");
  if (i >= 0) {
    if (!args[i + 1]) throw new Error("--file needs a path.");
    return fs.readFileSync(args[i + 1], "utf8");
  }
  const words = args.filter((a, n) => !a.startsWith("--") && !(n > 0 && args[n - 1] === "--wait"));
  if (words.length === 1 && words[0] === "-") return fs.readFileSync(0, "utf8");
  if (words.length) return words.join(" ");
  if (!process.stdin.isTTY) return fs.readFileSync(0, "utf8");
  return "";
}
function option(args, name, fallback) {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  const n = Number(args[i + 1]);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function waitForAck(id, to, seconds, started) {
  const deadline = Date.now() + seconds * 1000;
  const retryAt = Date.now() + Math.min(4000, seconds * 500);
  let pressed = false;
  while (Date.now() < deadline) {
    const ack = readJson(ackFile(id));
    if (ack) return { ack, pressed };
    // Some hosts leave pasted text in the input. Press Enter once, and only while our own
    // marker is still visible there and the terminal is idle, so a running turn is never touched.
    if (!pressed && !started && Date.now() >= retryAt) {
      pressed = true;
      const info = hcGet(to);
      const screen = spawnSync("hc", ["read", to], { encoding: "utf8", timeout: 2000, windowsHide: true }).stdout || "";
      if (info?.status?.state === "idle" && screen.includes(id.slice(0, 8))) {
        spawnSync("hc", ["keys", to, "enter"], { timeout: 2000, windowsHide: true, stdio: "ignore" });
      }
    }
    sleep(300);
  }
  return { ack: null, pressed };
}

function send(kind, target, args) {
  const from = process.env.HC_TERMINAL_ID;
  const sender = resolveTerminal(from);
  const receiver = resolveTerminal(target);
  const message = readMessage(args).trim();
  if (!["assign", "report"].includes(kind) || !sender || !receiver || sender.address === receiver.address || !message) {
    throw new Error("Use assign|report <live agent terminal address or name> <message | --file path | -> from a Herdr agent terminal.");
  }
  prune();
  const to = receiver.address;
  const id = crypto.randomUUID();
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file(id), JSON.stringify({ kind, from: sender.address, to, digest: digest(message), canon: canonDigest(message),
    expires: Date.now() + HANDOFF_TTL, created: Date.now(), via: "helper" }), { flag: "wx", mode: 0o600 });
  const result = spawnSync("hc", ["send", "--json", to, "[watugonnado " + kind + " " + id + "]\n" + message],
    { encoding: "utf8", windowsHide: true });
  if (result.error) throw result.error;
  let sent = {};
  try { sent = JSON.parse(result.stdout || "{}"); } catch {}
  if (result.status !== 0) {
    console.log(`Watugonnado handoff ${id} to ${to}: not delivered (hc send exit ${result.status}). ${(result.stderr || result.stdout || "").trim()}`);
    process.exitCode = 1;
    return;
  }
  const seconds = option(args, "--wait", kind === "assign" ? 20 : 0);
  if (!seconds) { console.log(`Watugonnado handoff ${id} to ${to}: sent.`); return; }
  const { ack, pressed } = waitForAck(id, to, seconds, sent.started === true);
  if (!ack) {
    console.log(`Watugonnado handoff ${id} to ${to}: sent, not yet acknowledged after ${seconds}s${pressed ? " (pressed Enter once)" : ""}. ` +
      `The terminal may be busy. Check later with: node <plugin-root>/hooks/handoff.mjs status ${id}`);
    process.exitCode = 4;
  } else if (ack.result === "accepted") {
    console.log(`Watugonnado handoff ${id} to ${to}: accepted (${ack.mode || "Autopilot"}).`);
  } else {
    console.log(`Watugonnado handoff ${id} to ${to}: received but not accepted (${ack.reason}). The receiving session stays in ${ack.mode || "Step-by-Step"}.` +
      (ack.reason === "not-first-message" ? " Clear that terminal and send again." : ""));
    process.exitCode = 3;
  }
}

// A receipt for a new process: start it with WATUGONNADO_ASSIGNMENT=<id> and give it the same
// task as its first prompt (for example `claude -p`, `codex exec`, or an SDK call).
function token(args) {
  const message = readMessage(args).trim();
  if (!message) throw new Error('Use token <task | --file path | -> and pass the same task as the first prompt.');
  prune();
  const id = crypto.randomUUID();
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file(id), JSON.stringify({ kind: "assign", from: process.env.HC_TERMINAL_ID || "process:" + process.ppid, to: "process",
    digest: digest(message), canon: canonDigest(message), expires: Date.now() + HANDOFF_TTL, created: Date.now(), via: "launch-token" }),
    { flag: "wx", mode: 0o600 });
  console.log(LAUNCH_TOKEN_ENV + "=" + id);
}

function status(id) {
  if (!uuid.test(id || "")) throw new Error("Expected a handoff ID.");
  const blocked = fs.existsSync(directory) ? fs.readdirSync(directory)
    .filter(name => name.startsWith(id + ".json.") && name.endsWith(".blocked"))
    .map(name => readJson(path.join(directory, name))).filter(Boolean) : [];
  const record = readJson(file(id));
  console.log(JSON.stringify({ id, exists: Boolean(record), to: record?.to, kind: record?.kind,
    expired: record ? Date.now() > record.expires : null, ack: readJson(ackFile(id)), blocked }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const [action, target, ...rest] = process.argv.slice(2);
    if (action === "status") status(target);
    else if (action === "token") token([target, ...rest].filter(a => a !== undefined));
    else send(action, target, rest);
  } catch (error) {
    process.stderr.write(error.message + "\n");
    process.exitCode = 1;
  }
}
