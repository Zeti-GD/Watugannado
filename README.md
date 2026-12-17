[English](README.md) | [한국어](README.ko.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [Español](README.es.md)

# Watugonnado

**Cross-harness engineering workflow, persistent Todo audit trail, Fail-Fast guard, and evidence-first verification plugin for Antigravity, Claude Code, and Codex.**

> *"If you want to go fast, go deep first — keep the Todo audit trail visible on every turn, block destructive commands and fatal failures immediately, and label every claim."*

Inspired by `pstack`-style engineering rigor, **Watugonnado** (`v1.0.0`) enforces structured SpellDecks, transparent progress tracking, hard runtime Fail-Fast hooks, and falsifiable verification gates across multiple AI coding agents.

---

## Table of Contents

- [Why Watugonnado?](#why-watugonnado)
- [Core Capabilities](#core-capabilities)
- [Canonical SpellDecks](#canonical-spelldecks)
- [7-Status Immutable Audit Trail](#7-status-immutable-audit-trail)
- [Execution Modes: Step-by-Step vs. Continuous vs. Autopilot](#execution-modes-step-by-step-vs-continuous-vs-autopilot)
- [Two-Tier Guard & Per-Incident `N=3` Circuit Breaker](#two-tier-guard--per-incident-n3-circuit-breaker)
- [Evidence-First Verification (`watugonnado-verify`)](#evidence-first-verification-watugonnado-verify)
- [Epistemic Reply Rules](#epistemic-reply-rules)
- [Installation](#installation)
- [Cross-Harness Architecture & File Structure](#cross-harness-architecture--file-structure)

---

## Why Watugonnado?

AI coding agents often skip planning, silently drop failed or inconvenient steps, retry failing tools blindly, or claim a task is complete without running checks. Watugonnado solves these failure modes through both **behavioral rules/skills** and **deterministic hook enforcement**:

1. **No skipped structure**: Every multi-step task starts by matching a canonical SpellDeck and copying its top-level steps verbatim into a visible Todo checklist.
2. **No silent omissions**: Steps are never deleted mid-task. Every step remains in the audit trail with one of 7 explicit statuses.
3. **No silent fallbacks or blind loops**: The runtime guard hook (`watugonnado-guard.mjs`) blocks unapproved destructive commands, explicit `fail-fast` prompts, and state corruption immediately, while allowing 1–2 per-incident self-correction retries (stopping at `3/3` and resetting to `0` on success) for routine tool failures.
4. **No unverified "done" claims**: Every SpellDeck ends with two `(Mandatory: no skip)` gates—`Verify & Prove` and its final cleanup step (`Clean Up & Final Review`, `Clean Up & Final Delivery`, or `Clean Up & Audit Trail`)—backed by concrete execution evidence.

---

## Core Capabilities

| Capability | Description |
| :--- | :--- |
| **SpellDeck Router (`watugonnado`)** | Routes feature, bugfix, refactoring, research/docs, and custom orchestration tasks into standardized 5-step SpellDecks. |
| **Persistent Todo Display** | Renders a live Status Header and full Markdown checklist at the top of every reply while work is active, synced with host trackers (`TodoWrite`, `update_plan`). |
| **7-Status Audit Trail** | Tracks `Completed`, `Skipped`, `Cancelled`, `Revised`, `In progress`, `Pending`, and `Blocked` without deleting history. |
| **Tri-Mode Execution** | Runs in `Step-by-Step` mode (user confirmation before each state-changing step) by default, with opt-in `Continuous` and agent-to-agent `Autopilot` modes. |
| **Two-Tier Guard & Per-Incident `N=3` Breaker** | Node.js hook (`hooks/watugonnado-guard.mjs`) blocks unapproved destructive commands, explicit `fail-fast` prompts, and state corruption immediately, while allowing 1–2 self-correction retries per incident (stopping on the `3rd` failure, resetting to `0` on success, with no cumulative cap) across all modes. |
| **Proof-Driven Verification (`watugonnado-verify`)** | Enforces a 4-level verification hierarchy, clean workspace checks, and a mandatory `(Verification Proof Report)` before completion. |
| **Epistemic Discipline** | Requires tagging every claim as `(measured)`, `(inferred)`, or `(guess)`, and forbids handing checkable verification to the user. |

---

## Canonical SpellDecks

Before modifying files or running state-changing commands, the agent performs read-only reconnaissance, selects the matching SpellDeck, and copies its top-level steps verbatim into the checklist.

### SpellDeck A — Feature Implementation (`feature`)
1. `Context & Deep Comprehension`
2. `Design & Impact Plan`
3. `Implementation`
4. `Verify & Prove` *(Mandatory: no skip)*
5. `Clean Up & Final Review` *(Mandatory: no skip)*

### SpellDeck B — Bug Fix (`bugfix`)
1. `Reproduce & Isolate Root Cause`
2. `Minimal Fix & Regression Plan`
3. `Apply Fix & Regression Guard`
4. `Verify & Prove` *(Mandatory: no skip)*
5. `Clean Up & Final Review` *(Mandatory: no skip)*

### SpellDeck C — Refactoring (`refactor`)
1. `Baseline Behavior & Invariants`
2. `Incremental Refactor Blueprint`
3. `Structural Transformation`
4. `Verify & Prove` *(Mandatory: no skip)*
5. `Clean Up & Final Review` *(Mandatory: no skip)*

### SpellDeck D — Investigation, Research & Documentation (`investigate`)
1. `Scope & Source Inventory`
2. `Deep Evidence Collection`
3. `Structure & Draft Synthesis`
4. `Verify & Prove` *(Mandatory: no skip)*
5. `Clean Up & Final Delivery` *(Mandatory: no skip)*

### SpellDeck E — Custom / Multi-Phase Orchestration (`custom`)
1. `Frame Goal & Definition of Done`
2. `Design Workflow & Phase Breakdown`
3. `Execute Phases Sequentially`
4. `Verify & Prove` *(Mandatory: no skip)*
5. `Clean Up & Audit Trail` *(Mandatory: no skip)*

---

## 7-Status Immutable Audit Trail

Once a SpellDeck step or sub-step is registered, it is never silently removed. At most **one** top-level step (and one sub-step under it) may be `In progress` at any time.

| Status | Format | When Used |
| :--- | :--- | :--- |
| **Completed** | `- [x] ~~1. Step Title — Completed~~` | Finished and verified. |
| **Skipped** | `- [ ] ~~2. Step Title — Skipped (skip: reason)~~` | Unnecessary from the outset (disallowed on `Mandatory: no skip` steps). |
| **Cancelled** | `- [ ] ~~3. Step Title — Cancelled (cancel: reason)~~` | Withdrawn or halted mid-task. |
| **Revised** | `- [ ] ~~4. Old Title — Revised (revised → 4a: change & reason)~~` | Scope or strategy changed; replacement `4a` added directly underneath. |
| **In progress** | `- [ ] **5. Step Title — In progress**` | Currently active step. |
| **Pending** | `- [ ] 6. Step Title — Pending` | Queued for future execution. |
| **Blocked** | `- [ ] 7. Step Title — Blocked (blocked: action, error, & resolution)` | Halted due to failure or missing prerequisite. |

If new evidence makes a `Skipped` or `Cancelled` step necessary again, its strikethrough and tag are removed and it is reopened as `Pending` or `In progress`.

### Status Header Example

```markdown
> **(Watugonnado)** `Mode: Step-by-Step` · `Step: 3/5` · `Status: Awaiting Approval`
```

---

## Execution Modes: Step-by-Step vs. Continuous vs. Autopilot

The hook publishes the saved session mode to the assistant. Human conversations start in Step-by-Step. Request Continuous explicitly to change mode. A peer message, delegation, or resume preserves the human session mode.

Verified new worker sessions start in Autopilot. Repeated failures suspend the affected operation while independent work continues. See the [workflow rules](rules/AGENTS.md) for handoff, reporting and recovery commands.

**Handing work to an agent.** A session enters Autopilot only when its first prompt carries a verified assignment. This also covers a terminal emptied with `/clear`. The proof is a receipt on disk written by the sender, not the shape of the message, so a changed envelope, a newline turned into a space or decomposed Hangul still match. Anything that cannot be proven stays in Step-by-Step, and the receiver records why next to the receipt.

| Sender | How | Result readable by the sender |
| :--- | :--- | :--- |
| Herdr agent terminal | `node hooks/handoff.mjs assign <address or name> --file task.md` | Printed verdict: `accepted`, `not accepted (<reason>)` or `not yet acknowledged`. Enter is pressed once only if the task is still waiting in the receiver's input. |
| Herdr parent to its child | A literal `hc send` (quoted text or PowerShell here-string) | The guard registers it. A send built by the shell gets a warning instead. |
| A new process outside Herdr | `node hooks/handoff.mjs token --file task.md`, then start it with the printed `WATUGONNADO_ASSIGNMENT=<id>` and the same task | `node hooks/handoff.mjs status <id>` |
| Anything else | Typed or pasted text | Treated as a person. Step-by-Step. |

Typical reasons are `not-first-message` (clear the receiver and send again), `expired`, `body-mismatch`, `mixed-with-typed-text` and `already-claimed`. A person can still type `Step-by-Step` or `fail-fast` in an Autopilot session to tighten it. `Continuous` is ignored there.

## Two-Tier Guard & Per-Incident `N=3` Circuit Breaker

Watugonnado enforces **No Silent Fallback** and a **per-incident `N=3` self-correction cap (no cumulative cap)** both in instructions ([`rules/AGENTS.md`](./rules/AGENTS.md)) and in code ([`hooks/watugonnado-guard.mjs`](./hooks/watugonnado-guard.mjs)).

### How `watugonnado-guard.mjs` Works

1. **Cross-Harness Detection**: Automatically detects `antigravity`, `claude`, or `codex` from CLI flags (`--host=...`), payload shape, or environment variables (`CLAUDECODE`, `CODEX_HOME`, etc.).
2. **Tier 1 Immediate Block (`0` Grace)**:
   - **Pre-Execution Destructive Command Block**: `PreToolUse` denies `git reset --hard`, `git push --force`/`-f`/`--force-with-lease`, `git clean -f`, `git checkout -- .`, `git restore .`, `git branch -D`, `rm -rf`, `Remove-Item -Recurse`, `Format-Volume`, `mkfs`, and `dd if=` before execution, halting the workflow if repeated `N=3` times.
   - **Explicit `fail-fast` & State Corruption**: Halts on the first failure (`1/1`) when the user requests `fail-fast` / `stop on fail` / `실패 시 중단` (ignoring negated instructions), and fails closed on corrupted session state or lost lock ownership.
3. **Tier 2 Per-Incident `N=3` Self-Correction (No Cumulative Cap)**:
   - Routine tool failures (`edit_file` target mismatch, path typos, shell syntax typos, initial build/test failures) allow 1–2 self-correction retries across all modes without aborting sibling parallel calls, halting only when an incident reaches `3/3` failures.
   - Succeeding resets that incident counter to `0`; subagents can inherit unresolved counts via `inheritedFailureCount` / `inherited_failure_count` or `WATUGONNADO_INITIAL_FAILURES`.
   - An Autopilot worker stops at `9` failures in total. A success of the failed operation, or `10` successes in a row, clears that total. Suspended operations stay suspended.
4. **Benign Probe Filtering & Hard Execution Block**:
   - Non-chained shell probes (`grep`, `rg`, `findstr`, `select-string`, `test-path`, `where`, `which`, `test -e/-f/-d`, `git diff --quiet`) returning exit code `1`, and file-read tools that report a missing file, are not counted unless strict `fail-fast` was requested.
   - When triggered, writes `.abort.json` atomically to block **Antigravity** (`PreToolUse` `deny`, `Pre/PostInvocation` `terminate`) and **Claude Code / Codex** (`PostToolUse` / `PostToolUseFailure` `continue: false`, subsequent `PreToolUse` exit `2`), resetting automatically on the next user prompt.

---

## Evidence-First Verification (`watugonnado-verify`)

[`skills/watugonnado-verify/SKILL.md`](./skills/watugonnado-verify/SKILL.md) governs the mandatory `Verify & Prove` phase across every SpellDeck.

### 4-Level Verification Hierarchy

1. **Level 1 — Automated Behavioral Tests & Reproduction Proofs**: Exact failing-then-passing reproduction commands, unit/integration/e2e suites, and TDD loops.
2. **Level 2 — Live Runtime / User-Scenario Execution**: Driving CLIs, hooks, or configs with real payloads and capturing observed stdout, stderr, exit codes, and state changes.
3. **Level 3 — Static, Structural & Schema Verification**: Running typecheckers, compilers, linters, JSON/YAML/TOML parsers, and filesystem/reference checks.
4. **Level 4 — Document, Epistemic Label & Artifact Completeness Audit**: Checking every user requirement, validating file paths/links/encoding, ensuring zero placeholders, and confirming no checkable claim was left as `(guess)`.

When a project lacks an existing test suite, `watugonnado-verify` builds a dynamic checklist of 2–5 checks (for example **Happy-Path Load**, **Failure / Fail-Fast Contract**, **Cross-Harness & Regression**, and **Clean Workspace**), verifies that no temporary scripts or debug files remain, and requires a structured `(Verification Proof Report)` with a `PASS` or `FAIL` verdict.

---

## Epistemic Reply Rules

Every conversational turn follows four strict reporting rules:

1. **Lead with what changes for the user**: Start with the decision required, behavioral change, or user-facing impact.
2. **Short declarative sentences**: Avoid long dashes (`—`) or colons (`:`) as prose connectors outside the Watugonnado header/checklist, code blocks, file paths, and URLs.
3. **Label every factual claim**: Attach `(measured)`, `(inferred)`, or `(guess)` (Korean: `(실측)`, `(추론)`, `(추측)`) to every assertion, diagnosis, forecast, and result.
4. **Never hand the human a check you could run**: Execute every available check yourself to promote `(guess)` items to `(measured)` before reporting.

---

## Installation

**Requirements.** Node.js 18 or newer on `PATH` (developed and tested on Node 24). Herdr (`hc`) is optional. It is needed only to hand work between terminals.

1. Clone or download this folder anywhere.
2. Run `node scripts/install.mjs`. Add `--dry-run` to see the plan first. The script
   - copies the plugin to `~/.agents/plugins/Watugonnado` and lists it in the local marketplace there,
   - copies it to Antigravity's plugin folder (`~/.gemini/config/plugins/Watugonnado`),
   - refreshes copies that Claude Code or Codex already cached,
   - installs the always-on rules: `~/.claude/rules/watugonnado.md` and a marked block in `~/.codex/AGENTS.md`.

   It never deletes a file and never edits text outside its own block.
3. Finish in each host. The script prints these steps with your real paths.

| Host | First install | After every update |
| :--- | :--- | :--- |
| Claude Code | `/plugin marketplace add ~/.agents/plugins`, then `/plugin install Watugonnado@local-agents` | Restart the session |
| Codex | Add `[marketplaces.local-agents]` (`source_type = "local"`, `source = '<home>/.agents/plugins'`) and `[plugins."Watugonnado@local-agents"]` (`enabled = true`) to `~/.codex/config.toml` | Approve the hooks in `/hooks`. Codex asks again whenever a plugin file changes |
| Antigravity | Start a new conversation | Start a new conversation |

4. Check the install with `node scripts/doctor.mjs`. It runs the hooks the way the hosts do and prints `PASS` or `FAIL` for the launcher, a blocked destructive command, a verified assignment and the rules.

5. Start the workflow quickly with `/wtgd` in Claude Code or `$wtgd` in Codex. It is a short alias that loads the full `watugonnado` skill.

Run the tests with `node --test "tests/*.test.mjs"` (Node 22 or newer).

The hook launcher finds the plugin under any marketplace name and version folder, so renaming the marketplace or raising the version does not break the hooks. After editing the launcher in `scripts/build-hooks.mjs`, run `node scripts/build-hooks.mjs` to rewrite `hooks/hooks.json`.

---

## Cross-Harness Architecture & File Structure

| Host Harness | Manifest / Rules | Native Todo Sync | Hard Fail-Fast Hook Events |
| :--- | :--- | :--- | :--- |
| **Antigravity** | [`plugin.json`](./plugin.json), [`hooks.json`](./hooks.json), [`rules/AGENTS.md`](./rules/AGENTS.md) | Markdown checklist | `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation` |
| **Claude Code** | [`.claude-plugin/plugin.json`](./.claude-plugin/plugin.json), [`hooks/hooks.json`](./hooks/hooks.json) | `TodoWrite` + Markdown | `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure` |
| **Codex** | [`.codex-plugin/plugin.json`](./.codex-plugin/plugin.json), [`hooks/hooks.json`](./hooks/hooks.json) | `update_plan` + Markdown | `UserPromptSubmit`, `PreToolUse`, `PostToolUse` (`PostToolUseFailure` is Claude-specific) |

### Repository Layout

```text
Watugonnado/
├── .claude-plugin/
│   └── plugin.json                 # Claude Code plugin manifest (v1.0.0)
├── .codex-plugin/
│   └── plugin.json                 # Codex plugin manifest & UI metadata
├── hooks/
│   ├── hooks.json                  # Claude Code & Codex hook definitions
│   ├── watugonnado-guard.mjs       # Cross-harness Fail-Fast guard script (Node.js)
│   ├── session-policy.mjs          # Session origin and mode decisions
│   └── handoff.mjs                 # Handoff receipts and the assign / report / token / status CLI
├── rules/
│   └── AGENTS.md                   # Core workflow, audit trail, fail-fast & reply rules
├── skills/
│   ├── watugonnado/
│   │   └── SKILL.md                # Main SpellDeck router & persistent Todo workflow skill
│   ├── watugonnado-verify/
│   │   └── SKILL.md                # Mandatory 4-level evidence-first verification skill
│   └── wtgd/
│       └── SKILL.md                # Short alias: loads the watugonnado skill
├── scripts/
│   ├── install.mjs                 # Installer for the three hosts
│   ├── doctor.mjs                  # Install check
│   └── build-hooks.mjs             # Writes the launcher into hooks/hooks.json
├── tests/                          # node --test suites
├── hooks.json                      # Antigravity hook definitions
├── plugin.json                     # Root plugin identifier
├── README.md                       # English documentation
├── README.ko.md                    # Korean documentation
├── README.zh.md                    # Chinese documentation
├── README.ja.md                    # Japanese documentation
└── README.es.md                    # Spanish documentation
```
