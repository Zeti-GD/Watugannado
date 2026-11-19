[English](README.md) | [한국어](README.ko.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [Español](README.es.md)

# Watugonnado

**Cross-harness engineering workflow, persistent Todo audit trail, Fail-Fast guard, and evidence-first verification plugin for Antigravity, Claude Code, and Codex.**

> *"If you want to go fast, go deep first — keep the Todo audit trail visible on every turn, halt immediately when a critical action fails, and label every claim."*

Inspired by `pstack`-style engineering rigor, **Watugonnado** (`v1.0.0`) enforces structured SpellDecks, transparent progress tracking, hard runtime Fail-Fast hooks, and falsifiable verification gates across multiple AI coding agents.

---

## Table of Contents

- [Why Watugonnado?](#why-watugonnado)
- [Core Capabilities](#core-capabilities)
- [Canonical SpellDecks](#canonical-spelldecks)
- [7-Status Immutable Audit Trail](#7-status-immutable-audit-trail)
- [Execution Modes: Step-by-Step vs. Continuous](#execution-modes-step-by-step-vs-continuous)
- [Universal Action Fail-Fast & Guard Hook](#universal-action-fail-fast--guard-hook)
- [Evidence-First Verification (`watugonnado-verify`)](#evidence-first-verification-watugonnado-verify)
- [Epistemic Reply Rules](#epistemic-reply-rules)
- [Cross-Harness Architecture & File Structure](#cross-harness-architecture--file-structure)

---

## Why Watugonnado?

AI coding agents often skip planning, silently drop failed or inconvenient steps, retry failing tools blindly, or claim a task is complete without running checks. Watugonnado solves these failure modes through both **behavioral rules/skills** and **deterministic hook enforcement**:

1. **No skipped structure**: Every multi-step task starts by matching a canonical SpellDeck and copying its top-level steps verbatim into a visible Todo checklist.
2. **No silent omissions**: Steps are never deleted mid-task. Every step remains in the audit trail with one of 7 explicit statuses.
3. **No silent fallbacks**: When a critical tool, model call, delegation, or command fails, the runtime guard hook (`watugonnado-guard.mjs`) halts execution immediately instead of letting the agent work around the failure silently.
4. **No unverified "done" claims**: Every SpellDeck ends with two `(Mandatory: no skip)` gates—`Verify & Prove` and its final cleanup step (`Clean Up & Final Review`, `Clean Up & Final Delivery`, or `Clean Up & Audit Trail`)—backed by concrete execution evidence.

---

## Core Capabilities

| Capability | Description |
| :--- | :--- |
| **SpellDeck Router (`watugonnado`)** | Routes feature, bugfix, refactoring, research/docs, and custom orchestration tasks into standardized 5-step SpellDecks. |
| **Persistent Todo Display** | Renders a live Status Header and full Markdown checklist at the top of every reply while work is active, synced with host trackers (`TodoWrite`, `update_plan`). |
| **7-Status Audit Trail** | Tracks `Completed`, `Skipped`, `Cancelled`, `Revised`, `In progress`, `Pending`, and `Blocked` without deleting history. |
| **Dual Execution Modes** | Runs in `Step-by-Step` mode (user confirmation before each state-changing step) by default, with opt-in `Continuous` mode. |
| **Runtime Fail-Fast Guard** | Node.js hook (`hooks/watugonnado-guard.mjs`) intercepts tool failures across Antigravity, Claude Code, and Codex and blocks further tool calls until the next user prompt. |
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

## Execution Modes: Step-by-Step vs. Continuous

- **`Step-by-Step` (Default)**:
  1. Perform read-only reconnaissance first.
  2. Present the full Todo checklist with the current step marked `In progress`.
  3. Explain the exact planned actions and expected impact, then wait for explicit user confirmation before each state-changing step.
- **`Continuous` (Opt-In)**:
  - Activated when the user requests *"run continuously"*, *"auto"*, *"연속 진행"*, or *"끝까지 해줘"*.
  - Switches the header to `Mode: Continuous` and executes steps sequentially while rendering the updated checklist at each phase transition.
  - Stops only on `Blocked`, backtracking, or out-of-scope destructive actions.

---

## Universal Action Fail-Fast & Guard Hook

Watugonnado enforces a strict **No Silent Fallback / No Blind Retry** policy both in instructions ([`rules/AGENTS.md`](./rules/AGENTS.md)) and in code ([`hooks/watugonnado-guard.mjs`](./hooks/watugonnado-guard.mjs)).

### How `watugonnado-guard.mjs` Works

1. **Cross-Harness Detection**: Automatically detects `antigravity`, `claude`, or `codex` from CLI flags (`--host=...`), payload shape, or environment variables (`CLAUDECODE`, `CODEX_HOME`, etc.).
2. **Failure Signal Detection**:
   - Halts on any non-exempt tool error (`payload.error`, `is_error`, non-zero exit codes, structured error flags, or explicit failure events)
   - Decodes shell exit codes from host payloads (including chunked backward Codex rollout JSONL inspection for `CommandExecution` items) and restricts `code` / text failure heuristics to shell tools
   - Explicit fail-test output (`N tests failed`) on shell runs without an authoritative `0` status
   - User-requested strict fail-fast prompts (`fail-fast`, `stop on fail`, `실패 시 중단`, etc.), ignoring negated instructions
3. **Benign Probe Filtering**: Single non-chained shell probes where authoritative exit code `1` normally means "no match / absent" (such as `grep`, `rg`, `findstr`, `select-string`, `test-path`, `where`, `which`, `test -e/-f/-d`, `git diff --quiet`) are ignored unless strict fail-fast was explicitly requested; pure echo commands (`echo`, `printf`, `write-output`, `write-host`) only suppress text heuristics, never real non-zero exit codes.
4. **Hard Execution Block**:
   - Writes a host- and session-scoped `.abort.json` marker atomically in `PLUGIN_DATA` / `CLAUDE_PLUGIN_DATA` / `os.tmpdir()/watugonnado-guard` with turn-ID isolation and hashed prompt tracking (`promptHash`).
   - **Antigravity**: Denies subsequent same-turn tool calls via `PreToolUse` (`{ decision: "deny", reason }`) and terminates the turn via `PreInvocation` / `PostInvocation` (`terminationBehavior: "terminate"`).
   - **Claude Code & Codex**: Returns `{ continue: false, stopReason }` on `PostToolUse` (and `PostToolUseFailure` on Claude Code) and blocks subsequent `PreToolUse` calls with exit code `2`.
   - **Auto-Reset on New Turn**: Clears the abort state automatically on the next user prompt (`UserPromptSubmit` or `PreInvocation` with a new prompt / `invocationNum === 0`) while ignoring stale events from retired turns, adapting abort messages to English or Korean based on user input.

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
│   └── watugonnado-guard.mjs       # Cross-harness Fail-Fast guard script (Node.js)
├── rules/
│   └── AGENTS.md                   # Core workflow, audit trail, fail-fast & reply rules
├── skills/
│   ├── watugonnado/
│   │   └── SKILL.md                # Main SpellDeck router & persistent Todo workflow skill
│   └── watugonnado-verify/
│       └── SKILL.md                # Mandatory 4-level evidence-first verification skill
├── hooks.json                      # Antigravity hook definitions
├── plugin.json                     # Root plugin identifier
├── README.md                       # English documentation
├── README.ko.md                    # Korean documentation
├── README.zh.md                    # Chinese documentation
├── README.ja.md                    # Japanese documentation
└── README.es.md                    # Spanish documentation
```
